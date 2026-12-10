import { expect, test } from "vitest";
import { bake } from "../src/core/bake";
import { JAR_LOOT_BASE, JAR_LOOT_FACTOR, MAX_FRIDGE_SHELF, VALOUR_PER_JAR } from "../src/core/data";
import { moldStats, runFridgeTick, startForay } from "../src/core/fridge";
import { nextInt } from "../src/core/rng";
import { deserialise, serialise } from "../src/core/save";
import { newGame, type GameState } from "../src/core/state";

function ready(seed: number) {
  const state = newGame(seed);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Scoring", "Cartography");
  state.guardTarget = 4;
  state.bestShelf = 10;
  Object.assign(state.fridge, { shelf: 11, moldHp: 100, losses: 3, lastLoss: { attack: 50, maxHp: 100 }, bankedMother: 30 });
  state.resources.crackers = 100;
  return state;
}

function interceptFiveJars(state: GameState, shelf: number) {
  for (let jar = 1; jar <= 5; jar += 1) {
    expect(state.fridge.foray).toEqual({ shelf, jar, moldHp: moldStats(shelf, jar).hp });
    state.fridge.foray!.moldHp = 0.1;
    runFridgeTick(state);
  }
}

test("forays: cost, rewards and drops", () => {
  const hit = ready(75);
  const miss = ready(54);
  const lowShelf = ready(75);
  expect(nextInt({ ...hit.rng }, 1, 100)).toBe(25);
  expect(nextInt({ ...miss.rng }, 1, 100)).toBe(26);
  for (const state of [hit, miss]) {
    const frontier = { ...structuredClone(state.fridge), squad: null };
    expect(startForay(state, 10)).toBe(true);
    expect(state.resources.crackers).toBe(0);
    expect(startForay(state, 1)).toBe(false);
    interceptFiveJars(state, 10);
    const loot = 5 * 3 * JAR_LOOT_BASE * JAR_LOOT_FACTOR ** 9;
    expect(state.resources.flour).toBe(Math.min(state.flourCap, loot));
    expect(state.resources.rise).toBeCloseTo(loot, 10);
    expect(state.resources.tang).toBeCloseTo(loot, 10);
    expect(state.tallies.valour).toBe(5 * VALOUR_PER_JAR);
    expect(state.fridge).toEqual(frontier);
    expect(state.bestShelf).toBe(10);
  }
  expect(hit.permanent.strainShelf).toHaveLength(1);
  expect(miss.permanent.strainShelf).toEqual([]);
  const before = lowShelf.rng.state;
  expect(startForay(lowShelf, 9)).toBe(true);
  interceptFiveJars(lowShelf, 9);
  expect(lowShelf.resources.crackers).toBe(10);
  expect(lowShelf.rng.state).toBe(before);
  expect(lowShelf.permanent.strainShelf).toEqual([]);
});

test("forays: refusals preserve resources and save state", () => {
  const state = ready(7);
  state.resources.crackers = 99;
  state.bestShelf = 20;
  const before = structuredClone(state);
  expect(startForay(state, 10)).toBe(false);
  expect(startForay(state, 0)).toBe(false);
  expect(startForay(state, 5.5)).toBe(false);
  expect(state).toEqual(before);
  state.resources.crackers = 120;
  expect(startForay(state, 11)).toBe(false);
  state.jobs.miller = 8;
  expect(startForay(state, 1)).toBe(false);
  state.jobs.miller = 0;
  state.research.pop();
  expect(startForay(state, 1)).toBe(false);
  expect(state.resources.crackers).toBe(120);
});

test("forays: a defeat releases survivors and offline combat pauses first", () => {
  const state = ready(1);
  const frontier = structuredClone(state.fridge);
  expect(startForay(state, 10)).toBe(true);
  state.fridge.squad!.hp = 0.1;
  const pending = structuredClone(state);
  runFridgeTick(state, true);
  expect(state).toEqual(pending);
  runFridgeTick(state);
  expect(state.cells).toBe(8);
  expect(state.resources.crackers).toBe(0);
  expect(state.fridge).toEqual(frontier);
  expect(state.permanent.strainShelf).toEqual([]);
});

test("forays: a bake ends a saved trip and cannot replay its rewards", () => {
  const state = ready(75);
  expect(startForay(state, 10)).toBe(true);
  state.fridge.foray!.moldHp = 0.1;
  runFridgeTick(state);
  runFridgeTick(state);
  const restored = deserialise(serialise(state));
  expect(restored).toEqual({ ok: true, state });
  if (!restored.ok) throw Error(restored.problem);
  expect(restored.state.fridge.foray?.jar).toBe(2);
  const jar = bake(restored.state)!.next;
  expect(jar.fridge.foray).toBeNull();
  expect(jar.fridge.squad).toBeNull();
  expect(jar.resources.crackers).toBe(0);
  expect(jar.permanent.strainShelf).toEqual([]);
  expect(jar.permanent.loaves[0]?.size).toBe(10);
});

test("forays: the cleared final shelf can host a trip", () => {
  const state = ready(1);
  Object.assign(state.fridge, { shelf: MAX_FRIDGE_SHELF, jar: 10, moldHp: 0, losses: 0, lastLoss: null });
  state.bestShelf = MAX_FRIDGE_SHELF;
  expect(startForay(state, 1)).toBe(true);
  expect(deserialise(serialise(state))).toEqual({ ok: true, state });
  interceptFiveJars(state, 1);
  expect(state.fridge.moldHp).toBe(0);
  expect(state.fridge.squad).toBeNull();
});
