import { AUTOSAVE_MS, EXPORT_INTERVAL_MS, MILLISECONDS_PER_SECOND, STEP_SECONDS } from "./core/data";
import type { NumberStyle } from "./core/format";
import { newGame } from "./core/state";
import { activeClock } from "./ui/clock";
import { detectPlatform } from "./ui/platform";
import { createProgress, SAVE_KEY, webLockClaim } from "./ui/progress";
import { text } from "./ui/text";
import { mountGame, type Appearance } from "./ui/view";
import "./ui/theme.css";
import "./ui/game.css";

const APPEARANCE_KEY = "levain.appearance";
const NUMBER_STYLE_KEY = "levain.numberStyle";
const GUIDE_HIDDEN_KEY = "levain.guideHidden";
const EXPORT_KEY = "levain.lastExport";
const PERSIST_KEY = "levain.persistRequested";

function readAppearance(): Appearance {
  try {
    const stored = localStorage.getItem(APPEARANCE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // The current visit can still use the system appearance.
  }
  return "system";
}

function readNumberStyle(): NumberStyle {
  try {
    const stored = localStorage.getItem(NUMBER_STYLE_KEY);
    if (stored === "suffix" || stored === "scientific") return stored;
  } catch {
    // The current visit can still use the default number style.
  }
  return "suffix";
}

export function readGuideHidden(): boolean {
  try {
    return localStorage.getItem(GUIDE_HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

function readLastExport(): number {
  try {
    return Number(localStorage.getItem(EXPORT_KEY)) || 0;
  } catch {
    return 0;
  }
}

async function requestPersistence(storage: StorageManager | undefined) {
  if (!storage?.persist) return;
  try {
    if (localStorage.getItem(PERSIST_KEY)) return;
    localStorage.setItem(PERSIST_KEY, "1");
    if (!await storage.persisted()) await storage.persist();
  } catch {
    // The save coordinator reports blocked storage and offers export.
  }
}

const app = typeof document !== "undefined" ? document.getElementById("app") : null;
if (app) {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const feedNow = () => Math.floor(performance.timeOrigin + performance.now());
  const wallNow = () => Math.max(0, Date.now());
  const locks = window.navigator.locks;
  const channel = locks && typeof BroadcastChannel === "function" ? new BroadcastChannel("levain.progress") : null;
  let lastExport = readLastExport();
  const game = mountGame(app, {
    state: newGame(seed),
    now: feedNow,
    clockNow: wallNow,
    appearance: readAppearance(),
    saveAppearance: choice => localStorage.setItem(APPEARANCE_KEY, choice),
    numberStyle: readNumberStyle(),
    saveNumberStyle: choice => localStorage.setItem(NUMBER_STYLE_KEY, choice),
    guideHidden: readGuideHidden(),
    saveGuideHidden: hidden => localStorage.setItem(GUIDE_HIDDEN_KEY, hidden ? "1" : "0"),
    nextSeed: () => crypto.getRandomValues(new Uint32Array(1))[0]!,
    resetProgress: fresh => progress.resetProgress(fresh),
    rebaseClock: () => progress.rebaseClock(),
    sceneMode: () => ({ hidden: document.hidden, reduced: motion.matches }),
    manageProgress: true,
    takeOver: () => progress.takeover(),
    importProgress: incoming => progress.importProgress(incoming),
    commitBake: incoming => progress.commitBake(incoming),
    noteExport: () => {
      lastExport = wallNow();
      try { localStorage.setItem(EXPORT_KEY, String(lastExport)); }
      catch { game.warn(text.storageBlocked); }
    },
    exportStatus: () => {
      if (lastExport === 0) return text.exportReminder;
      const date = text.lastExport(new Date(lastExport).toLocaleDateString());
      return wallNow() - lastExport >= EXPORT_INTERVAL_MS ? `${date}. ${text.exportReminder}` : date;
    },
  });
  function observeVisible() {
    if (!document.hidden && game.observe(wallNow())) progress.save();
  }
  function observeReturn() {
    if (!document.hidden && game.observe(wallNow(), false)) progress.save();
  }

  const platform = detectPlatform();
  const progress = createProgress({
    storage: () => localStorage,
    now: wallNow,
    claim: locks ? webLockClaim(locks) : undefined,
    nativeStore: platform.nativeStore,
    requestHandoff: () => channel?.postMessage("handoff"),
    snapshot: game.snapshot,
    accept: game.accept,
    access: mode => {
      game.setAccess(mode);
      if (mode === "writer") void requestPersistence(window.navigator.storage);
      if (mode === "writer" || mode === "manual") observeReturn();
    },
    warning: game.warn,
  });
  if (channel) channel.addEventListener("message", event => {
    if (event.data === "handoff") {
      if (!document.hidden) game.observe(wallNow());
      progress.receiveHandoff();
    }
  });
  const clock = activeClock(() => performance.now(), () => document.hidden, observeVisible, observeVisible);
  window.addEventListener("storage", event => {
    if (event.key === SAVE_KEY) progress.diskChanged();
  });
  window.addEventListener("pagehide", () => {
    if (!document.hidden) game.observe(wallNow());
    progress.close();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) void progress.start();
  });
  platform.lifecycle.onSuspend(() => {
    game.observe(wallNow());
    progress.save();
    clock.reset();
  });
  platform.lifecycle.onResume(() => {
    observeReturn();
    clock.reset();
  });
  void progress.start();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", game.redrawScene);
  setInterval(clock.tick, STEP_SECONDS * MILLISECONDS_PER_SECOND);
  setInterval(() => {
    if (!document.hidden) game.observe(wallNow());
    progress.save();
  }, AUTOSAVE_MS);
  if (game.hasCanvas) {
    const draw = (time: number) => {
      game.sceneFrame(time);
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }
}
