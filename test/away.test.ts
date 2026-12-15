import { expect, test } from "vitest";
import { awayCapSeconds, observeTime } from "../src/core/away";
import { quoteBake } from "../src/core/bake";
import { startFeast } from "../src/core/culture";
import { assign } from "../src/core/jobs";
import { updateReveal } from "../src/core/reveal";
import { deserialise, serialise } from "../src/core/save";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";
import { bakeAdvisor, motherRate } from "../src/core/splits";

function starting() {
  const state = newGame(17);
  state.lastSeenMs = 100_000;
  return state;
}

test("away: time away matches half-speed play", () => {
  const state = starting();
  state.research.push("Diastase", "Fermentation", "Symbiosis");
  state.cells = 20;
  state.housing = 25;
  state.resources.flour = 5;
  state.resources.sugar = 0.04;
  expect(assign(state, "miller", 3)).toBe(true);
  expect(assign(state, "ponderer", 2)).toBe(true);
  expect(assign(state, "enzymer", 2)).toBe(true);
  expect(assign(state, "fermenter", 5)).toBe(true);
  expect(assign(state, "sourer", 5)).toBe(true);
  updateReveal(state);
  const active = structuredClone(state);
  const summary = observeTime(state, 220_000);
  for (let seconds = 0; seconds < 60; seconds += 1) step(active, 1);
  expect(summary?.countedSeconds).toBe(120);
  expect(state.ticks).toBe(active.ticks);
  expect(state.rng).toEqual(active.rng);
  expect(state.revealed).toEqual(active.revealed);
  expect(state.cells).toBe(active.cells);
  expect(state.resources).toEqual({ ...active.resources, sugar: 0.04 });
  expect(state.tallies).toEqual(active.tallies);
});

test("away: time past the cap counts as the cap", () => {
  const initial = starting();
  const state = structuredClone(initial);
  const exact = structuredClone(initial);
  const lateMs = initial.lastSeenMs + 49 * 60 * 60 * 1000;
  expect(awayCapSeconds(0)).toBe(8 * 3600);
  expect(awayCapSeconds(1)).toBe(10 * 3600);
  expect(awayCapSeconds(20)).toBe(48 * 3600);
  expect(awayCapSeconds(50)).toBe(48 * 3600);
  expect(observeTime(state, lateMs, 20)).toEqual(observeTime(exact, initial.lastSeenMs + 48 * 3600 * 1000, 20));
  expect(state.ticks).toBe(864_000);
  expect(state.flavor).toBe(2880);
  expect(state.lastSeenMs).toBe(lateMs);
  expect(observeTime(state, lateMs)).toBeNull();
  expect(state.ticks).toBe(864_000);
});

test("away: one minute away makes one Flavor", () => {
  const state = starting();
  expect(observeTime(state, 160_000)?.flavorMade).toBe(1);
  expect(state.flavor).toBe(1);
  state.research.push("Cold Proof");
  expect(observeTime(state, 220_000)?.flavorMade).toBe(1.5);
  expect(state.flavor).toBe(2.5);
});

test("away: the return Flavor can set a new bake-rate peak", () => {
  const state = starting();
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  Object.assign(state.fridge, { shelf: 11, bankedMother: 30 });
  state.bestShelf = 10;
  state.ticks = 1_000_000_000;
  const earlierRate = motherRate(30, state.ticks);
  state.minute.highRate = earlierRate;
  state.minute.highRateTick = state.ticks;

  const summary = observeTime(state, state.lastSeenMs + 8 * 60 * 60 * 1_000);
  const quote = quoteBake(state)!;
  const advisor = bakeAdvisor(state, quote.motherClaimed);
  expect(summary?.flavorMade).toBe(480);
  expect(advisor.current).toBeGreaterThan(earlierRate);
  expect(state.minute.highRate).toBe(advisor.current);
});

