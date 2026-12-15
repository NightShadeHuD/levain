import { expect, test, vi } from "vitest";
import { feed } from "../src/core/actions";
import { deserialise, serialise } from "../src/core/save";
import { newGame } from "../src/core/state";
import { detectPlatform, type NativeSaveStore } from "../src/ui/platform";
import { createProgress, SAVE_KEY, type Access } from "../src/ui/progress";

interface ListenerMap {
  [event: string]: Set<(event?: { persisted?: boolean }) => void>;
}

function fakeDom() {
  const docListeners: ListenerMap = {};
  const winListeners: ListenerMap = {};
  const doc = {
    hidden: false,
    addEventListener(type: string, fn: (event?: { persisted?: boolean }) => void) {
      (docListeners[type] ??= new Set()).add(fn);
    },
    removeEventListener(type: string, fn: (event?: { persisted?: boolean }) => void) {
      docListeners[type]?.delete(fn);
    },
  };
  const win = {
    document: doc,
    addEventListener(type: string, fn: (event?: { persisted?: boolean }) => void) {
      (winListeners[type] ??= new Set()).add(fn);
    },
    removeEventListener(type: string, fn: (event?: { persisted?: boolean }) => void) {
      winListeners[type]?.delete(fn);
    },
  };
  const emitDoc = (type: string) => {
    for (const fn of docListeners[type] ?? []) fn();
  };
  const emitWin = (type: string, event?: { persisted?: boolean }) => {
    for (const fn of winListeners[type] ?? []) fn(event);
  };
  return { doc, win, emitDoc, emitWin, docListeners, winListeners };
}

test("platform: detects web fallback and cleans up visibility and page listeners", () => {
  const headless = detectPlatform(undefined);
  expect(headless.kind).toBe("web");
  expect(headless.nativeStore).toBeNull();
  const stopHeadlessSuspend = headless.lifecycle.onSuspend(() => undefined);
  const stopHeadlessResume = headless.lifecycle.onResume(() => undefined);
  stopHeadlessSuspend();
  stopHeadlessResume();

  const dom = fakeDom();
  const web = detectPlatform(dom.win);
  expect(web.kind).toBe("web");
  expect(web.nativeStore).toBeNull();

  let suspends = 0;
  let resumes = 0;
  const unsubSuspend = web.lifecycle.onSuspend(() => { suspends += 1; });
  const unsubResume = web.lifecycle.onResume(() => { resumes += 1; });

  // Non-persisted initial pageshow must not fire resume.
  dom.emitWin("pageshow", { persisted: false });
  expect(resumes).toBe(0);

  dom.doc.hidden = true;
  dom.emitDoc("visibilitychange");
  expect(suspends).toBe(1);
  expect(resumes).toBe(0);

  // Duplicate suspend while already suspended must not re-fire.
  dom.emitWin("pagehide");
  expect(suspends).toBe(1);

  dom.doc.hidden = false;
  dom.emitDoc("visibilitychange");
  expect(suspends).toBe(1);
  expect(resumes).toBe(1);

  dom.emitWin("pagehide");
  expect(suspends).toBe(2);
  dom.emitWin("pageshow", { persisted: true });
  expect(resumes).toBe(2);

  unsubSuspend();
  unsubResume();
  dom.doc.hidden = true;
  dom.emitDoc("visibilitychange");
  dom.emitWin("pagehide");
  dom.doc.hidden = false;
  dom.emitDoc("visibilitychange");
  dom.emitWin("pageshow", { persisted: true });
  expect(suspends).toBe(2);
  expect(resumes).toBe(2);
});

