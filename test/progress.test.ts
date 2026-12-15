import { expect, test } from "vitest";
import { feed } from "../src/core/actions";
import { bake } from "../src/core/bake";
import { deserialise, serialise } from "../src/core/save";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";
import { createProgress, SAVE_KEY, type Access, type ClaimWriter } from "../src/ui/progress";

function sharedBrowser() {
  const disk = new Map<string, string>();
  let owner = false;
  let blocked = false;
  const tabs: ReturnType<typeof createProgress>[] = [];

  const claim: ClaimWriter = async () => {
    if (owner) return null;
    owner = true;
    return () => { owner = false; };
  };

  function open(seed: number) {
    let state = newGame(seed);
    let access: Access = "starting";
    const warnings: string[] = [];
    const progress = createProgress({
      now: () => 100_000,
      storage: () => ({
        getItem: key => disk.get(key) ?? null,
        setItem: (key, value) => {
          if (blocked) throw new Error("quota");
          disk.set(key, value);
        },
      }),
      claim,
      requestHandoff: () => { for (const tab of tabs) tab.receiveHandoff(); },
      snapshot: () => state,
      accept: next => { state = next; },
      access: mode => { access = mode; },
      warning: message => { if (message) warnings.push(message); },
    });
    tabs.push(progress);
    return { progress, warnings, state: () => state, access: () => access };
  }

  return { open, disk, block: () => { blocked = true; } };
}

test("save: a second tab is read-only and never overwrites a newer save", async () => {
  const shared = sharedBrowser();
  const first = shared.open(1);
  const second = shared.open(2);
  expect(await first.progress.start()).toBe(true);
  expect(first.progress.save()).toBe(true);
  expect(await second.progress.start()).toBe(false);
  expect(second.access()).toBe("reader");
  expect(second.progress.canPlay()).toBe(false);
  expect(second.state().rng.state).toBe(1);
  expect(second.progress.save()).toBe(false);

  const newer = newGame(7);
  newer.saveCounter = 12;
  shared.disk.set(SAVE_KEY, serialise(newer));
  expect(first.progress.save()).toBe(false);
  expect(first.access()).toBe("reader");
  expect(first.state()).toEqual(newer);
  expect(shared.disk.get(SAVE_KEY)).toBe(serialise(newer));
  second.progress.diskChanged();
  expect(second.state()).toEqual(newer);
});

test("save: full or blocked storage warns and the game runs on", async () => {
  const shared = sharedBrowser();
  const tab = shared.open(1);
  await tab.progress.start();
  expect(tab.progress.save()).toBe(true);
  const older = shared.disk.get(SAVE_KEY);
  shared.block();
  expect(feed(tab.state(), 100)).toBe(true);
  expect(tab.progress.save()).toBe(false);
  expect(tab.warnings[0]).toMatch(/could not save progress/);
  expect(tab.state().saveCounter).toBe(1);
  expect(shared.disk.get(SAVE_KEY)).toBe(older);
  expect(tab.progress.canPlay()).toBe(true);
  step(tab.state(), 1);
  expect(tab.state().ticks).toBe(10);
  expect(tab.state().resources.flour).toBe(5);
});

test("save: takeover flushes the previous writer and imports with a higher counter", async () => {
  const shared = sharedBrowser();
  const original = shared.open(1);
  const entrant = shared.open(2);
  expect(await original.progress.start()).toBe(true);
  expect(await entrant.progress.start()).toBe(false);
  expect(feed(original.state(), 50)).toBe(true);
  expect(await entrant.progress.takeover()).toBe(true);
  expect(original.access()).toBe("reader");
  expect(original.progress.save()).toBe(false);
  expect(entrant.state().resources.flour).toBe(5);
  expect(entrant.state().saveCounter).toBe(1);

  const imported = newGame(9);
  imported.saveCounter = 3;
  imported.lastSeenMs = 300_000;
  expect(await original.progress.importProgress(imported)).toBe(true);
  expect(entrant.access()).toBe("reader");
  expect(original.access()).toBe("writer");
  expect(original.state().lastSeenMs).toBe(300_000);
  expect(original.state().saveCounter).toBe(4);
  expect(deserialise(shared.disk.get(SAVE_KEY)!)).toEqual({ ok: true, state: original.state() });
});

test("save: a browser that refuses the lock still supports manual play", async () => {
  let current = newGame(1);
  let writes = 0;
  const progress = createProgress({
    storage: () => ({ getItem: () => null, setItem: () => { writes += 1; } }),
    now: () => 100000,
    claim: async () => { throw new Error("Browser refused the lock"); },
    requestHandoff: () => undefined,
    snapshot: () => current,
    accept: state => { current = state; },
    access: () => undefined,
    warning: () => undefined,
  });
  expect(await progress.start()).toBe(true);
  expect(progress.canPlay()).toBe(true);
  expect(await progress.importProgress(newGame(4))).toBe(true);
  expect(current.rng.state).toBe(4);
  expect(progress.save()).toBe(false);
  expect(writes).toBe(0);
});

