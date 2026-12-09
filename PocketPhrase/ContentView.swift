import SwiftUI
import Translation
import AVFoundation

private let ink = Color(red: 0.08, green: 0.22, blue: 0.23)
private let teal = Color(red: 0.08, green: 0.43, blue: 0.39)
private let paper = Color(red: 0.96, green: 0.95, blue: 0.91)

struct ContentView: View {
    @State private var source: TripLanguage = .chinese
    @State private var target: TripLanguage = .english
    @State private var input = ""
    @State private var result: SavedTranslation?
    @State private var configuration: TranslationSession.Configuration?
    @State private var busy = false
    @State private var preparing = false
    @State private var error: String?
    @State private var availability: LanguageAvailability.Status?
    @State private var tab = 0
    @State private var category = "All"
    @State private var search = ""
    @State private var confirmClear = false
    @State private var display: SavedTranslation?
    @StateObject private var speech = SpeechOutput()
    @AppStorage("voice-output-enabled") private var voiceOutput = true
    @AppStorage("voice-output-slow") private var slowSpeech = false
    @AppStorage("voice-output-en") private var englishVoice = ""
    @AppStorage("voice-output-zh") private var chineseVoice = ""
    @AppStorage("voice-output-es") private var spanishVoice = ""
    @State private var translationID = UUID()
    @State private var pendingText = ""
    @StateObject private var voiceInput = OfflineSpeechInput()
    @AppStorage("saved-translations") private var savedData = Data()
    @Environment(\.scenePhase) private var scenePhase
    @FocusState private var editing: Bool