test("platform: detects tauri and delegates load_save and write_save safely", async () => {
  const dom = fakeDom();
  let failLoad = false;
  let failSave = false;
  const calls: Array<{ cmd: string; args?: Record<string, unknown> }> = [];
  const invoke = vi.fn(async (cmd: string, args?: Record<string, unknown>) => {
    calls.push({ cmd, args });
    if (cmd === "load_save") {
      if (failLoad) throw new Error("read failed");
      return "tauri-save-payload";
    }
    if (cmd === "write_save") {
      if (failSave) throw new Error("write failed");
      return undefined;
    }
    return null;
  });

  const bridge = detectPlatform({
    ...dom.win,
    __TAURI_INTERNALS__: { invoke },
  });
  expect(bridge.kind).toBe("tauri");
  expect(bridge.nativeStore).not.toBeNull();

  expect(await bridge.nativeStore!.save("payload-1")).toBe(true);
  expect(calls[0]).toEqual({ cmd: "write_save", args: { payload: "payload-1" } });
  expect(await bridge.nativeStore!.load()).toBe("tauri-save-payload");
  expect(calls[1]).toEqual({ cmd: "load_save", args: undefined });

  failLoad = true;
  failSave = true;
  expect(await bridge.nativeStore!.load()).toBeNull();
  expect(await bridge.nativeStore!.save("payload-2")).toBe(false);
});

test("platform: detects capacitor, performs transactional backup saves, and recovers on interrupted write or truncated JSON", async () => {
  const files = new Map<string, string>();
  let failPrimaryWrite = false;
  let corruptPrimaryRead = false;

  const Filesystem = {
    async readFile({ path, directory, encoding }: { path: string; directory: string; encoding: string }) {
      expect(directory).toBe("DATA");
      expect(encoding).toBe("utf8");
      if (path === "levain-save.json" && corruptPrimaryRead) {
        throw new Error("EIO: primary file unreadable");
      }
      const data = files.get(path);
      if (data === undefined) throw new Error(`ENOENT: ${path}`);
      return { data };
    },
    async writeFile({ path, data, directory, encoding }: { path: string; data: string; directory: string; encoding: string }) {
      expect(directory).toBe("DATA");
      expect(encoding).toBe("utf8");
      if (path === "levain-save.json" && failPrimaryWrite) {
        throw new Error("ENOSPC: interrupted primary write");
      }
      files.set(path, data);
    },
  };

  const noFs = detectPlatform({ Capacitor: { Plugins: {} } });
  expect(noFs.kind).toBe("capacitor");
  expect(noFs.nativeStore).toBeNull();

  const bridge = detectPlatform({ Capacitor: { Plugins: { Filesystem } } });
  expect(bridge.kind).toBe("capacitor");
  expect(bridge.nativeStore).not.toBeNull();
  expect(await bridge.nativeStore!.load()).toBeNull();

  const first = serialise(newGame(11));
  expect(await bridge.nativeStore!.save(first)).toBe(true);
  expect(files.get("levain-save.json")).toBe(first);
  expect(files.has("levain-save.bak.json")).toBe(false);

  const secondState = newGame(11);
  secondState.saveCounter = 2;
  feed(secondState, 25);
  const second = serialise(secondState);
  expect(await bridge.nativeStore!.save(second)).toBe(true);
  expect(files.get("levain-save.bak.json")).toBe(first);
  expect(files.get("levain-save.json")).toBe(second);

  const thirdState = newGame(11);
  thirdState.saveCounter = 3;
  failPrimaryWrite = true;
  expect(await bridge.nativeStore!.save(serialise(thirdState))).toBe(false);
  expect(files.get("levain-save.bak.json")).toBe(second);
  expect(files.get("levain-save.json")).toBe(second);

  // Truncated/invalid JSON in primary falls back to levain-save.bak.json automatically.
  files.set("levain-save.json", '{"version":22,"rng":');
  expect(await bridge.nativeStore!.load()).toBe(second);

  files.delete("levain-save.json");
  expect(await bridge.nativeStore!.load()).toBe(second);

  files.set("levain-save.json", "truncated");
  corruptPrimaryRead = true;
  expect(await bridge.nativeStore!.load()).toBe(second);
});