test("time: gaps of 60 s or more are time away and negative gaps are zero", () => {
  const state = starting();
  expect(observeTime(state, 99_000)).toBeNull();
  expect(state.ticks).toBe(0);
  expect(state.lastSeenMs).toBe(100_000);
  expect(observeTime(state, 159_999)).toBeNull();
  expect(state.ticks).toBe(599);
  expect(state.carryMicros).toBe(99_000);
  expect(state.flavor).toBe(0);
  expect(observeTime(state, 219_999)?.countedSeconds).toBe(60);
  expect(state.ticks).toBe(899);
  expect(state.carryMicros).toBe(99_000);
  expect(observeTime(newGame(17), 219_999)).toBeNull();
});

test("raisins: visible microseconds alone complete the own timer tick", () => {
  const below = starting();
  const beforeRng = structuredClone(below.minute.raisin.rng);
  observeTime(below, 100_099, undefined, false);
  observeTime(below, 100_100);
  expect(below.minute.raisin).toEqual({
    rng: beforeRng, remainingTicks: 0, carryMicros: 1_000, pending: false,
  });

  const onBoundary = starting();
  observeTime(onBoundary, 100_099, undefined, true);
  observeTime(onBoundary, 100_100, undefined, false);
  expect(onBoundary.minute.raisin.carryMicros).toBe(99_000);
  const rng = structuredClone(onBoundary.minute.raisin.rng);
  observeTime(onBoundary, 100_101, undefined, true);
  expect(onBoundary.minute.raisin.rng).not.toEqual(rng);
  expect(onBoundary.minute.raisin.remainingTicks).toBeGreaterThan(0);
  expect(onBoundary.minute.raisin.pending).toBe(false);

  const absent = starting();
  absent.minute.raisin.remainingTicks = 1;
  absent.minute.raisin.carryMicros = 99_000;
  const timer = structuredClone(absent.minute.raisin);
  observeTime(absent, 160_000, undefined, false);
  expect(absent.minute.raisin).toEqual(timer);
});

test("time: a clock moved back then forward pays once", () => {
  const saved = starting();
  const hour = 3_600_000;
  const first = saved.lastSeenMs;
  expect(observeTime(saved, first + hour)?.flavorMade).toBe(60);
  const restored = deserialise(serialise(saved));
  if (!restored.ok) throw new Error(restored.problem);
  const state = restored.state;
  expect(observeTime(state, first + hour / 2)).toBeNull();
  expect(observeTime(state, first + hour)).toBeNull();
  expect(state.lastSeenMs).toBe(first + hour);
  expect(state.flavor).toBe(60);
  expect(observeTime(state, first + 2 * hour)?.flavorMade).toBe(60);
  expect(state.flavor).toBe(120);
});

test("away: a dangerous fight stops before costing guards", () => {
  const state = starting();
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  expect(assign(state, "guard", 5)).toBe(true);
  expect(observeTime(state, 160_000)?.guardsLost).toBe(0);
  expect(state.cells).toBe(10);
  expect(state.fridge.losses).toBe(0);
  expect(state.fridge.squad).toMatchObject({ hp: 2, guards: 5 });
  expect(state.fridge.moldHp).toBe(588);
  step(state, 0.1);
  expect(state.cells).toBe(8);
  expect(state.fridge.losses).toBe(1);
});

test("away: the return data records counted time, gains, shelves, guard losses and Flavor", () => {
  const state = starting();
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  Object.assign(state.fridge, { jar: 10, moldHp: 0.1 });
  expect(assign(state, "guard", 5)).toBe(true);
  expect(observeTime(state, 160_000)).toEqual({
    countedSeconds: 60, resourceGains: { flour: 5, rise: 5, tang: 5 },
    cellsGained: 0, shelvesCleared: 1, guardsLost: 0, flavorMade: 1,
  });
});

