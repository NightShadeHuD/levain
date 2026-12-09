import { expect, test } from "vitest";
import { feed } from "../src/core/actions";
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
