import Foundation

enum TripLanguage: String, CaseIterable, Identifiable, Codable {
    case chinese = "zh-Hans", english = "en", spanish = "es"
    var id: String { rawValue }
    var title: String { switch self { case .chinese: "Chinese"; case .english: "English"; case .spanish: "Spanish" } }
    var locale: Locale.Language { Locale.Language(identifier: rawValue) }
    var voiceCode: String { switch self { case .chinese: "zh-CN"; case .english: "en-US"; case .spanish: "es-ES" } }
}

struct Phrase: Identifiable {
    let id: Int
    let category: String
    let zh: String
    let en: String
    let es: String
    func text(_ language: TripLanguage) -> String {
        switch language { case .chinese: zh; case .english: en; case .spanish: es }
    }

}

struct SavedTranslation: Identifiable, Codable {
    var id = UUID()
    let source: TripLanguage
    let target: TripLanguage
    let original: String
    let translated: String
}