test("away: no bakes, daily flour or Feasts while away", () => {
  const plain = starting();
  plain.jobs.miller = 1;
  const daily = structuredClone(plain);
  daily.daily = { highestDay: 0, pendingDay: null, activatedDay: 0, activatedKind: 0 };
  const kept = structuredClone(daily.daily);
  observeTime(daily, 160_000); observeTime(plain, 160_000);
  expect(daily.daily).toEqual(kept);
  expect(daily).toEqual({ ...plain, daily: kept });
  const pending = starting();
  pending.daily = { highestDay: 1, pendingDay: 1, activatedDay: null, activatedKind: null };
  observeTime(pending, 10 * 86_400_000);
  expect(pending.daily).toEqual({ highestDay: 1, pendingDay: 1, activatedDay: null, activatedKind: null });
  const state = starting();
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.bestShelf = 10;
  Object.assign(state.fridge, { shelf: 11, bankedMother: 32 });
  state.permanent.bakes = 20;
  state.automation.bakersTimer = true;
  state.automation.bakeShelf = 10;
  observeTime(state, 160_000);
  expect(state.fridge).toMatchObject({ shelf: 11, bankedMother: 32 });
  expect(state.permanent.bakes).toBe(20);
  expect(state.resources.flour).toBe(0);
  expect(state.rng.state).toBe(17);
  expect(state.flavor).toBe(1);

  const withoutFeast = starting();
  withoutFeast.research.push(...state.research);
  withoutFeast.bestShelf = 20;
  withoutFeast.jobs.miller = 1;
  withoutFeast.fridge.shelf = 21;
  withoutFeast.fridge.squad = { guards: 1, attack: 1, maxHp: 1e6, hp: 1e6 };
  const interrupted = structuredClone(withoutFeast);
  expect(startFeast(interrupted)).toBe(true);
  observeTime(withoutFeast, 160_000);
  observeTime(interrupted, 160_000);
  expect(withoutFeast.feast).toEqual({ used: false, remainingTicks: 0 });
  expect(interrupted.feast).toEqual({ used: true, remainingTicks: 600 });
  expect(withoutFeast.milestones.shots).toEqual([]);
  expect(withoutFeast.resources.flour).toBeCloseTo(12, 10);
  expect(withoutFeast.fridge.moldHp).toBeCloseTo(570, 10);
  expect(interrupted).toEqual({ ...withoutFeast, feast: { used: true, remainingTicks: 600 } });
});

test("away: a pending raisin and its random stream wait through absence", () => {
  const state = starting();
  state.minute.raisin.pending = true;
  state.minute.raisin.rng.state = 123456;
  const result = observeTime(state, 220_000);
  expect(result?.countedSeconds).toBe(120);
  expect(state.minute.raisin).toEqual({
    pending: true, remainingTicks: 0, carryMicros: 0, rng: { state: 123456 },
  });
});

test("step: cached multi-tick step matches single-tick stepping bit-for-bit", () => {
  const batched = starting();
  batched.permanent.bakes = 19;
  batched.bestShelf = 25;
  batched.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Levain Build", "Gluten Weaving", "Stretch and Fold");
  batched.cells = 95;
  batched.housing = 500;
  batched.resources.flour = 500;
  batched.resources.sugar = 500;
  batched.resources.rise = 500;
  batched.resources.murmurs = 1000;
  batched.flourCap = 5000;
  batched.ticks = 8990;
  batched.guardTarget = 10;
  batched.daily = { highestDay: 0, pendingDay: null, activatedDay: 0, activatedKind: 0 };
  for (let i = 0; i < 6; i += 1) {
    batched.permanent.bakeryWindow.push({ slot: i, loaf: { id: i + 1, kind: "Boule", size: 12 + i, motherClaimed: 200 } });
  }
  batched.permanent.activeStrains.push({
    id: 1, name: "Test Strain", tier: "Robust", bonuses: [{ kind: "flour", percent: 10 }, { kind: "growth", percent: 12 }], rerolls: 0,
  });
  batched.automation = {
    ratioKeeper: true,
    ratios: { miller: 2, ponderer: 1, enzymer: 2, fermenter: 2, sourer: 1 },
    buildersHand: true,
    steward: true,
    bakersTimer: false,
    bakeShelf: 25,
  };
  updateReveal(batched);
  const single = structuredClone(batched);

  step(batched, 30, "active");
  for (let i = 0; i < 300; i += 1) step(single, 0.1, "active");
  expect(batched).toEqual(single);
});