    private var saved: [SavedTranslation] { (try? JSONDecoder().decode([SavedTranslation].self, from: savedData)) ?? [] }
    private var pairID: String { source.rawValue + target.rawValue }
    private var inputBusy: Bool { busy || voiceInput.isBusy }
    private var filtered: [Phrase] {
        Phrase.all.filter { (category == "All" || $0.category == category) && (search.isEmpty || [$0.zh, $0.en, $0.es].contains { $0.localizedCaseInsensitiveContains(search) }) }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    header
                    HStack(spacing: 8) {
                        tabButton("Translate", icon: "bubble.left.and.bubble.right", value: 0)
                        tabButton("Phrasebook", icon: "suitcase.rolling", value: 1)
                        tabButton("Saved", icon: "bookmark", value: 2)
                    }
                    languages
                    if tab == 0 { translationCard; preparation }
                    else if tab == 1 { phrasebook }
                    else { favorites }
                    Text("POCKET PHRASE  /  WORDS THAT TRAVEL WITH YOU")
                        .font(.system(size: 10, weight: .semibold, design: .monospaced)).tracking(1.4)
                        .foregroundStyle(teal.opacity(0.7)).frame(maxWidth: .infinity).padding(.vertical, 16)
                }.padding(22)
            }
            .background(paper.ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
            .tint(teal)
            .translationTask(configuration) { session in await perform(session) }
            .onChange(of: input) { _, words in if !busy && result?.original != words { result = nil } }
            .onChange(of: voiceInput.completedText) { _, words in
                guard let words else { return }
                input = String(words.prefix(300))
                start(prepare: false)
            }
            .confirmationDialog("Remove all saved cards?", isPresented: $confirmClear, titleVisibility: .visible) {
                Button("Remove all", role: .destructive) { savedData = Data() }
                Button("Cancel", role: .cancel) { }
            }
            .task(id: pairID) { await refreshAvailability() }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { Task { await refreshAvailability() } }
                else if phase == .background { cancelTurn() }
            }
            .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) { _ in cancelTurn() }
            .onDisappear { cancelTurn() }
            .fullScreenCover(item: $display) { item in displayView(item) }
            .alert("Unable to complete", isPresented: Binding(get: { error != nil }, set: { if !$0 { error = nil } })) {
                Button("OK", role: .cancel) { error = nil }
            } message: { Text(error ?? "") }
        }
        .preferredColorScheme(.light)
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Pocket Phrase", systemImage: "paperplane.fill").font(.headline)
                Spacer()
                Text("Travel companion").font(.caption).foregroundStyle(teal)
            }
            Text("Words that travel\nwith you.")
                .font(.system(size: 36, weight: .bold, design: .rounded)).lineSpacing(3)
            Text("From your first hello to your next port of call.")
                .font(.subheadline).foregroundStyle(.secondary)
        }.foregroundStyle(ink).padding(.top, 12)
    }

    private func tabButton(_ title: String, icon: String, value: Int) -> some View {
        Button { editing = false; cancelTurn(); tab = value } label: {
            VStack(spacing: 8) { Image(systemName: icon).font(.title3); Text(title).font(.system(size: 12, weight: .semibold)) }
                .frame(maxWidth: .infinity).padding(.vertical, 14)
                .foregroundStyle(tab == value ? Color.white : ink)
                .background(tab == value ? teal : Color.white.opacity(0.7), in: RoundedRectangle(cornerRadius: 18))
        }.buttonStyle(.plain)
    }

    private var languages: some View {
        HStack {
            languageMenu(source, isSource: true)
            Spacer()
            Button {
                speech.stop()
                let old = source; source = target; target = old
                input = ""; result = nil; availability = nil
            } label: { Image(systemName: "arrow.left.arrow.right").padding(12).background(paper, in: Circle()) }
                .accessibilityLabel("Swap languages").disabled(inputBusy)
            Spacer()
            languageMenu(target, isSource: false)
        }.padding(14).background(.white, in: RoundedRectangle(cornerRadius: 22))
    }

    private func languageMenu(_ language: TripLanguage, isSource: Bool) -> some View {
        Menu {
            ForEach(TripLanguage.allCases) { option in
                Button(option.title) {
                    speech.stop()
                    if isSource { if option == target { target = source }; source = option }
                    else { if option == source { source = target }; target = option }
                    result = nil; availability = nil
                }
            }
        } label: {
            VStack(alignment: .leading, spacing: 5) {
                Text(isSource ? "I SPEAK" : "TRANSLATE TO").font(.system(size: 9, weight: .bold)).foregroundStyle(.secondary)
                HStack(spacing: 5) { Text(language.title).font(.subheadline.bold()); Image(systemName: "chevron.down").font(.caption2) }
            }.foregroundStyle(ink)
        }.disabled(inputBusy)
    }

    private var translationCard: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack { Label("What would you like to say?", systemImage: "text.bubble").font(.subheadline.bold()); Spacer(); if !input.isEmpty { Button("Clear") { input = ""; result = nil }.font(.caption).disabled(inputBusy) } }
            voiceOutputControls
            voiceControls
            ZStack(alignment: .topLeading) {
                if input.isEmpty { Text("Type a short sentence…") .foregroundStyle(.tertiary).padding(.top, 8).padding(.leading, 5) }
                TextEditor(text: $input).frame(minHeight: 100).scrollContentBackground(.hidden).focused($editing).disabled(inputBusy)
            }
            Button { start(prepare: false) } label: {
                HStack { if busy && !preparing { ProgressView().tint(.white) }; Text(busy && !preparing ? "Translating…" : "Translate"); Spacer(); Image(systemName: "arrow.up.right") }
                    .font(.headline).padding(18).foregroundStyle(.white).background(teal, in: RoundedRectangle(cornerRadius: 16))
            }.disabled(inputBusy || input.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                .opacity(input.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? 0.5 : 1)
            if let result {
                Divider().padding(.vertical, 4)
                Text(result.target.title).font(.caption.bold()).foregroundStyle(teal)
                Text(result.translated).font(.system(size: 25, weight: .medium)).textSelection(.enabled).fixedSize(horizontal: false, vertical: true)
                Button { speak(result) } label: {
                    Label(speech.speakingID == result.id ? "Stop audio" : "Play translation", systemImage: speech.speakingID == result.id ? "stop.fill" : "speaker.wave.2.fill")
                        .font(.headline).padding(14).frame(maxWidth: .infinity)
                }.buttonStyle(.borderedProminent).disabled(inputBusy)
                if !speech.message.isEmpty { Text(speech.message).font(.footnote).foregroundStyle(.secondary) }
                actions(result, includeAudio: false)
            }
        }.padding(20).background(.white, in: RoundedRectangle(cornerRadius: 24)).foregroundStyle(ink)
    }

    private var voiceControls: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                if voiceInput.phase == .recording {
                    Button { voiceInput.finish() } label: { Label(voiceOutput ? "Translate & play" : "Translate recording", systemImage: "speaker.wave.2.fill") }.buttonStyle(.borderedProminent)
                    Text("\(voiceInput.seconds) / 20s").font(.subheadline.monospacedDigit())
                } else if voiceInput.isBusy {
                    ProgressView()
                    Text(voiceInput.phase == .requesting ? "Opening microphone…" : "Finishing…").font(.subheadline)
                } else {
                    Button {
                        editing = false
                        speech.stop()
                        Task { await voiceInput.start(language: source) }
                    } label: { Label("Speak", systemImage: "mic.fill") }.buttonStyle(.bordered).disabled(busy)
                    Text("On-device · \(source.title)").font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                if voiceInput.isBusy { Button { voiceInput.cancel() } label: { Image(systemName: "xmark") }.accessibilityLabel("Cancel voice input") }
            }
            Text(voiceInput.error ?? voiceInput.message).font(.footnote).foregroundStyle(voiceInput.error == nil ? Color.secondary : Color.red).fixedSize(horizontal: false, vertical: true)
            if voiceInput.isBusy && !voiceInput.transcript.isEmpty { Text(voiceInput.transcript).font(.subheadline).foregroundStyle(teal).accessibilityLabel("Recognized speech: \(voiceInput.transcript)") }
        }.padding(12).background(teal.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
    }

    private var preparation: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label(availability == .installed ? "Language pair ready" : "Pack your words before you go", systemImage: availability == .installed ? "checkmark.seal.fill" : "arrow.down.circle")
                .font(.headline).foregroundStyle(teal)
            Text(availability == .installed ? "Language packs are installed for on-device translation. Try a new sentence in airplane mode before your trip." : "Connect to the internet and download this language pair. Prepare each pair you plan to use before you leave.")
                .font(.footnote).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            if availability != .installed {
                Button { start(prepare: true) } label: {
                    HStack { if busy && preparing { ProgressView() }; Text(busy && preparing ? "Preparing language packs…" : "Download language pair"); Image(systemName: "arrow.down") }.font(.subheadline.bold())
                }.disabled(inputBusy || availability == .unsupported)
            }
            if availability == .unsupported { Text("This device does not support this language pair. The phrasebook is still available.").font(.caption).foregroundStyle(.red) }
            Button { tab = 1 } label: { Label("No download? 114 travel phrases are always ready", systemImage: "suitcase").font(.footnote) }
        }.padding(20).frame(maxWidth: .infinity, alignment: .leading).background(teal.opacity(0.07), in: RoundedRectangle(cornerRadius: 22))
    }

    private var phrasebook: some View {
        LazyVStack(alignment: .leading, spacing: 16) {
            Text("Useful words. Always ready.") .font(.headline).foregroundStyle(ink)
            TextField("Search in English, Chinese, or Spanish", text: $search).padding(14).background(.white, in: RoundedRectangle(cornerRadius: 14))
            ScrollView(.horizontal, showsIndicators: false) {
                HStack { ForEach(Phrase.categories, id: \.self) { item in
                    Button(item) { category = item }.font(.subheadline.bold()).padding(.horizontal, 16).padding(.vertical, 10)
                        .background(category == item ? teal : .white, in: Capsule()).foregroundStyle(category == item ? .white : ink)
                } }
            }
            ForEach(filtered) { phrase in
                let item = SavedTranslation(source: source, target: target, original: phrase.text(source), translated: phrase.text(target))
                VStack(alignment: .leading, spacing: 10) {
                    Text(phrase.category.uppercased()).font(.caption2.bold()).foregroundStyle(teal)
                    Text(item.original).font(.subheadline).foregroundStyle(.secondary)
                    Text(item.translated).font(.title3.weight(.medium)).foregroundStyle(ink)
                    actions(item)
                }.padding(20).frame(maxWidth: .infinity, alignment: .leading).background(.white, in: RoundedRectangle(cornerRadius: 22))
            }
            if filtered.isEmpty { Text("No phrases found. Try water, ship, or help.").foregroundStyle(.secondary) }
        }
    }

    private var favorites: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Text("Saved on your iPhone").font(.headline)
                Spacer()
                if !saved.isEmpty { Button("Clear", role: .destructive) { confirmClear = true }.font(.caption) }
            }
            if saved.isEmpty { ContentUnavailableView("Your words, ready when you are", systemImage: "bookmark", description: Text("Save a useful translation or phrase to show it again, even offline.")) }
            ForEach(saved) { item in
                VStack(alignment: .leading, spacing: 12) {
                    Text("\(item.source.title) → \(item.target.title)").font(.caption).foregroundStyle(teal)
                    Text(item.original).font(.subheadline).foregroundStyle(.secondary)
                    Text(item.translated).font(.title3)
                    actions(item)
                }.padding(20).frame(maxWidth: .infinity, alignment: .leading).background(.white, in: RoundedRectangle(cornerRadius: 22))
            }
        }.foregroundStyle(ink)
    }

    private func actions(_ item: SavedTranslation, includeAudio: Bool = true) -> some View {
        HStack(spacing: 18) {
            if includeAudio { Button { speak(item) } label: { Label(speech.speakingID == item.id ? "Stop audio" : "Listen", systemImage: "speaker.wave.2") } }
            Button { editing = false; display = item } label: { Label("Show card", systemImage: "arrow.up.left.and.arrow.down.right") }
            Button { toggleSaved(item) } label: { Image(systemName: isSaved(item) ? "bookmark.fill" : "bookmark"); Text(isSaved(item) ? "Saved" : "Save") }
        }.font(.caption.bold()).padding(.top, 6).buttonStyle(.borderless)
    }

    private func displayView(_ item: SavedTranslation) -> some View {
        VStack(spacing: 30) {
            HStack { Text(item.target.title).font(.headline); Spacer(); Button("Done") { speech.stop(); display = nil } }
            Spacer()
            ScrollView { Text(item.translated).font(.system(size: 44, weight: .semibold, design: .rounded)).frame(maxWidth: .infinity, alignment: .leading).textSelection(.enabled) }
            Text(item.original).font(.title3).foregroundStyle(.secondary)
            Spacer()
            Button { speak(item) } label: { Label("Read aloud", systemImage: "speaker.wave.2.fill").font(.headline).padding(20).frame(maxWidth: .infinity).background(teal, in: Capsule()).foregroundStyle(.white) }
        }.padding(28).background(paper).foregroundStyle(ink)
    }

    private func isSaved(_ item: SavedTranslation) -> Bool { saved.contains { $0.source == item.source && $0.target == item.target && $0.original == item.original && $0.translated == item.translated } }
    private func toggleSaved(_ item: SavedTranslation) {
        var list = saved
        if isSaved(item) { list.removeAll { $0.source == item.source && $0.target == item.target && $0.original == item.original && $0.translated == item.translated } }
        else { list.insert(item, at: 0) }
        savedData = (try? JSONEncoder().encode(list)) ?? savedData
    }
    private func preferredVoice(_ language: TripLanguage) -> String {
        switch language { case .english: englishVoice; case .chinese: chineseVoice; case .spanish: spanishVoice }
    }
    private var voiceBinding: Binding<String> {
        Binding(get: { preferredVoice(target) }, set: { value in
            switch target { case .english: englishVoice = value; case .chinese: chineseVoice = value; case .spanish: spanishVoice = value }
        })
    }
    private var voiceOutputControls: some View {
        VStack(alignment: .leading, spacing: 10) {
            Toggle("Voice output", isOn: $voiceOutput).font(.subheadline.bold()).disabled(inputBusy)
                .onChange(of: voiceOutput) { _, enabled in if !enabled { speech.stop() } }
            Text("Read translations aloud in \(target.title).").font(.footnote).foregroundStyle(.secondary)
            if voiceOutput {
                DisclosureGroup("Voice & speed") {
                    Picker("Output voice", selection: voiceBinding) {
                        Text("Automatic").tag("")
                        ForEach(SpeechOutput.voices(for: target), id: \.identifier) { voice in Text("\(voice.name) · \(voice.language)").tag(voice.identifier) }
                    }
                    Toggle("Slower speech", isOn: $slowSpeech)
                    Text("Uses installed device voices. Download additional voices in iPhone speech accessibility settings. Test once in airplane mode before travel.").font(.footnote).foregroundStyle(.secondary)
                }.font(.subheadline).disabled(inputBusy)
            }
        }.padding(12).background(teal.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
    }
    private func speak(_ item: SavedTranslation) {
        guard !inputBusy else { return }
        if speech.speakingID == item.id { speech.stop() }
        else {
            speech.play(item, slow: slowSpeech, preferred: preferredVoice(item.target))
            if speech.speakingID == nil && !speech.message.isEmpty { error = speech.message }
        }
    }
    private func cancelTurn() {
        translationID = UUID(); configuration = nil; busy = false
        voiceInput.cancel(); speech.stop()
    }
    private func complete(_ item: SavedTranslation) {
        result = item
        if voiceOutput { speech.play(item, slow: slowSpeech, preferred: preferredVoice(item.target)) }
    }
    @MainActor private func refreshAvailability() async {
        let from = source, to = target
        let status = await LanguageAvailability().status(from: from.locale, to: to.locale)
        guard source == from, target == to else { return }
        availability = status
    }
    private func start(prepare: Bool) {
        guard !inputBusy else { return }
        editing = false; error = nil; speech.stop(); translationID = UUID()
        pendingText = input.trimmingCharacters(in: .whitespacesAndNewlines)
        if !prepare {
            let typed = input.trimmingCharacters(in: .whitespacesAndNewlines)
            if let phrase = Phrase.all.first(where: { $0.text(source).localizedCaseInsensitiveCompare(typed) == .orderedSame }) {
                complete(SavedTranslation(source: source, target: target, original: typed, translated: phrase.text(target)))
                return
            }
        }
        preparing = prepare; busy = true
        if !prepare { result = nil }
        if configuration?.source == source.locale && configuration?.target == target.locale { configuration?.invalidate() }
        else { configuration = TranslationSession.Configuration(source: source.locale, target: target.locale) }
    }
    @MainActor private func perform(_ session: TranslationSession) async {
        guard busy else { return }
        let id = translationID, from = source, to = target, text = pendingText
        defer { if translationID == id { busy = false } }
        do {
            if preparing { try await session.prepareTranslation() }
            else {
                let response = try await session.translate(text)
                guard translationID == id, !Task.isCancelled else { return }
                complete(SavedTranslation(source: from, target: to, original: text, translated: response.targetText))
            }
            await refreshAvailability()
        } catch is CancellationError { }
        catch { guard translationID == id else { return }; self.error = "Translation or download did not finish. Check that language packs are installed and retry while connected. The built-in phrasebook is always available.\n\n\(error.localizedDescription)" }
    }
}