test("platform: capacitor appStateChange deduplicates suspend/resume with visibilitychange and unsubscribes cleanly", async () => {
  const dom = fakeDom();
  type AppListener = (state: { isActive: boolean }) => void;
  const listeners = new Set<AppListener>();
  const removeSpy = vi.fn();

  const App = {
    addListener: vi.fn((eventName: string, cb: AppListener) => {
      expect(eventName).toBe("appStateChange");
      listeners.add(cb);
      return Promise.resolve({
        remove: () => {
          removeSpy();
          listeners.delete(cb);
        },
      });
    }),
  };

  const bridge = detectPlatform({
    ...dom.win,
    Capacitor: { Plugins: { App } },
  });
  expect(bridge.kind).toBe("capacitor");

  let suspends = 0;
  let resumes = 0;
  const unsubSuspend = bridge.lifecycle.onSuspend(() => { suspends += 1; });
  const unsubResume = bridge.lifecycle.onResume(() => { resumes += 1; });
  expect(App.addListener).toHaveBeenCalledTimes(1);

  await Promise.resolve();

  // Emitting both appStateChange and visibilitychange for one background transition fires once.
  for (const cb of listeners) cb({ isActive: false });
  dom.doc.hidden = true;
  dom.emitDoc("visibilitychange");
  expect(suspends).toBe(1);
  expect(resumes).toBe(0);

  // Emitting both appStateChange and visibilitychange for one foreground transition fires once.
  for (const cb of listeners) cb({ isActive: true });
  dom.doc.hidden = false;
  dom.emitDoc("visibilitychange");
  expect(suspends).toBe(1);
  expect(resumes).toBe(1);

  unsubSuspend();
  unsubResume();
  expect(removeSpy).toHaveBeenCalledTimes(1);
  expect(listeners.size).toBe(0);

  for (const cb of listeners) cb({ isActive: false });
  expect(suspends).toBe(1);
  expect(resumes).toBe(1);
});

test("progress: nativeStore hydrates evicted localStorage, ignores corrupt data, and prefers higher saveCounter", async () => {
  const disk = new Map<string, string>();
  let nativeData: string | null = null;
  const nativeSaves: string[] = [];

  const nativeStore: NativeSaveStore = {
    async load() {
      return nativeData;
    },
    async save(text: string) {
      nativeSaves.push(text);
      nativeData = text;
      return true;
    },
  };

  function openProgress(initialSeed: number) {
    let state = newGame(initialSeed);
    let access: Access = "starting";
    const warnings: string[] = [];
    const progress = createProgress({
      now: () => 200_000,
      storage: () => ({
        getItem: key => disk.get(key) ?? null,
        setItem: (key, value) => { disk.set(key, value); },
      }),
      claim: async () => () => undefined,
      nativeStore,
      requestHandoff: () => undefined,
      snapshot: () => state,
      accept: next => { state = next; },
      access: mode => { access = mode; },
      warning: message => { warnings.push(message); },
    });
    return { progress, state: () => state, access: () => access, warnings };
  }

  // 1. Hydrates v22 save from nativeStore when localStorage was evicted (empty).
  const v22Native = newGame(41);
  v22Native.saveCounter = 7;
  feed(v22Native, 40);
  nativeData = serialise(v22Native);

  const hydrated = openProgress(1);
  expect(await hydrated.progress.start()).toBe(true);
  expect(hydrated.access()).toBe("writer");
  expect(hydrated.state().rng.state).toBe(41);
  expect(hydrated.state().saveCounter).toBe(7);
  expect(hydrated.state().resources.flour).toBe(v22Native.resources.flour);

  // Every successful save mirrors the serialised save to nativeStore.
  expect(hydrated.progress.save()).toBe(true);
  expect(nativeSaves).toHaveLength(1);
  expect(deserialise(nativeSaves[0]!)).toEqual({ ok: true, state: hydrated.state() });
  expect(hydrated.state().saveCounter).toBe(8);

  // 2. Corrupt native data is never adopted when localStorage is empty or valid.
  disk.clear();
  nativeData = "{not-valid-v22-json";
  const corruptEmpty = openProgress(99);
  expect(await corruptEmpty.progress.start()).toBe(true);
  expect(corruptEmpty.state().rng.state).toBe(99);
  expect(corruptEmpty.state().saveCounter).toBe(0);

  const localV22 = newGame(55);
  localV22.saveCounter = 5;
  disk.set(SAVE_KEY, serialise(localV22));
  const corruptWithLocal = openProgress(2);
  expect(await corruptWithLocal.progress.start()).toBe(true);
  expect(corruptWithLocal.state().rng.state).toBe(55);
  expect(corruptWithLocal.state().saveCounter).toBe(5);

  // 3. Higher saveCounter wins between localStorage and nativeStore.
  const newerNative = newGame(66);
  newerNative.saveCounter = 10;
  nativeData = serialise(newerNative);
  const preferNative = openProgress(3);
  expect(await preferNative.progress.start()).toBe(true);
  expect(preferNative.state().rng.state).toBe(66);
  expect(preferNative.state().saveCounter).toBe(10);

  const newerLocal = newGame(77);
  newerLocal.saveCounter = 15;
  disk.set(SAVE_KEY, serialise(newerLocal));
  const preferLocal = openProgress(4);
  expect(await preferLocal.progress.start()).toBe(true);
  expect(preferLocal.state().rng.state).toBe(77);
  expect(preferLocal.state().saveCounter).toBe(15);
});

