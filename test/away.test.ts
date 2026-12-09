import { expect, test } from "vitest";
import { awayCapSeconds, observeTime } from "../src/core/away";
import { assign } from "../src/core/jobs";
import { updateReveal } from "../src/core/reveal";
import { deserialise, serialise } from "../src/core/save";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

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
  const state = starting();
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.bestShelf = 10;
  Object.assign(state.fridge, { shelf: 11, bankedMother: 32 });
  observeTime(state, 160_000);
  expect(state.fridge).toMatchObject({ shelf: 11, bankedMother: 32 });
  expect(state.resources.flour).toBe(0);
  expect(state.rng.state).toBe(17);
  expect(state.flavor).toBe(1);
});
