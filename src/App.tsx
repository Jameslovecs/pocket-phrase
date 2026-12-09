import { useEffect, useRef, useState, useId, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  Copy,
  Download,
  Globe2,
  Heart,
  HelpCircle,
  Languages,
  LoaderCircle,
  MapPin,
  Maximize2,
  MessageCircle,
  MoreHorizontal,
  Plane,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Ship,
  Smartphone,
  Speaker,
  Trash2,
  Upload,
  Utensils,
  Volume2,
  Wifi,
  WifiOff,
  X,
  Hotel,
  Luggage,
  StopCircle,
  FileDown,
} from "lucide-react";
import {
  languages,
  phrases,
  scenes,
  findPhrase,
  searchPhrases,
  type Lang,
  type Phrase,
  type Scene,
} from "./phrases";
import {
  cardFrom,
  loadData,
  validateBackup,
  tripText,
  type Card,
  type Trip,
  type UserData,
} from "./domain";
import {
  downloadPack,
  installedPacks,
  packs,
  voicePack,
  voicePacks,
  chooseInputPack,
  allPacks,
  packFiles,
  readyFor,
  removePack,
  MODEL_CACHE,
  type DownloadProgress,
} from "./packs";
import { translate, stopTranslation, cancelTranslation } from "./translator";
import { VoiceInput } from "./VoiceInput";
import { stopTranscription } from "./voice";
import { APP_VERSION, UPDATE_DRAFT, savedDraft, reloadWithDraft, shellStatus, newerVersion } from "./updates";
import { LocalSpeechPlayer, idlePlayback, getSpeechVoices, localVoices, chooseVoice, loadOutputPreferences, OUTPUT_PREFERENCES_KEY, VOICES_CHANGED, type PlaybackState } from "./speech";

type Tab = "translate" | "phrases" | "saved" | "trip";
type Modal = "packs" | "install" | "about" | null;
const icons = {
  essentials: MessageCircle,
  flight: Plane,
  cruise: Ship,
  food: Utensils,
  stay: Hotel,
  explore: Compass,
  help: Heart,
};
const name = (id: Lang) => languages.find((l) => l.id === id)!.name;
const nativeName = (id: Lang) => languages.find((l) => l.id === id)!.native;
const tabs: { id: Tab; label: string; icon: typeof MessageCircle }[] = [
  { id: "translate", label: "Translate", icon: Languages },
  { id: "phrases", label: "Phrasebook", icon: BookOpen },
  { id: "saved", label: "Saved", icon: Bookmark },
  { id: "trip", label: "My trip", icon: Luggage },
];