test("progress: acquire heals corrupt localStorage from nativeStore and subsequent save succeeds", async () => {
  const disk = new Map<string, string>([[SAVE_KEY, "{corrupt-local-save"]]);
  const nativeState = newGame(88);
  nativeState.saveCounter = 4;
  feed(nativeState, 30);
  const nativePayload = serialise(nativeState);
  let state = newGame(1);
  const warnings: string[] = [];

  const progress = createProgress({
    now: () => 250_000,
    storage: () => ({
      getItem: key => disk.get(key) ?? null,
      setItem: (key, value) => { disk.set(key, value); },
    }),
    claim: async () => () => undefined,
    nativeStore: {
      load: async () => nativePayload,
      save: async () => true,
    },
    requestHandoff: () => undefined,
    snapshot: () => state,
    accept: next => { state = next; },
    access: () => undefined,
    warning: message => { warnings.push(message); },
  });

  expect(await progress.start()).toBe(true);
  expect(state.rng.state).toBe(88);
  expect(state.saveCounter).toBe(4);
  expect(disk.get(SAVE_KEY)).toBe(nativePayload);
  expect(warnings.at(-1)).toBe("");

  expect(progress.save()).toBe(true);
  expect(state.saveCounter).toBe(5);
  expect(deserialise(disk.get(SAVE_KEY)!)).toEqual({ ok: true, state });
});

test("progress: overlapping saves serialize nativeStore writes so newer payload wins", async () => {
  const disk = new Map<string, string>();
  let state = newGame(23);
  let persistedNative = "";
  const inFlightResolvers: Array<() => void> = [];
  const writtenCounters: number[] = [];

  const slowNativeStore: NativeSaveStore = {
    load: async () => null,
    save: text => new Promise<boolean>(resolve => {
      inFlightResolvers.push(() => {
        const parsed = deserialise(text);
        if (parsed.ok) writtenCounters.push(parsed.state.saveCounter);
        persistedNative = text;
        resolve(true);
      });
    }),
  };

  const progress = createProgress({
    now: () => 300_000,
    storage: () => ({
      getItem: key => disk.get(key) ?? null,
      setItem: (key, value) => { disk.set(key, value); },
    }),
    claim: async () => () => undefined,
    nativeStore: slowNativeStore,
    requestHandoff: () => undefined,
    snapshot: () => state,
    accept: next => { state = next; },
    access: () => undefined,
    warning: () => undefined,
  });

  expect(await progress.start()).toBe(true);
  expect(progress.save()).toBe(true);
  expect(inFlightResolvers).toHaveLength(1);

  feed(state, 50);
  expect(progress.save()).toBe(true);
  // Second save waits in queue while first slow native write is in flight.
  expect(inFlightResolvers).toHaveLength(1);

  inFlightResolvers[0]!();
  await Promise.resolve();
  await Promise.resolve();
  expect(inFlightResolvers).toHaveLength(2);

  inFlightResolvers[1]!();
  await Promise.resolve();
  await Promise.resolve();

  expect(writtenCounters).toEqual([1, 2]);
  expect(deserialise(persistedNative)).toEqual({ ok: true, state });
});
