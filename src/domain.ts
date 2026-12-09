import type { Lang } from "./phrases";
export interface Card {
  id: string;
  from: Lang;
  to: Lang;
  original: string;
  translated: string;
  method: "phrase" | "model" | "saved";
  createdAt: number;
  viaEnglish?: boolean;
}
export interface Trip {
  name: string;
  destination: string;
  ship: string;
  cabin: string;
  returnTime: string;
  contact: string;
}
export interface UserData {
  version: 1;
  bookmarks: string[];
  cards: Card[];
  history: Card[];
  trip: Trip;
  from: Lang;
  to: Lang;
}
export const emptyData: UserData = {
  version: 1,
  bookmarks: [],
  cards: [],
  history: [],
  trip: {
    name: "",
    destination: "",
    ship: "",
    cabin: "",
    returnTime: "",
    contact: "",
  },
  from: "en",
  to: "es",
};
const langs = ["en", "zh", "es"];
export function validateBackup(value: unknown): UserData {
  if (!value || typeof value !== "object")
    throw new Error("This is not a Pocket Phrase backup.");
  const d = value as UserData;
  if (
    d.version !== 1 ||
    !langs.includes(d.from) ||
    !langs.includes(d.to) ||
    d.from === d.to ||
    !Array.isArray(d.bookmarks) ||
    !Array.isArray(d.cards) ||
    !Array.isArray(d.history) ||
    !d.trip
  )
    throw new Error("This backup has an unsupported format.");
  if (
    d.bookmarks.length > 1000 ||
    !d.bookmarks.every((x) => typeof x === "string" && x.length < 100)
  )
    throw new Error("Invalid bookmarks.");
  for (const list of [d.cards, d.history]) {
    if (list.length > 1000) throw new Error("Too many saved cards.");
    for (const c of list) {
      if (
        !c ||
        typeof c.id !== "string" ||
        !langs.includes(c.from) ||
        !langs.includes(c.to) ||
        c.from === c.to ||
        typeof c.original !== "string" ||
        typeof c.translated !== "string" ||
        c.original.length > 3000 ||
        c.translated.length > 6000 ||
        !["phrase", "model", "saved"].includes(c.method) ||
        !Number.isFinite(c.createdAt)
      )
        throw new Error("Invalid conversation card.");
    }
  }
  for (const key of Object.keys(emptyData.trip) as (keyof Trip)[]) {
    if (typeof d.trip[key] !== "string" || d.trip[key].length > 500)
      throw new Error("Invalid trip details.");
  }
  return {
    version: 1,
    from: d.from,
    to: d.to,
    bookmarks: d.bookmarks,
    cards: d.cards,
    history: d.history,
    trip: Object.fromEntries(
      Object.keys(emptyData.trip).map((k) => [k, d.trip[k as keyof Trip]]),
    ) as unknown as Trip,
  };
}
export function loadData(): { data: UserData; error?: string } {
  try {
    const raw = localStorage.getItem("pocket-phrase-v1");
    return {
      data: raw ? validateBackup(JSON.parse(raw)) : structuredClone(emptyData),
    };
  } catch {
    return {
      data: structuredClone(emptyData),
      error:
        "Saved data could not be read. Export a backup before clearing browser storage.",
    };
  }
}
export function cardFrom(
  original: string,
  translated: string,
  from: Lang,
  to: Lang,
  method: Card["method"],
  viaEnglish = false,
): Card {
  return {
    id: crypto.randomUUID(),
    original,
    translated,
    from,
    to,
    method,
    viaEnglish,
    createdAt: Date.now(),
  };
}
export function route(from: Lang, to: Lang): string[] {
  return from === to
    ? []
    : from === "en" || to === "en"
      ? [`${from}-${to}`]
      : [`${from}-en`, `en-${to}`];
}
export function tripText(t: Trip) {
  return [
    ["Traveler", t.name],
    ["Destination", t.destination],
    ["Ship / hotel", t.ship],
    ["Cabin / room", t.cabin],
    ["Return time (confirm local or ship time)", t.returnTime],
    ["Emergency contact", t.contact],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
}