test("save: a failed bake write does not reset the live batch", async () => {
  const shared = sharedBrowser();
  const tab = shared.open(1);
  expect(await tab.progress.start()).toBe(true);
  const active = tab.state();
  active.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  active.bestShelf = 10;
  Object.assign(active.fridge, { shelf: 11, bankedMother: 30 });
  expect(tab.progress.save()).toBe(true);
  const stored = shared.disk.get(SAVE_KEY);
  shared.block();
  const result = bake(active)!;
  expect(tab.progress.commitBake(result.next)).toBe(false);
  expect(tab.state()).toBe(active);
  expect(tab.state().fridge.bankedMother).toBe(30);
  expect(tab.state().permanent.loaves).toEqual([]);
  expect(shared.disk.get(SAVE_KEY)).toBe(stored);
  expect(tab.warnings.at(-1)).toContain("could not save progress");
});

test("save: a bake commits before replacing the active batch and keeps accounted time", async () => {
  const shared = sharedBrowser();
  const tab = shared.open(1);
  expect(await tab.progress.start()).toBe(true);
  const before = tab.state();
  before.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  before.bestShelf = 10;
  before.lastSeenMs = 90_000;
  Object.assign(before.fridge, { shelf: 11, bankedMother: 30 });
  const result = bake(before)!;
  expect(tab.progress.commitBake(result.next)).toBe(true);
  expect(tab.state().lastSeenMs).toBe(90_000);
  expect(tab.state().saveCounter).toBe(1);
  expect(tab.state().permanent.loaves).toHaveLength(1);
  expect(deserialise(shared.disk.get(SAVE_KEY)!)).toEqual({ ok: true, state: tab.state() });
  expect(before.permanent.bakes).toBe(0);
});

test("save: resetProgress clears a future lastSeenMs and rebaseClock resets it to now", async () => {
  let now = 100_000;
  const disk = new Map<string, string>();
  let state = newGame(3);
  state.lastSeenMs = 500_000;
  const progress = createProgress({
    now: () => now,
    storage: () => ({
      getItem: key => disk.get(key) ?? null,
      setItem: (key, value) => { disk.set(key, value); },
    }),
    claim: async () => () => undefined,
    requestHandoff: () => undefined,
    snapshot: () => state,
    accept: next => { state = next; },
    access: () => undefined,
    warning: () => undefined,
  });
  expect(await progress.start()).toBe(true);
  expect(progress.save()).toBe(true);
  expect(state.lastSeenMs).toBe(500_000);

  expect(progress.rebaseClock()).toBe(true);
  expect(state.lastSeenMs).toBe(100_000);
  expect(state.saveCounter).toBe(2);
  expect(deserialise(disk.get(SAVE_KEY)!)).toEqual({ ok: true, state });

  state.lastSeenMs = 900_000;
  expect(await progress.resetProgress(newGame(8))).toBe(true);
  expect(state.rng.state).toBe(8);
  expect(state.lastSeenMs).toBe(100_000);
  expect(state.saveCounter).toBe(3);

  let manualState = newGame(5);
  manualState.lastSeenMs = 999_000;
  const manual = createProgress({
    now: () => now,
    storage: () => ({ getItem: () => null, setItem: () => undefined }),
    claim: async () => { throw new Error("no locks"); },
    requestHandoff: () => undefined,
    snapshot: () => manualState,
    accept: next => { manualState = next; },
    access: () => undefined,
    warning: () => undefined,
  });
  expect(await manual.start()).toBe(true);
  expect(manual.rebaseClock()).toBe(true);
  expect(manualState.lastSeenMs).toBe(100_000);
  manualState.lastSeenMs = 888_000;
  expect(await manual.resetProgress(newGame(6))).toBe(true);
  expect(manualState.lastSeenMs).toBe(100_000);
  expect(manualState.rng.state).toBe(6);
});

test("save: commitBake followed by two save calls keeps writer access and one loaf", async () => {
  const shared = sharedBrowser();
  const tab = shared.open(1);
  expect(await tab.progress.start()).toBe(true);
  const current = tab.state();
  current.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  current.bestShelf = 10;
  Object.assign(current.fridge, { shelf: 11, bankedMother: 30 });
  const result = bake(current)!;
  expect(tab.progress.commitBake(result.next)).toBe(true);
  expect(tab.state().saveCounter).toBe(1);
  expect(tab.progress.save()).toBe(true);
  expect(tab.progress.save()).toBe(true);
  expect(tab.access()).toBe("writer");
  expect(tab.state().saveCounter).toBe(3);
  const reloaded = deserialise(shared.disk.get(SAVE_KEY)!);
  expect(reloaded.ok).toBe(true);
  if (reloaded.ok) {
    expect(reloaded.state.permanent.loaves).toHaveLength(1);
    expect(reloaded.state.saveCounter).toBe(3);
  }
});
