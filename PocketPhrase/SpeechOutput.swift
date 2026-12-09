import AVFoundation
import Combine

/// System speech uses installed voices and never sends text to a server.
@MainActor
final class SpeechOutput: NSObject, ObservableObject, AVSpeechSynthesizerDelegate {
    @Published private(set) var speakingID: UUID?
    @Published private(set) var message = ""
    private let synthesizer = AVSpeechSynthesizer()
    private var current: AVSpeechUtterance?

    override init() { super.init(); synthesizer.delegate = self }

    func stop() {
        current = nil; speakingID = nil; message = ""
        synthesizer.stopSpeaking(at: .immediate)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    func play(_ item: SavedTranslation, slow: Bool, preferred: String) {
        stop()
        let voices = Self.voices(for: item.target)
        guard let voice = voices.first(where: { $0.identifier == preferred })
            ?? voices.first(where: { $0.language == item.target.voiceCode }) ?? voices.first else {
            message = "No installed \(item.target.title) voice. Download a voice in iPhone speech accessibility settings, then return here. Your text is kept."
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
            try session.setActive(true)
        } catch { message = "Audio could not start. Check your audio device, then tap Play translation."; return }
        let utterance = AVSpeechUtterance(string: item.translated)
        utterance.voice = voice; utterance.rate = slow ? 0.36 : 0.45
        current = utterance; speakingID = item.id
        message = "Playing in \(item.target.title)…"
        synthesizer.speak(utterance)
    }

    static func voices(for language: TripLanguage) -> [AVSpeechSynthesisVoice] {
        let prefix = language.voiceCode.prefix(2)
        return AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix(prefix) }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            guard self.current === utterance else { return }
            self.current = nil; self.speakingID = nil; self.message = "Played. Tap Play translation to hear it again."
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
    }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor in
            guard self.current === utterance else { return }
            self.stop()
        }
    }
}
