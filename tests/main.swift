import Foundation

func check(_ condition: @autoclosure () -> Bool, _ message: String) {
    guard condition() else { fatalError(message) }
}
check(Set(Phrase.all.map(\.id)).count == Phrase.all.count, "Phrase IDs must be unique")
check(Phrase.all.count == 114, "Expected 114 bundled phrases")
for phrase in Phrase.all {
    check(Phrase.categories.contains(phrase.category), "Unknown category")
    for language in TripLanguage.allCases {
        check(!phrase.text(language).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, "Missing offline translation")
    }
}
for source in TripLanguage.allCases {
    for target in TripLanguage.allCases where source != target {
        let phrase = Phrase.all[0]
        let item = SavedTranslation(source: source, target: target, original: phrase.text(source), translated: phrase.text(target))
        let data = try JSONEncoder().encode([item])
        let decoded = try JSONDecoder().decode([SavedTranslation].self, from: data)[0]
        check(decoded.id == item.id && decoded.source == source && decoded.target == target && decoded.translated == phrase.text(target), "Saved translation round-trip failed")
    }
}
print("PASS: 114 bundled phrases × 3 languages, categories, unique IDs, and saved translations in all 6 directions")
