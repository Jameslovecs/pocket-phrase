import { describe, it, expect } from "vitest";
import {
  phrases,
  findPhrase,
  searchPhrases,
  languages,
  scenes,
} from "../src/phrases";
import { route, validateBackup, emptyData, tripText } from "../src/domain";
describe("offline phrasebook", () => {
  it("ships complete, unique phrases for every scene and direction", () => {
    expect(phrases.length).toBe(114);
    expect(new Set(phrases.map((p) => p.id)).size).toBe(114);
    for (const p of phrases) {
      expect(scenes.some((s) => s.id === p.scene)).toBe(true);
      for (const l of languages) expect(p[l.id].length).toBeGreaterThan(2);
    }
  });
  it("matches exact phrases with punctuation and spacing differences without inventing translations", () => {
    expect(findPhrase("  HELLO  ", "en")?.es).toBe("¡Hola!");
    expect(findPhrase("洗手间在哪里", "zh")?.en).toBe("Where is the restroom?");
    expect(findPhrase("I want two coffees tomorrow", "en")).toBeUndefined();
  });
  it("searches all three languages and respects scene and bookmarks", () => {
    expect(searchPhrases("船", "cruise").length).toBeGreaterThan(5);
    expect(searchPhrases("ambulancia", "all")[0].scene).toBe("help");
    expect(searchPhrases("water", "all", ["flight-10"])).toHaveLength(1);
  });
});
describe("translation routing and backup integrity", () => {
  it("uses the correct models in all six directions", () => {
    expect(route("en", "es")).toEqual(["en-es"]);
    expect(route("es", "en")).toEqual(["es-en"]);
    expect(route("zh", "en")).toEqual(["zh-en"]);
    expect(route("en", "zh")).toEqual(["en-zh"]);
    expect(route("zh", "es")).toEqual(["zh-en", "en-es"]);
    expect(route("es", "zh")).toEqual(["es-en", "en-zh"]);
    expect(route("en", "en")).toEqual([]);
  });
  it("roundtrips a complete backup", () => {
    expect(validateBackup(JSON.parse(JSON.stringify(emptyData)))).toEqual(
      emptyData,
    );
  });
  it("rejects malformed backups, unbounded values, and unsupported versions", () => {
    for (const d of [
      { ...emptyData, version: 2 },
      { ...emptyData, from: "fr" },
      { ...emptyData, to: "en" },
      { ...emptyData, cards: [{ id: "bad" }] },
      { ...emptyData, trip: { ...emptyData.trip, name: "a".repeat(501) } },
    ])
      expect(() => validateBackup(d)).toThrow();
  });
  it("preserves user text as text, including markup, without rendering it", () => {
    const d = {
      ...emptyData,
      trip: { ...emptyData.trip, name: "<script>alert(1)</script>" },
    };
    expect(validateBackup(d).trip.name).toBe(d.trip.name);
    expect(tripText(d.trip)).toBe("Traveler: <script>alert(1)</script>");
  });
});
