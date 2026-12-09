import AVFoundation
import Combine
import Speech

/// Never falls back to Apple's network recognizer. Audio exists only in memory.
@MainActor
final class OfflineSpeechInput: ObservableObject {
    enum Phase { case idle, requesting, recording, finishing }
    @Published private(set) var phase: Phase = .idle
    @Published private(set) var transcript = ""
    @Published private(set) var completedText: String?
    @Published private(set) var message = "Speak a short sentence. Recognition stays on this iPhone."
    @Published private(set) var error: String?
    @Published private(set) var seconds = 0
    var isBusy: Bool { phase != .idle }

    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var timer: Task<Void, Never>?
    private var finalTimeout: Task<Void, Never>?
    private var generation = UUID()
    private var hasTap = false
    private var audioSessionActive = false

    func start(language: TripLanguage) async {
        guard !isBusy else { return }
        let id = UUID()
        generation = id
        phase = .requesting; error = nil; completedText = nil; transcript = ""; seconds = 0
        message = "Allow microphone and speech recognition access to continue."
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: language.voiceCode)), recognizer.supportsOnDeviceRecognition else {
            fail("Offline voice input is not available for \(language.title) on this iPhone. Check Settings → General → Keyboard → Enable Dictation and Dictation Languages while online, then retry. You can always type.")
            return
        }
        let authorization = await withCheckedContinuation { continuation in
            SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0) }
        }
        guard generation == id else { return }
        guard authorization == .authorized else {
            fail("Speech recognition permission is off. Allow Pocket Phrase in Settings → Privacy & Security → Speech Recognition, or type your sentence.")
            return
        }
        let microphone = await withCheckedContinuation { continuation in
            AVAudioApplication.requestRecordPermission { continuation.resume(returning: $0) }
        }
        guard generation == id else { return }
        guard microphone else {
            fail("Microphone permission is off. Allow Pocket Phrase in Settings → Privacy & Security → Microphone, or type your sentence.")
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .allowBluetooth])
            try session.setActive(true, options: .notifyOthersOnDeactivation)
            audioSessionActive = true
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else {
                fail("The microphone is unavailable. Disconnect other audio devices and try again.")
                return
            }
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.shouldReportPartialResults = true
            request.requiresOnDeviceRecognition = true
            request.taskHint = .dictation
            self.request = request
            task = recognizer.recognitionTask(with: request) { [weak self] result, error in
                Task { @MainActor in
                    guard let self, self.generation == id else { return }
                    if let result {
                        self.transcript = result.bestTranscription.formattedString
                        if result.isFinal { self.complete(); return }
                    }
                    if let error {
                        if self.phase == .finishing && !self.transcript.isEmpty { self.complete() }
                        else { self.fail("Offline recognition could not finish. Try a quieter place, check that this language is ready for on-device dictation, or type instead.\n\n\(error.localizedDescription)") }
                    }
                }
            }
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in request.append(buffer) }
            hasTap = true
            engine.prepare()
            try engine.start()
            phase = .recording
            message = "Speak in \(language.title), then tap the translate button to finish this turn. Maximum 20 seconds."
            timer = Task { [weak self] in
                for second in 1...20 {
                    do { try await Task.sleep(for: .seconds(1)) } catch { return }
                    guard let self, self.generation == id, self.phase == .recording else { return }
                    self.seconds = second
                }
                self?.finish()
            }
        } catch {
            fail("The microphone could not start. Close other recording apps and try again.\n\n\(error.localizedDescription)")
        }
    }

    func finish() {
        guard phase == .recording else { return }
        phase = .finishing
        message = "Finishing on-device recognition…"
        stopMicrophone()
        request?.endAudio()
        let id = generation
        finalTimeout = Task { [weak self] in
            do { try await Task.sleep(for: .seconds(3)) } catch { return }
            guard let self, self.generation == id else { return }
            self.complete()
        }
    }

    func cancel() {
        guard isBusy else { return }
        cleanUp()
        transcript = ""
        completedText = nil
        message = "Voice input cancelled. Your typed text was kept."
    }

    private func complete() {
        let words = transcript.trimmingCharacters(in: .whitespacesAndNewlines)
        cleanUp()
        if words.isEmpty { error = "No words were heard. Speak closer to the microphone and try again." }
        else { completedText = words; message = "Recording finished. Your recognized words are below." }
    }

    private func fail(_ message: String) { cleanUp(); error = message }
    private func stopMicrophone() {
        timer?.cancel(); timer = nil
        engine.stop()
        if hasTap { engine.inputNode.removeTap(onBus: 0); hasTap = false }
        if audioSessionActive {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            audioSessionActive = false
        }
    }
    private func cleanUp() {
        generation = UUID()
        stopMicrophone()
        finalTimeout?.cancel(); finalTimeout = nil
        request?.endAudio(); task?.cancel()
        request = nil; task = nil; phase = .idle
    }
}