function ModalBox({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const titleId = useId();
  const previous = useRef(document.activeElement as HTMLElement | null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      previous.current?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`modal ${wide ? "wide" : ""}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-head">
        <h2 id={titleId}>{title}</h2>
        <button
          autoFocus
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function App() {
  const [initial] = useState(loadData);
  const [data, setData] = useState(initial.data);
  const [storageError, setStorageError] = useState(initial.error || "");
  const [tab, setTab] = useState<Tab>("translate");
  const [modal, setModal] = useState<Modal>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [offlineReady, setOfflineReady] = useState(false);
  const [installed, setInstalled] = useState<string[]>([]);
  const [checkingPacks, setCheckingPacks] = useState(true);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [downloadError, setDownloadError] = useState("");
  const [cacheError, setCacheError] = useState("");
  const [repairing, setRepairing] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState("");
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [text, setText] = useState(savedDraft);
  const [result, setResult] = useState<Card | null>(null);
  const [working, setWorking] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [scene, setScene] = useState<Scene | "all">("all");
  const [query, setQuery] = useState("");
  const [showCard, setShowCard] = useState<Card | null>(null);
  const [showTrip, setShowTrip] = useState(false);
  const [toast, setToast] = useState("");
  const [outputPrefs, setOutputPrefs] = useState(loadOutputPreferences);
  const [inputModel, setInputModel] = useState(() => { try { return localStorage.getItem("pocket-input-model") || "auto"; } catch { return "auto"; } });
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(getSpeechVoices);
  const [playback, setPlayback] = useState<PlaybackState>(idlePlayback);
  const player = useRef<LocalSpeechPlayer | null>(null);
  if (!player.current) player.current = new LocalSpeechPlayer(setPlayback);
  const translationJob = useRef(0);
  const speechId = playback.phase === "starting" || playback.phase === "playing" ? playback.id : "";
  const slow = outputPrefs.slow;
  const setSlow = (value: boolean) => setOutputPrefs((p) => ({ ...p, slow: value }));
  const [storageEstimate, setStorageEstimate] = useState("");
  const [persistent, setPersistent] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const from = data.from,
    to = data.to;
  const ready = readyFor(from, to, installed);
  const targetVoices = localVoices(to, voices);
  const selectedVoice = chooseVoice(to, voices, outputPrefs.voices[to]);
  const selectedInputPack = chooseInputPack(from, installed, inputModel);
  const voiceReady = !!selectedInputPack;
  const inputBusy = working || voiceBusy;
  const matched = findPhrase(text, from);
  const filtered = searchPhrases(query, scene);
  const savedPhrases = phrases.filter((p) => data.bookmarks.includes(p.id));
  useEffect(() => {
    try { sessionStorage.removeItem(UPDATE_DRAFT); } catch { /* Optional draft recovery. */ }
    const url = new URL(location.href);
    if (url.searchParams.get("update") === APP_VERSION) {
      url.searchParams.delete("update"); url.searchParams.set("updated", APP_VERSION);
      history.replaceState(null, "", url);
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("pocket-phrase-v1", JSON.stringify(data));
      setStorageError("");
    } catch {
      setStorageError(
        "Your browser could not save changes. Export a backup before closing this page.",
      );
    }
  }, [data]);
  useEffect(() => {
    const update = () => {
      setOnline(navigator.onLine);
    };
    const storage = (e: StorageEvent) => {
      if (e.key === "pocket-phrase-v1" && e.newValue) {
        try {
          setData(validateBackup(JSON.parse(e.newValue)));
        } catch {
          /* Ignore invalid external writes. */
        }
      }
    };
    const install = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("storage", storage);
    window.addEventListener("beforeinstallprompt", install);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("storage", storage);
      window.removeEventListener("beforeinstallprompt", install);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    installedPacks()
      .then(setInstalled)
      .catch(() =>
        setDownloadError(
          "Offline storage is unavailable in this browser. Try a regular browser tab instead of private browsing.",
        ),
      ).finally(() => setCheckingPacks(false));
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then(() => navigator.serviceWorker.ready)
        .then(async (registration) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = (e) => {
            setOfflineReady(!!e.data.ready);
            if (newerVersion(e.data.appVersion)) setUpdateAvailable(e.data.appVersion);
            if (!e.data.ready)
              setCacheError(
                "Offline files are incomplete. Reconnect and tap Repair offline files below.",
              );
            channel.port1.close();
          };
          registration.active?.postMessage("CHECK_READY", [channel.port2]);
        })
        .catch(() => {
          setOfflineReady(false);
          setCacheError(
            "Offline files could not be saved. Reconnect and tap Repair offline files below.",
          );
        });
    }
    navigator.storage
      ?.persisted?.()
      .then(setPersistent)
      .catch(() => {});
    navigator.storage
      ?.estimate?.()
      .then((s) =>
        setStorageEstimate(
          `${Math.round((s.usage || 0) / 1e6)} MB used on this device`,
        ),
      )
      .catch(() => {});
    const refresh = () => {
      if (document.visibilityState === "visible")
        installedPacks()
          .then(setInstalled)
          .catch(() => {});
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const inspect = async () => {
      try {
        const status = await shellStatus(navigator.serviceWorker.controller);
        setOfflineReady(status.ready);
        if (newerVersion(status.appVersion)) setUpdateAvailable(status.appVersion);
      } catch { /* The first install may still be in progress. */ }
    };
    const message = (event: MessageEvent) => {
      if (event.data?.type === "APP_UPDATED" && newerVersion(event.data.appVersion)) setUpdateAvailable(event.data.appVersion);
    };
    const refresh = () => {
      if (!document.hidden && navigator.onLine) void navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {});
    };
    navigator.serviceWorker.addEventListener("controllerchange", inspect);
    navigator.serviceWorker.addEventListener("message", message);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    refresh();
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", inspect);
      navigator.serviceWorker.removeEventListener("message", message);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, []);
  useEffect(() => {
    const refresh = () => setVoices(getSpeechVoices());
    refresh();
    window.addEventListener(VOICES_CHANGED, refresh);
    const retry = setTimeout(refresh, 1200);
    return () => { clearTimeout(retry); window.removeEventListener(VOICES_CHANGED, refresh); };
  }, []);
  useEffect(() => {
    try { localStorage.setItem(OUTPUT_PREFERENCES_KEY, JSON.stringify(outputPrefs)); } catch { /* Device preferences are optional. */ }
  }, [outputPrefs]);
  useEffect(() => {
    stopTranscription();
    try { localStorage.setItem("pocket-input-model", inputModel); } catch { /* Optional preference. */ }
  }, [inputModel]);
  useEffect(() => {
    if (playback.phase === "error" && playback.id !== result?.id && playback.id !== "voice-test") setToast(playback.message);
  }, [playback]);
  useEffect(() => {
    cancelProcessing();
    player.current?.stop();
  }, [from, to, tab, modal]);
  useEffect(() => {
    const hide = () => { if (document.hidden) { cancelProcessing(); stopTranslation(); stopTranscription(); player.current?.stop(); } };
    const leave = () => { cancelProcessing(); stopTranslation(); stopTranscription(); player.current?.stop(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", leave); leave(); };
  }, []);
  function cancelProcessing() {
    translationJob.current++;
    cancelTranslation();
    setWorking(false); setStatus("");
  }
  function notify(message: string) {
    setToast(message);
  }
  async function checkForUpdates() {
    setCheckingUpdate(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      await registration.update();
      const worker = registration.installing || registration.waiting;
      if (worker && worker.state !== "activated") {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("The update is still downloading. Try again in a moment.")), 60000);
          worker.addEventListener("statechange", () => {
            if (worker.state === "activated") { clearTimeout(timer); resolve(); }
            if (worker.state === "redundant") { clearTimeout(timer); reject(new Error("The update could not finish. Check your connection and try again.")); }
          });
        });
      }
      const status = await shellStatus(registration.active);
      if (newerVersion(status.appVersion)) setUpdateAvailable(status.appVersion);
      else notify(`You're using the latest version: ${APP_VERSION}.`);
    } catch (e) { notify(e instanceof Error ? e.message : "Reconnect to check for an app update."); }
    finally { setCheckingUpdate(false); }
  }
  async function repairOffline() {
    setRepairing(true);
    setCacheError("");
    try {
      const r = await navigator.serviceWorker.ready;
      await new Promise<void>((resolve, reject) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => {
          channel.port1.close();
          reject(
            new Error(
              "Repair timed out. Check your connection and reload to retry.",
            ),
          );
        }, 90000);
        channel.port1.onmessage = (e) => {
          clearTimeout(timer);
          channel.port1.close();
          setOfflineReady(!!e.data.ready);
          e.data.ready
            ? resolve()
            : reject(
                new Error(
                  "Not all offline files could be saved. Check your connection and free storage.",
                ),
              );
        };
        r.active?.postMessage("REPAIR", [channel.port2]);
      });
      notify(
        "Offline app files repaired. Language packs and saved words were kept.",
      );
    } catch (e) {
      setCacheError(
        e instanceof Error ? e.message : "Could not repair offline files.",
      );
    } finally {
      setRepairing(false);
    }
  }
  async function removeAllPacks() {
    if (
      !window.confirm(
        "Remove all language and voice downloads, including incomplete files? Your saved cards and trip details will stay.",
      )
    )
      return;
    stopTranslation();
    stopTranscription();
    try {
      await caches.delete(MODEL_CACHE);
      setInstalled([]);
      setDownloadError("");
      notify("All language downloads removed.");
    } catch {
      setDownloadError(
        "Could not remove language downloads. Try closing other tabs.",
      );
    }
  }

  function changeLang(which: "from" | "to", value: Lang) {
    if (inputBusy) return;
    setData((d) => ({
      ...d,
      [which]: value,
      ...(d[which === "from" ? "to" : "from"] === value
        ? { [which === "from" ? "to" : "from"]: d[which] }
        : {}),
    }));
    setResult(null);
    setError("");
  }
  function swap() {
    if (inputBusy) return;
    setData((d) => ({ ...d, from: d.to, to: d.from }));
    setText("");
    setResult(null);
    setError("");
  }
  function bookmark(id: string) {
    setData((d) => ({
      ...d,
      bookmarks: d.bookmarks.includes(id)
        ? d.bookmarks.filter((i) => i !== id)
        : [...d.bookmarks, id],
    }));
  }
  function isSaved(card: Card) {
    return data.cards.some(
      (c) =>
        c.from === card.from &&
        c.to === card.to &&
        c.original === card.original &&
        c.translated === card.translated,
    );
  }
  function saveCard(card: Card) {
    if (isSaved(card)) {
      setData((d) => ({
        ...d,
        cards: d.cards.filter(
          (c) =>
            !(
              c.from === card.from &&
              c.to === card.to &&
              c.original === card.original &&
              c.translated === card.translated
            ),
        ),
      }));
      notify("Removed from saved cards.");
    } else {
      setData((d) => ({ ...d, cards: [card, ...d.cards].slice(0, 500) }));
      notify("Saved on this device.");
    }
  }
  function phraseCard(p: Phrase) {
    return cardFrom(p[from], p[to], from, to, "phrase");
  }
  function remember(card: Card) {
    setResult(card);
    setData((d) => ({ ...d, history: [card, ...d.history].slice(0, 50) }));
  }
  async function runTranslation(input: string, autoSpeak: boolean, signal?: AbortSignal): Promise<boolean> {
    if (!input || signal?.aborted) return false;
    const id = ++translationJob.current;
    const current = () => translationJob.current === id && !signal?.aborted;
    const cancel = () => { if (translationJob.current === id) cancelProcessing(); };
    signal?.addEventListener("abort", cancel, { once: true });
    player.current?.stop();
    setError(""); setResult(null); setWorking(true);
    try {
      let card: Card;
      const phrase = findPhrase(input, from);
      const cached = [...data.cards, ...data.history].find((c) => c.from === from && c.to === to && c.original === input);
      if (phrase) card = cardFrom(input, phrase[to], from, to, "phrase");
      else if (cached) card = { ...cached, id: crypto.randomUUID(), method: "saved", createdAt: Date.now() };
      else {
        setStatus("Checking your language packs…");
        const verified = await installedPacks().catch(() => []);
        if (!current()) return false;
        setInstalled(verified);
        if (!readyFor(from, to, verified)) throw new Error("Download the language packs for this direction to translate your own words. Your recognized or typed text is kept below.");
        setStatus("Translating on this device…");
        const translated = await translate(input, from, to, (message) => { if (current()) setStatus(message); });
        card = cardFrom(input, translated, from, to, "model", from !== "en" && to !== "en");
      }
      if (!current()) return false;
      remember(card);
      if (autoSpeak) void player.current?.play(card.translated, card.to, card.id, outputPrefs.voices[card.to], outputPrefs.slow);
      return true;
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : "Translation could not finish. Your text is kept below.");
      return false;
    } finally {
      signal?.removeEventListener("abort", cancel);
      if (translationJob.current === id) { setWorking(false); setStatus(""); }
    }
  }
  async function submit() {
    if (inputBusy || !text.trim()) return;
    if (outputPrefs.enabled) player.current?.prime(to, outputPrefs.voices[to]);
    await runTranslation(text.trim(), outputPrefs.enabled);
  }
  async function translateRecording(transcript: string, signal: AbortSignal) {
    if (signal.aborted) return false;
    const input = transcript.trim().slice(0, 300);
    setText(input);
    if (transcript.length > 300) notify("The first 300 characters were translated. Use another short recording for the rest.");
    return runTranslation(input, outputPrefs.enabled, signal);
  }
  async function download(id: string) {
    if (abort.current) return;
    setDownloadError("");
    const controller = new AbortController();
    abort.current = controller;
    setProgress({
      id,
      loaded: 0,
      total: packFiles(allPacks.find((p) => p.id === id)!).reduce((sum, file) => sum + file.size, 0),
      file: "Preparing download",
    });
    try {
      const run = async () => {
        const s = await downloadPack(id, setProgress, controller.signal);
        setInstalled(s);
      };
      if (navigator.locks)
        await navigator.locks.request(
          "pocket-language-download",
          { ifAvailable: true },
          async (lock) => {
            if (!lock)
              throw new Error(
                "A download is already running in another tab. Finish it there first.",
              );
            await run();
          },
        );
      else await run();
      notify(`${voicePacks.some(p => p.id === id) ? "Speech" : "Language"} pack saved. Test it in airplane mode before you leave.`);
    } catch (e) {
      setDownloadError(
        controller.signal.aborted
          ? "Download paused. Retry to continue from completed files."
          : e instanceof Error
            ? e.message
            : "Download failed. Check your connection and free storage.",
      );
    } finally {
      abort.current = null;
      setProgress(null);
    }
  }
  async function remove(id: string) {
    if (
      !window.confirm(
        "Remove this language pack from this device? You can download it again later.",
      )
    )
      return;
    stopTranslation();
    stopTranscription();
    await removePack(id);
    setInstalled(await installedPacks());
    notify("Language pack removed.");
  }
  function speak(card: Card) {
    if (inputBusy) { notify("Finish or cancel the current turn before playing audio."); return; }
    if (speechId === card.id) { player.current?.stop(); return; }
    void player.current?.playFromTap(card.translated, card.to, card.id, outputPrefs.voices[card.to], outputPrefs.slow);
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify("Copied.");
    } catch {
      notify("Copy is unavailable. Press and hold the text to select it.");
    }
  }
  function exportBackup() {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pocket-phrase-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Backup exported. Keep it somewhere safe.");
  }
  async function importBackup(file: File) {
    try {
      if (file.size > 2_000_000)
        throw new Error("This backup is too large (maximum 2 MB).");
      const next = validateBackup(JSON.parse(await file.text()));
      if (
        window.confirm(
          "Replace the saved phrases, cards, history, and trip on this device with this backup?",
        )
      ) {
        setData(next);
        notify("Backup restored.");
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not read this backup.");
    }
    if (importRef.current) importRef.current.value = "";
  }
  const actions = (card: Card, includeAudio = true) => (
    <div className="card-actions">
      {includeAudio && <button
        onClick={() => speak(card)}
        aria-label={`Listen in ${name(card.to)}`}
      >
        <Volume2 size={17} />
        {speechId === card.id ? "Stop" : "Listen"}
      </button>}
      <button onClick={() => setShowCard(card)}>
        <Maximize2 size={16} />
        Show card
      </button>
      <button
        className={isSaved(card) ? "selected" : ""}
        onClick={() => saveCard(card)}
        aria-label={isSaved(card) ? "Unsave translation" : "Save translation"}
      >
        <Bookmark size={17} fill={isSaved(card) ? "currentColor" : "none"} />
        <span>{isSaved(card) ? "Saved" : "Save"}</span>
      </button>
      <button
        className="icon-button"
        aria-label="Copy translation"
        onClick={() => copy(card.translated)}
      >
        <Copy size={16} />
      </button>
    </div>
  );
  const renderPhrase = (p: Phrase) => {
    const c = phraseCard(p);
    return (
      <article className="phrase-card" key={p.id}>
        <div className="phrase-card-top">
          <span className="eyebrow">
            {scenes.find((s) => s.id === p.scene)?.name}
          </span>
          <button
            className="icon-button"
            aria-label={`${data.bookmarks.includes(p.id) ? "Unsave" : "Save"} phrase: ${p.en}`}
            onClick={() => bookmark(p.id)}
          >
            <Bookmark
              size={19}
              fill={data.bookmarks.includes(p.id) ? "currentColor" : "none"}
            />
          </button>
        </div>
        <p className="phrase-source" lang={from}>
          {p[from]}
        </p>
        <p className="phrase-target" lang={to}>
          {p[to]}
        </p>
        <div className="phrase-controls">
          <button onClick={() => setShowCard(c)}>
            <Maximize2 size={16} />
            Show card
          </button>
          <button onClick={() => speak(c)} aria-label={`Listen: ${p.en}`}>
            <Volume2 size={18} />
          </button>
        </div>
      </article>
    );
  };
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setTab("translate");
          }}
        >
          <span className="brand-mark">
            <MessageCircle size={26} />
            <span />
          </span>
          <span>
            Pocket
            <br />
            <b>Phrase</b>
          </span>
        </a>
        <div className="sidebar-caption">
          A LITTLE CONFIDENCE.
          <br />
          ANYWHERE YOU GO.
        </div>
        <nav aria-label="Main navigation">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? "active" : ""}
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
            >
              <t.icon size={21} />
              {t.label}
              {t.id === "saved" &&
                data.cards.length + data.bookmarks.length > 0 && (
                  <span className="nav-count">
                    {data.cards.length + data.bookmarks.length}
                  </span>
                )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="offline-kit">
            <div className="kit-icon">
              <Download size={23} />
            </div>
            <h3>Pack your words.</h3>
            <p>
              A few minutes online.
              <br />A whole trip connected.
            </p>
            <button onClick={() => setModal("packs")}>
              Prepare for offline
            </button>
          </div>
          <button className="sidebar-link" onClick={() => setModal("install")}>
            <Smartphone size={17} />
            Install the app
          </button>
          <button className="sidebar-link" onClick={() => setModal("about")}>
            <HelpCircle size={17} />
            About & privacy
          </button>
          <span className="sidebar-foot">No account. No roaming bill.</span>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span className="mobile-brand">
            <MessageCircle size={24} />
            Pocket Phrase
          </span>
          <span className="topbar-caption">LESS LOST. MORE LOCAL.</span>
          <div className="topbar-right">
            <span className={`connection ${online ? "" : "disconnected"}`}>
              {online ? <Wifi size={15} /> : <WifiOff size={15} />}
              <span>{online ? "Online" : "You’re offline"}</span>
            </span>
            <button
              className="subtle-button"
              aria-label="Offline kit"
              onClick={() => setModal("packs")}
            >
              <Download size={16} />
              <span>Offline kit</span>
            </button>
          </div>
        </header>
        <main id="main">
          {updateAvailable && <div className="notice app-update" role="status">
            <span>A new version is ready. Your saved words and downloads will stay.</span>
            <button className="secondary compact" disabled={inputBusy || !!speechId || !!progress} onClick={() => reloadWithDraft(text)}>Update app</button>
          </div>}
          <div className="page-heading">
            <div>
              <div className="eyebrow">YOUR POCKET TRAVEL COMPANION</div>
              <h1>
                {tab === "translate" ? (
                  <>
                    Words that travel
                    <br className="desktop-break" /> with you
                    <span className="orange">.</span>
                  </>
                ) : tab === "phrases" ? (
                  <>
                    A phrase for
                    <br className="desktop-break" /> every little moment
                    <span className="orange">.</span>
                  </>
                ) : tab === "saved" ? (
                  <>
                    Your words.
                    <br className="desktop-break" /> Ready when you are
                    <span className="orange">.</span>
                  </>
                ) : (
                  <>
                    A smoother trip
                    <br className="desktop-break" /> starts here
                    <span className="orange">.</span>
                  </>
                )}
              </h1>
              <p>
                {tab === "translate"
                  ? "From your first hello to finding your way home."
                  : tab === "phrases"
                    ? `${phrases.length} useful phrases. Three languages. No download needed.`
                    : tab === "saved"
                      ? "Keep the important things close. Saved only on this device."
                      : "Your essentials, together. Available even without a signal."}
              </p>
            </div>
            <div className="travel-stamp" aria-hidden="true">
              <Globe2 />
              <span>
                GO FAR.
                <br />
                FEEL CLOSER.
              </span>
              <div>EN · 中文 · ES</div>
            </div>
          </div>
          {storageError && (
            <div role="alert" className="notice error">
              {storageError}
              <button onClick={exportBackup}>Export backup</button>
            </div>
          )}
          {(tab === "translate" || tab === "phrases") && (
            <div className="language-bar">
              <label>
                <span>I SPEAK</span>
                <div>
                  <select
                    aria-label="Source language"
                    value={from}
                    onChange={(e) => changeLang("from", e.target.value as Lang)}
                    disabled={inputBusy}
                  >
                    {languages.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                        {l.id === "en" ? "" : ` · ${l.native}`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={17} />
                </div>
              </label>
              <button
                aria-label="Swap languages"
                className="swap-button"
                onClick={swap}
                disabled={inputBusy}
              >
                <ArrowLeftRight size={20} />
              </button>
              <label>
                <span>TRANSLATE TO</span>
                <div>
                  <select
                    aria-label="Target language"
                    value={to}
                    onChange={(e) => changeLang("to", e.target.value as Lang)}
                    disabled={inputBusy}
                  >
                    {languages.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                        {l.id === "en" ? "" : ` · ${l.native}`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={17} />
                </div>
              </label>
              <span className="language-note">
                <ShieldCheck size={17} />
                Your words stay here
              </span>
            </div>
          )}
          {tab === "translate" && (
            <div className="translate-layout">
              <section className="translator-panel" aria-label="Translator">
                <div className="input-heading">
                  <span className="eyebrow">SAY SOMETHING</span>
                  <button
                    className="text-button"
                    onClick={() => {
                      setText("");
                      setResult(null);
                      setError("");
                    }}
                    disabled={inputBusy || !text}
                  >
                    Clear
                  </button>
                </div>
                <div className="output-settings">
                  <label className="output-toggle">
                    <Volume2 size={19} />
                    <span><strong>Voice output</strong><small>Read translations aloud in {name(to)}</small></span>
                    <input type="checkbox" role="switch" aria-label="Voice output" checked={outputPrefs.enabled} disabled={inputBusy} onChange={(e) => {
                      setOutputPrefs((p) => ({ ...p, enabled: e.target.checked }));
                      if (!e.target.checked) player.current?.stop();
                    }} />
                  </label>
                  {outputPrefs.enabled && <details className="voice-options">
                    <summary>Voice & speed <span>{selectedVoice ? `${selectedVoice.name} · offline` : "Set up a local voice"}</span></summary>
                    <label className="voice-select-label">Output voice
                      <select aria-label="Output voice" disabled={inputBusy || !targetVoices.length} value={targetVoices.some((v) => v.voiceURI === outputPrefs.voices[to]) ? outputPrefs.voices[to] : ""} onChange={(e) => setOutputPrefs((p) => ({ ...p, voices: { ...p.voices, [to]: e.target.value } }))}>
                        <option value="">Automatic{selectedVoice ? ` · ${selectedVoice.name}` : " · no local voice"}</option>
                        {targetVoices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}
                      </select>
                    </label>
                    <div className="voice-option-actions">
                      <label className="slow-toggle"><input type="checkbox" checked={slow} disabled={inputBusy} onChange={(e) => setSlow(e.target.checked)} />Slower speech</label>
                      <button className="text-button" disabled={inputBusy || !selectedVoice} onClick={() => {
                        void player.current?.playFromTap({ en: "Hello. Your English voice is ready.", es: "Hola. Esta es la voz en español.", zh: "你好，这是中文语音。" }[to], to, "voice-test", outputPrefs.voices[to], slow);
                      }}>Test voice</button>
                      <button className="text-button" disabled={inputBusy} onClick={() => { player.current?.stop(); setVoices(getSpeechVoices(true)); }}>Refresh voices</button>
                    </div>
                    {!selectedVoice && <p className="voice-availability">No offline {name(to)} voice found yet. Set up a local voice, then refresh. Text translation still works.</p>}
                    <p className="fineprint">Only voices installed on your device appear here. In iPhone Settings, search for Voices and download your language in the speech accessibility settings. Return here and refresh voices. Test once in airplane mode before traveling.</p>
                  </details>}
                  {playback.id === "voice-test" && playback.message && <p className="voice-message" role="status">{playback.message}</p>}
                </div>
                <VoiceInput
                  key={`${from}-${to}`}
                  lang={from}
                  installed={voiceReady}
                  packId={selectedInputPack?.id}
                  checking={checkingPacks}
                  disabled={working || checkingPacks}
                  active={!modal}
                  voiceOutput={outputPrefs.enabled}
                  onGetPack={() => setModal("packs")}
                  onBusy={setVoiceBusy}
                  onStart={() => { player.current?.stop(); setError(""); }}
                  onFinishTap={() => { if (outputPrefs.enabled) player.current?.prime(to, outputPrefs.voices[to]); }}
                  onTranslate={translateRecording}
                  onCancel={() => { cancelProcessing(); player.current?.stop(); }}
                />
                <details className="recognition-options">
                  <summary>Speech recognition <span>{selectedInputPack?.name || "Choose a speech pack"}</span></summary>
                  <label className="voice-select-label">Recognition model
                    <select aria-label="Recognition model" value={voicePacks.some(p => p.id === inputModel && p.languages.includes(from)) ? inputModel : "auto"} disabled={inputBusy} onChange={e => setInputModel(e.target.value)}>
                      <option value="auto">Recommended for {name(from)}</option>
                      {voicePacks.filter(p => p.languages.includes(from)).map(p => <option key={p.id} value={p.id} disabled={!installed.includes(p.id)}>{p.name}{installed.includes(p.id) ? "" : " · download first"}</option>)}
                    </select>
                  </label>
                  <p className="fineprint">For quicker Mandarin and English recognition, download Fast Chinese & English speech. Enhanced Spanish speech is a larger, slower option. The compact pack is faster for Spanish and uses less storage.</p>
                  <button className="text-button" disabled={inputBusy} onClick={() => setModal("packs")}>Manage speech packs</button>
                </details>
                <textarea
                  lang={from}
                  aria-label="Text to translate"
                  placeholder={
                    from === "en"
                      ? "What would you like to say?"
                      : from === "zh"
                        ? "你想说什么？"
                        : "¿Qué le gustaría decir?"
                  }
                  maxLength={300}
                  value={text}
                  disabled={inputBusy}
                  onChange={(e) => {
                    setText(e.target.value);
                    setResult(null);
                    setError("");
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                      e.preventDefault();
                      submit();
                    }
                  }}
                />
                <div className="input-bottom">
                  <span>{text.length}/300 · Short sentences work best</span>
                  <button
                    className="primary"
                    onClick={working ? cancelProcessing : submit}
                    disabled={!text.trim() || voiceBusy}
                  >
                    {working ? (
                      <>
                        <StopCircle size={18} />
                        Stop
                      </>
                    ) : (
                      <>
                        <Languages size={19} />
                        Translate
                      </>
                    )}
                  </button>
                </div>
                {working && !voiceBusy && (
                  <div role="status" className="engine-status">
                    <LoaderCircle className="spin" size={18} />
                    {status}
                  </div>
                )}
                {error && (
                  <div className="notice error" role="alert">
                    <p>{error}</p>
                    {!ready && (
                      <button onClick={() => setModal("packs")}>
                        Get language packs
                      </button>
                    )}
                  </div>
                )}
                {result ? (
                  <div className="translation-result" aria-live="polite">
                    <div className="result-heading">
                      <span className="eyebrow">{name(result.to)}</span>
                      <span className="small-badge">
                        {result.method === "phrase"
                          ? "Built-in phrase"
                          : result.method === "saved"
                            ? "Saved translation"
                            : "On-device translation"}
                      </span>
                    </div>
                    <p lang={result.to} className="translated-text">
                      {result.translated}
                    </p>
                    {result.viaEnglish && (
                      <p className="fineprint">
                        Translated via English. Keep sentences simple and
                        confirm important details.
                      </p>
                    )}
                    <div className="voice-result-output">
                      <button className="primary play-translation" disabled={inputBusy} onClick={() => speak(result)} aria-label={speechId === result.id ? "Stop translation audio" : "Play translation"}>
                        {speechId === result.id ? <StopCircle size={21} /> : <Volume2 size={21} />}
                        {speechId === result.id ? "Stop audio" : "Play translation"}
                      </button>
                      <div><strong>{name(result.to)} audio</strong><span>{playback.id === result.id && playback.message ? playback.message : "Replay whenever you need. Both texts are kept."}</span></div>
                    </div>
                    {playback.id === result.id && playback.phase === "error" && <p className="notice audio-notice" role="status">{playback.message}</p>}
                    {actions(result, false)}
                    <button className="reply-button" onClick={swap}>
                      <ArrowLeftRight size={16} />
                      Let them reply in {name(to)}
                    </button>
                  </div>
                ) : (
                  <div className="translation-empty">
                    <span className="empty-bubbles">
                      <MessageCircle />
                      <MessageCircle />
                    </span>
                    <p>
                      A small sentence.
                      <br />
                      <b>A whole new connection.</b>
                    </p>
                    <span>
                      {matched
                        ? "This phrase is built in and ready offline."
                        : ready
                          ? "Language packs ready. Translation runs on this device."
                          : "Try a phrase below, or download packs for your own words."}
                    </span>
                  </div>
                )}
                <div className="privacy-line">
                  <ShieldCheck size={15} />
                  Private by design. No text is sent to a translation server.
                </div>
              </section>
              <aside className="right-column">
                <div className="quick-card">
                  <span className="eyebrow">A GOOD PLACE TO START</span>
                  <h2>
                    Little words.
                    <br /> Big difference.
                  </h2>
                  {[
                    "essentials-14",
                    "flight-10",
                    "essentials-3",
                    "essentials-8",
                  ].map((id) => {
                    const p = phrases.find((p) => p.id === id)!;
                    return (
                      <button
                        key={id}
                        className="quick-phrase"
                        onClick={() => {
                          setText(p[from]);
                          remember(phraseCard(p));
                          setError("");
                        }}
                        disabled={inputBusy}
                      >
                        <MessageCircle size={16} />
                        <span>{p[from]}</span>
                        <Plus size={16} />
                      </button>
                    );
                  })}
                </div>
                <div className="ready-card">
                  <div className="ready-card-icon">
                    {offlineReady ? <CheckCircle2 /> : <Download />}
                  </div>
                  <div>
                    <h3>
                      {offlineReady
                        ? "Phrasebook packed."
                        : "Getting ready for offline…"}
                    </h3>
                    <p>
                      {offlineReady
                        ? "Your essential phrases are saved for the journey."
                        : "Keep this page open while the app saves its offline files."}
                    </p>
                    <button
                      className="text-button"
                      onClick={() => setModal("packs")}
                    >
                      Check your offline kit
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          )}
          {tab === "phrases" && (
            <section>
              <div className="search-bar">
                <Search size={21} />
                <input
                  aria-label="Search phrases"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search a word, a moment, a place…"
                />
                {query && (
                  <button
                    className="icon-button"
                    aria-label="Clear search"
                    onClick={() => setQuery("")}
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
              <div className="scene-tabs" aria-label="Filter by situation">
                <button
                  className={scene === "all" ? "active" : ""}
                  onClick={() => setScene("all")}
                >
                  All situations
                </button>
                {scenes.map((s) => {
                  const Icon = icons[s.id];
                  return (
                    <button
                      key={s.id}
                      className={scene === s.id ? "active" : ""}
                      onClick={() => setScene(s.id)}
                    >
                      <Icon size={16} />
                      {s.name}
                    </button>
                  );
                })}
              </div>
              <div className="section-label">
                <h2>
                  {scene === "all"
                    ? "Everyday adventures"
                    : scenes.find((s) => s.id === scene)?.name}
                </h2>
                <span>{filtered.length} phrases</span>
              </div>
              {scene === "help" && (
                <div className="notice">
                  Use these cards to communicate with local help. This app
                  cannot call emergency services.
                </div>
              )}
              <div className="phrase-grid">{filtered.map(renderPhrase)}</div>
              {filtered.length === 0 && (
                <div className="empty-state">
                  <Search />
                  <h2>No phrase found</h2>
                  <p>
                    Try “water”, “ship”, or “help”. You can search in all three
                    languages.
                  </p>
                  <button
                    className="secondary"
                    onClick={() => {
                      setQuery("");
                      setScene("all");
                    }}
                  >
                    Show all phrases
                  </button>
                </div>
              )}
            </section>
          )}
          {tab === "saved" && (
            <section>
              {data.cards.length === 0 && savedPhrases.length === 0 ? (
                <div className="empty-state">
                  <Bookmark />
                  <h2>A little collection for your journey</h2>
                  <p>
                    Tap the bookmark on a phrase or translation. It will be
                    waiting here, even offline.
                  </p>
                  <button className="primary" onClick={() => setTab("phrases")}>
                    Explore the phrasebook
                  </button>
                </div>
              ) : (
                <>
                  <div className="section-label">
                    <h2>Bookmarked phrases</h2>
                    <span>{savedPhrases.length} saved</span>
                  </div>
                  <p className="muted">
                    Phrases follow your selected languages: {name(from)} to{" "}
                    {name(to)}.
                  </p>
                  <div className="phrase-grid">
                    {savedPhrases.map(renderPhrase)}
                  </div>
                  <div className="section-label">
                    <h2>Saved translations</h2>
                    <span>{data.cards.length} cards</span>
                  </div>
                  <div className="phrase-grid">
                    {data.cards.map((c) => (
                      <article key={c.id} className="phrase-card">
                        <span className="eyebrow">
                          {name(c.from)} / {name(c.to)}
                        </span>
                        <p className="phrase-source" lang={c.from}>
                          {c.original}
                        </p>
                        <p className="phrase-target" lang={c.to}>
                          {c.translated}
                        </p>
                        {actions(c)}
                      </article>
                    ))}
                  </div>
                </>
              )}
              <div className="backup-strip">
                <div>
                  <h3>Take a backup, too.</h3>
                  <p>
                    Browser storage can be cleared. Keep a copy of your saved
                    words.
                  </p>
                </div>
                <button className="secondary" onClick={exportBackup}>
                  <FileDown size={18} />
                  Export backup
                </button>
              </div>
            </section>
          )}
          {tab === "trip" && (
            <section className="trip-layout">
              <div className="trip-card">
                <span className="eyebrow">YOUR POCKET DETAILS</span>
                <h2>The way back, in your pocket.</h2>
                <p>
                  Keep names and addresses as written locally. These details
                  stay on this device.
                </p>
                <div className="trip-fields">
                  {(
                    [
                      {
                        key: "name",
                        label: "Your name",
                        placeholder: "How should we address you?",
                      },
                      {
                        key: "destination",
                        label: "Destination / address",
                        placeholder: "A local address is especially useful",
                      },
                      {
                        key: "ship",
                        label: "Ship or hotel",
                        placeholder: "Where you’re staying",
                      },
                      {
                        key: "cabin",
                        label: "Cabin or room",
                        placeholder: "Your room number",
                      },
                      {
                        key: "returnTime",
                        label: "Return time",
                        placeholder: "e.g. 4:30 PM · ship time",
                      },
                      {
                        key: "contact",
                        label: "Emergency contact",
                        placeholder: "Name and phone number",
                      },
                    ] as {
                      key: keyof Trip;
                      label: string;
                      placeholder: string;
                    }[]
                  ).map((f) => (
                    <label key={f.key}>
                      {f.label}
                      <input
                        maxLength={500}
                        value={data.trip[f.key]}
                        placeholder={f.placeholder}
                        onChange={(e) =>
                          setData((d) => ({
                            ...d,
                            trip: { ...d.trip, [f.key]: e.target.value },
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
                <div className="trip-actions">
                  <button
                    className="primary"
                    disabled={!tripText(data.trip)}
                    onClick={() => setShowTrip(true)}
                  >
                    <Maximize2 size={17} />
                    Show my details
                  </button>
                  <button
                    className="secondary"
                    disabled={!tripText(data.trip)}
                    onClick={() => copy(tripText(data.trip))}
                  >
                    <Copy size={17} />
                    Copy
                  </button>
                </div>
                <span className="fineprint">
                  Always confirm whether the return time is ship time or local
                  time.
                </span>
              </div>
              <div>
                <div className="checklist-card">
                  <span className="eyebrow">BEFORE YOU GO</span>
                  <h2>Ready for airplane mode?</h2>
                  {[
                    {
                      done: offlineReady,
                      title: "Save the app for offline",
                      body: offlineReady
                        ? "App and phrasebook are stored on this device."
                        : "Open while online and wait for the offline kit to finish.",
                    },
                    {
                      done: packs.some(p => installed.includes(p.id)),
                      title: "Download your languages",
                      body: `${packs.filter(p => installed.includes(p.id)).length} of 4 language packs installed. Each direction is a separate pack.`,
                    },
                    {
                      done: data.bookmarks.length + data.cards.length > 0,
                      title: "Save your go-to phrases",
                      body: "Bookmark the things you’ll need most.",
                    },
                    {
                      done: false,
                      title: "Do a real offline check",
                      body: "Turn on airplane mode, close and reopen the app, then translate a new sentence.",
                    },
                    {
                      done: !!chooseInputPack(from, installed, inputModel) && !!chooseInputPack(to, installed, inputModel),
                      title: "Prepare voice input (optional)",
                      body: "Choose a speech pack for your conversation languages. Test a short recording and spoken translation in airplane mode.",
                    },
                  ].map((item, i) => (
                    <div className="checklist-item" key={i}>
                      {item.done ? (
                        <CheckCircle2 />
                      ) : (
                        <span className="check-circle">{i + 1}</span>
                      )}
                      <div>
                        <h3>{item.title}</h3>
                        <p>{item.body}</p>
                      </div>
                    </div>
                  ))}
                  <button
                    className="secondary full"
                    onClick={() => setModal("packs")}
                  >
                    Manage offline kit
                  </button>
                </div>
                <div className="backup-strip vertical">
                  <h3>Your data, your pocket.</h3>
                  <p>
                    Export your trip and saved words, or restore them on another
                    device. Language packs are downloaded separately.
                  </p>
                  <button className="secondary" onClick={exportBackup}>
                    <Download size={17} />
                    Export backup
                  </button>
                  <button
                    className="text-button"
                    onClick={() => importRef.current?.click()}
                  >
                    <Upload size={17} />
                    Restore backup
                  </button>
                </div>
              </div>
            </section>
          )}
          {tab === "translate" && (
            <section className="situations">
              <div className="section-label">
                <h2>Where are you headed?</h2>
                <button
                  className="text-button"
                  onClick={() => {
                    setScene("all");
                    setTab("phrases");
                  }}
                >
                  All phrases
                </button>
              </div>
              <div className="situation-grid">
                {scenes
                  .filter((s) =>
                    ["flight", "cruise", "food", "help"].includes(s.id),
                  )
                  .map((s) => {
                    const Icon = icons[s.id];
                    return (
                      <button
                        className={`situation ${s.id}`}
                        key={s.id}
                        onClick={() => {
                          setScene(s.id);
                          setQuery("");
                          setTab("phrases");
                        }}
                      >
                        <span className="situation-icon">
                          <Icon size={25} />
                        </span>
                        <strong>{s.name}</strong>
                        <span>{s.description}</span>
                      </button>
                    );
                  })}
              </div>
            </section>
          )}
          {tab === "translate" && data.history.length > 0 && (
            <section className="history-section">
              <div className="section-label">
                <h2>Recent conversations</h2>
                <button
                  className="text-button"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Clear recent conversations? Saved cards will stay.",
                      )
                    )
                      setData((d) => ({ ...d, history: [] }));
                  }}
                >
                  Clear history
                </button>
              </div>
              {data.history.slice(0, 8).map((c) => (
                <div className="history-row" key={c.id}>
                  <div>
                    <span>
                      {name(c.from)} / {name(c.to)}
                    </span>
                    <p lang={c.from}>{c.original}</p>
                    <p lang={c.to}>{c.translated}</p>
                  </div>
                  <button
                    className="icon-button"
                    aria-label={`Show translation: ${c.original}`}
                    onClick={() => setShowCard(c)}
                  >
                    <Maximize2 size={19} />
                  </button>
                </div>
              ))}
            </section>
          )}
          <footer>
            <span className="app-version">Version {APP_VERSION}</span>
            <span>
              <MessageCircle size={16} />
              Made for the moments between places.
            </span>
            <button onClick={() => setModal("about")}>
              Privacy & how it works
            </button>
            <a
              href="https://github.com/Jameslovecs/pocket-phrase"
              target="_blank"
              rel="noreferrer"
            >
              Open source
            </a>
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? "active" : ""}
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => {
              setTab(t.id);
              window.scrollTo({ top: 0 });
            }}
          >
            <t.icon size={21} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {modal === "packs" && (
        <ModalBox title="Your offline kit" onClose={() => setModal(null)}>
          <p className="modal-intro">
            Download before you disconnect. No account, subscription, or API key
            required.
          </p>
          <div className={`notice ${offlineReady ? "success" : ""}`}>
            <CheckCircle2 size={20} />
            <div>
              <b>
                {offlineReady
                  ? "App & phrasebook saved for offline"
                  : "Saving app files for offline…"}
              </b>
              <p>
                {phrases.length} phrases, trip details, and saved cards.{" "}
                {offlineReady
                  ? "Ready on this browser."
                  : "Keep this page open and connected."}
              </p>
            </div>
          </div>
          <button
            className="secondary full"
            onClick={() => setModal("install")}
          >
            <Smartphone size={18} />
            Add to your home screen
          </button>
          {cacheError && (
            <p className="notice error" role="alert">
              {cacheError}
            </p>
          )}
          <h3 className="modal-subheading">Speak your own words</h3>
          <p className="muted">Choose a speech pack below. Recommended mode automatically uses Fast speech for Mandarin and English, and Enhanced speech for Spanish. Tap Speak, then Translate & play when finished. Audio stays on this device and is discarded after use.</p>
          <div className="pack-list voice-pack-list">
            {voicePacks.map(p => <div className="pack" key={p.id}>
              <div>
                <h4>{p.name}</h4>
                <span>{installed.includes(p.id) ? "Downloaded · available offline" : `~${Math.round(packFiles(p).reduce((n, f) => n + f.size, 0) / 1e6)} MB · free`}</span>
                <p className="fineprint">{p.description}</p>
              </div>
              {installed.includes(p.id) ? (
                <button className="icon-button" aria-label={`Remove ${p.name}`} disabled={!!progress || inputBusy} onClick={() => remove(p.id)}><Trash2 size={18} /></button>
              ) : (
                <button className="secondary compact" aria-label={`Download ${p.name}`} disabled={checkingPacks || !!progress || !online || inputBusy} onClick={() => download(p.id)}><Download size={17} />{progress?.id === p.id ? "Downloading" : "Download"}</button>
              )}
            </div>)}
          </div>
          <h3 className="modal-subheading">Translate your own words</h3>
          <p className="muted">
            Each pack is about 120 MB. Download both directions for a
            conversation. Chinese ↔ Spanish uses two packs via English.
            Processing can take a few seconds and needs free device memory.
          </p>
          <div className="pack-list">
            {packs.map((p) => (
              <div className="pack" key={p.id}>
                <div>
                  <h4>{p.name}</h4>
                  <span>
                    {installed.includes(p.id)
                      ? "Downloaded · available offline"
                      : "~120 MB · free · on-device"}
                  </span>
                </div>
                {installed.includes(p.id) ? (
                  <button
                    className="icon-button"
                    aria-label={`Remove ${p.name}`}
                    disabled={!!progress || inputBusy}
                    onClick={() => remove(p.id)}
                  >
                    <Trash2 size={18} />
                  </button>
                ) : (
                  <button
                    className="secondary compact"
                    disabled={checkingPacks || !!progress || !online || inputBusy}
                    onClick={() => download(p.id)}
                    aria-label={`Download ${p.name}`}
                  >
                    <Download size={17} />
                    {progress?.id === p.id ? "Downloading" : "Download"}
                  </button>
                )}
              </div>
            ))}
          </div>
          {progress && (
            <div className="download-progress" role="status">
              <div>
                <b>
                  {Math.min(
                    100,
                    Math.round((progress.loaded / progress.total) * 100),
                  )}
                  %
                </b>
                <span>
                  {Math.round(progress.loaded / 1e6)} /{" "}
                  {Math.round(progress.total / 1e6)} MB
                </span>
                <button
                  className="text-button"
                  onClick={() => abort.current?.abort()}
                >
                  Pause
                </button>
              </div>
              <progress max={progress.total} value={progress.loaded} />
              <p>Keep this tab open. Completed files are kept if you pause.</p>
            </div>
          )}
          {downloadError && (
            <div className="notice error" role="alert">
              {downloadError}
            </div>
          )}
          {!online && (
            <p className="notice">
              You’re offline. Connect to download new language packs.
            </p>
          )}
          <div className="offline-note">
            <ShieldCheck size={20} />
            <p>
              After download, your text stays on this device. Downloads come
              from Hugging Face. Test a new sentence in airplane mode before
              your trip.
            </p>
          </div>
          <div className="storage-row">
            <span>
              {storageEstimate || "Stored in this browser"}
              {persistent ? " · storage protection enabled" : ""}
            </span>
            <button
              className="text-button"
              onClick={async () => {
                try {
                  const granted = await navigator.storage?.persist?.();
                  setPersistent(!!granted);
                  notify(
                    granted
                      ? "Storage protection enabled. Keep a backup as well."
                      : "Your browser manages storage automatically. Keep a backup of important cards.",
                  );
                } catch {
                  notify(
                    "Storage protection is not available in this browser.",
                  );
                }
              }}
            >
              Protect storage
            </button>
          </div>
          <div className="recovery-controls">
            <button className="text-button" disabled={!online || checkingUpdate || inputBusy} onClick={checkForUpdates}>{checkingUpdate ? "Checking for updates…" : "Check for app updates"}</button>
            <button
              className="text-button"
              disabled={!online || repairing}
              onClick={repairOffline}
            >
              {repairing ? "Repairing offline files…" : "Repair offline files"}
            </button>
            <button
              className="text-button"
              disabled={!!progress || inputBusy}
              onClick={removeAllPacks}
            >
              Remove all language downloads
            </button>
          </div>
          <p className="fineprint">
            Clearing site data removes packs and saved words. On memory-limited
            phones, use the phrasebook if the translation engine cannot load.
            Read-aloud needs a local system voice. Voice input needs the separate voice pack and microphone permission.
          </p>
        </ModalBox>
      )}
      {modal === "install" && (
        <ModalBox
          title="A place on your home screen"
          onClose={() => setModal(null)}
        >
          <div className="install-art">
            <Smartphone size={56} />
            <MessageCircle size={28} />
          </div>
          <p>
            Keep Pocket Phrase one tap away. Open it online first, wait for the
            offline kit, then add it to your home screen.
          </p>
          {installPrompt && (
            <button
              className="primary full"
              onClick={async () => {
                await installPrompt.prompt();
                await installPrompt.userChoice;
                setInstallPrompt(null);
              }}
            >
              Install Pocket Phrase
            </button>
          )}
          <div className="instruction">
            <h3>iPhone & iPad</h3>
            <p>
              Open in Safari. Tap <b>Share</b>, then <b>Add to Home Screen</b>.
              Open the installed app while online and check its offline kit
              before leaving.
            </p>
          </div>
          <div className="instruction">
            <h3>Android & desktop</h3>
            <p>
              Use your browser menu and choose <b>Install app</b> or{" "}
              <b>Add to Home screen</b>. If it is not offered, you can keep
              using the website.
            </p>
          </div>
          <div className="notice">
            <Plane size={20} />
            <p>
              Before your trip: airplane mode on, Wi-Fi off, reopen the app, and
              try a new sentence. A successful check on your own device is the
              best travel preparation.
            </p>
          </div>
        </ModalBox>
      )}
      {modal === "about" && (
        <ModalBox
          title="A little confidence, anywhere"
          onClose={() => setModal(null)}
        >
          <p>
            Pocket Phrase is a free, open-source travel companion for English,
            Simplified Chinese, and Spanish. The interface is in English.
          </p>
          <div className="instruction">
            <h3>What works offline?</h3>
            <p>
              The {phrases.length} built-in phrases, saved cards, and trip
              details work after this app finishes saving its files. Free-text
              translation needs the relevant downloaded language packs. Chinese
              ↔ Spanish goes through English. Voice input needs a downloaded speech pack (80–252 MB), and also runs offline.
            </p>
          </div>
          <div className="instruction">
            <h3>Your words stay with you</h3>
            <p>
              Translation runs in your browser using OPUS-MT models and
              Transformers.js. There is no cloud translation fallback. Your
              text, trip details, and saved words are not sent to a translation
              server. This app adds no analytics or advertising.
            </p>
            <p>
              The hosting provider receives ordinary website requests.
              Language-pack downloads connect to Hugging Face. Your browser or
              system may have its own telemetry.
            </p>
          </div>
          <div className="instruction">
            <h3>Made for everyday conversations</h3>
            <p>
              Machine translations can be wrong. Use short sentences, confirm
              names and times, and get qualified help for medical, legal, or
              safety-critical communication. This app cannot place emergency
              calls.
            </p>
          </div>
          <div className="instruction">
            <h3>Local data & audio</h3>
            <p>
              Browser data can be removed by your device. Export a backup of
              important cards. Listen uses only local system voices; if a
              language voice is missing, use Show card or download a voice in
              device settings. Speak uses a downloaded SenseVoice or Whisper model on this device. Microphone permission is requested only when you tap Speak. Recordings are kept in memory, never uploaded or saved, and discarded after transcription or cancellation. Both texts stay visible so you can correct any recognition error and translate again.
            </p>
          </div>
          <div className="instruction">
            <h3>Translation & voice model credits</h3>
            <p>
              OPUS-MT by the Helsinki-NLP team, converted to ONNX by Xenova.
              Chinese → English uses the upstream CC BY 4.0 model; the other
              three directions use Apache 2.0 models. No model weights were
              modified. Speech recognition uses SenseVoice Small by Alibaba Group / Tongyi Lab, converted by the sherpa-onnx project (FunASR model license); OpenAI Whisper Small converted by ONNX Community; and Whisper Base converted by Xenova. The compact and enhanced Whisper distributions declare Apache 2.0. Models are downloaded unchanged from pinned Hugging Face revisions.
            </p>
            <p>
              <a
                href="https://huggingface.co/Helsinki-NLP/opus-mt-zh-en"
                target="_blank"
                rel="noreferrer"
              >
                Chinese → English model & attribution
              </a>{" "}
              ·{" "}
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                target="_blank"
                rel="noreferrer"
              >
                CC BY 4.0 license
              </a>
            </p>
          </div>
          <div className="about-links">
            <a
              href="https://github.com/Jameslovecs/pocket-phrase"
              target="_blank"
              rel="noreferrer"
            >
              Source code & iPhone project
            </a>
            <a
              href="https://github.com/Jameslovecs/pocket-phrase/issues"
              target="_blank"
              rel="noreferrer"
            >
              Report a problem
            </a>
          </div>
          <div className="storage-controls">
            <button className="secondary" onClick={exportBackup}>
              <Download size={17} />
              Export data
            </button>
            <button
              className="secondary"
              onClick={() => importRef.current?.click()}
            >
              <Upload size={17} />
              Restore backup
            </button>
          </div>
          <p className="fineprint">
            Version 1.2 · MIT-licensed app. Translation models retain their
            original licenses.
          </p>
        </ModalBox>
      )}
      {showCard && (
        <ModalBox
          title={`Show & say · ${name(showCard.to)}`}
          onClose={() => {
            setShowCard(null);
            player.current?.stop();
          }}
          wide
        >
          <div className="show-card">
            <span className="eyebrow">{nativeName(showCard.to)}</span>
            <p lang={showCard.to}>{showCard.translated}</p>
            <div lang={showCard.from}>{showCard.original}</div>
          </div>
          <div className="show-actions">
            <button className="primary" onClick={() => speak(showCard)}>
              <Volume2 size={21} />
              {speechId === showCard.id ? "Stop speaking" : "Read aloud"}
            </button>
            <label className="slow-toggle">
              <input
                type="checkbox"
                checked={slow}
                onChange={(e) => setSlow(e.target.checked)}
              />
              Slower
            </label>
            <button
              className="secondary"
              onClick={() => {
                setData((d) => ({
                  ...d,
                  from: showCard.to,
                  to: showCard.from,
                }));
                setText("");
                setResult(null);
                setError("");
                setShowCard(null);
                setTab("translate");
              }}
            >
              Let them reply
            </button>
          </div>
          <p className="fineprint">
            Hand over your screen, or hold it up. They can type their reply
            after you switch.
          </p>
        </ModalBox>
      )}
      {showTrip && (
        <ModalBox
          title="My travel details"
          onClose={() => setShowTrip(false)}
          wide
        >
          <div className="trip-display">
            {tripText(data.trip)
              .split("\n")
              .map((line, i) => (
                <p key={i}>{line}</p>
              ))}
          </div>
          <button
            className="secondary"
            onClick={() => copy(tripText(data.trip))}
          >
            <Copy size={18} />
            Copy details
          </button>
        </ModalBox>
      )}
      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          if (e.target.files?.[0]) importBackup(e.target.files[0]);
        }}
      />
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          {toast}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
export default App;
