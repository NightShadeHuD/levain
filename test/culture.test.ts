import { expect, test } from "vitest";
import { bake } from "../src/core/bake";
import { mayStartFeast, startFeast } from "../src/core/culture";
import { FORAY_JARS, JARS_PER_SHELF, STEP_SECONDS, STRAIN_KEEPERS } from "../src/core/data";
import { moldStats, runFridgeTick, startForay } from "../src/core/fridge";
import { runJobsTick } from "../src/core/jobs";
import { deserialise, serialise } from "../src/core/save";
import { newGame, type GameState } from "../src/core/state";
import { step } from "../src/core/step";
import { discoverStrain } from "../src/core/strains";

function finalJar(state: GameState, shelf: number) {
  state.guardTarget = 1;
  Object.assign(state.fridge, {
    shelf, jar: JARS_PER_SHELF, moldHp: moldStats(shelf, JARS_PER_SHELF).hp,
    squad: { guards: 1, attack: 1e100, maxHp: 1e100, hp: 1e100 },
  });
}

test("wall: keeps the last 100 captains across bakes", () => {
  const state = newGame(41);
  for (let shelf = 5; shelf <= 505; shelf += 5) {
    finalJar(state, shelf);
    step(state, STEP_SECONDS);
  }
  const wall = state.permanent.wall;
  expect(wall).toHaveLength(100);
  expect(wall.map(record => [record.shelf, record.batch, record.monarchIndex]))
    .toEqual(Array.from({ length: 100 }, (_, index) => [10 + 5 * index, 0, (index + 1) % 8]));
  const next = bake(state)!.next;
  expect(next.permanent.wall).toEqual(wall);
  expect(next.permanent.wall).not.toBe(wall);
  expect(next.permanent.wall[0]).not.toBe(wall[0]);
  expect(deserialise(serialise(next))).toEqual({ ok: true, state: next });
  finalJar(next, 5);
  step(next, STEP_SECONDS);
  expect(next.permanent.wall[0]).toEqual(wall[1]);
  expect(next.permanent.wall.at(-1)).toMatchObject({ shelf: 5, batch: 1, monarchIndex: 0 });
  expect(wall.at(-1)).toMatchObject({ shelf: 505, batch: 0, monarchIndex: 4 });
});

test("wall: only a regular Monarch victory records a captain and keeps the strain stream", () => {
  const state = newGame(17);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Scoring", "Cartography");
  finalJar(state, 10);
  const sameFight = structuredClone(state);
  const strainOnly = structuredClone(state);
  discoverStrain(strainOnly, 10);
  step(state, STEP_SECONDS);
  step(sameFight, STEP_SECONDS);
  expect(state.rng).toEqual(strainOnly.rng);
  expect(state.permanent.strainShelf).toEqual(strainOnly.permanent.strainShelf);
  const keepers = STRAIN_KEEPERS.map(keeper => keeper.split(" ").at(-1));
  const wall = structuredClone(state.permanent.wall);
  expect(wall).toEqual([{ name: expect.stringMatching(new RegExp(`^Captain (${keepers.join("|")}) .+$`)), shelf: 10, batch: 0, monarchIndex: 1 }]);
  expect(sameFight.permanent.wall).toEqual(wall);
  state.resources.crackers = 100;
  expect(startForay(state, 10)).toBe(true);
  for (let jar = 0; jar < FORAY_JARS; jar += 1) step(state, STEP_SECONDS);
  expect(state.fridge.foray).toBeNull();
  expect(state.permanent.wall).toEqual(wall);
  finalJar(state, 15);
  state.fridge.squad = { guards: 1, attack: 1, maxHp: 1, hp: 1 };
  step(state, STEP_SECONDS);
  expect(state.fridge.monarchResult).toEqual({ index: 2, outcome: "won" });
  expect(state.permanent.wall).toEqual(wall);
});

function feastReady() {
  const state = newGame(31);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Scoring", "Cartography");
  state.bestShelf = 20;
  state.fridge.shelf = 21;
  return state;
}

test("feast: once a batch, jobs double, squad home", () => {
  const state = feastReady();
  state.fridge.shelf = 20;
  expect(mayStartFeast(state)).toBe(false);
  expect(startFeast(state)).toBe(false);
  state.fridge.shelf = 21;
  state.resources.crackers = 100;
  state.guardTarget = 1;
  state.jobs.miller = 1;
  expect(startForay(state, 10)).toBe(true);
  state.fridge.losses = 2;
  state.fridge.lastLoss = { attack: 1, maxHp: 1 };
  const savedFight = structuredClone(state.fridge);
  expect(mayStartFeast(state)).toBe(true);
  expect(startFeast(state)).toBe(true);
  expect(startFeast(state)).toBe(false);
  step(state, 59.9);
  expect(state.feast).toEqual({ used: true, remainingTicks: 1 });
  expect(state.milestones.shots).toEqual([]);
  expect(state.resources.flour).toBeCloseTo(47.92, 10);
  expect(state.fridge).toEqual(savedFight);
  step(state, 0.1);
  expect(state.feast).toEqual({ used: true, remainingTicks: 0 });
  expect(state.resources.flour).toBeCloseTo(48, 10);
  expect(state.fridge).toEqual(savedFight);
  const resumed = structuredClone(state);
  runFridgeTick(resumed);
  step(state, 0.1);
  expect(state.resources.flour).toBeCloseTo(48.04, 10);
  expect(state.fridge).toEqual(resumed.fridge);
  expect(state.fridge).not.toEqual(savedFight);
  expect(mayStartFeast(state)).toBe(false);
  expect(startFeast(state)).toBe(false);
});

test("feast: all five outputs double without changing warmth, inputs or idle growth", () => {
  const outputs = [
    ["miller", "flour"], ["ponderer", "murmurs"], ["enzymer", "sugar"], ["fermenter", "rise"], ["sourer", "tang"],
  ] as const;
  for (const [job, resource] of outputs) {
    const state = feastReady();
    state.housing = 20;
    state.buildings["Warm Spot"] = 2;
    state.jobs[job] = 2;
    if (job === "enzymer") {
      state.resources.flour = 20;
      state.housing = state.cells;
    } else {
      state.resources.sugar = 20;
    }
    const normal = structuredClone(state);
    const before = state.resources[resource];
    expect(startFeast(state)).toBe(true);
    step(state, STEP_SECONDS);
    runJobsTick(normal);
    expect(normal.resources[resource] - before).toBeGreaterThan(0);
    expect(state.resources[resource] - before).toBeCloseTo(2 * (normal.resources[resource] - before), 13);
    expect(state.cells).toBe(normal.cells);
    if (job !== "enzymer") expect(state.cells).toBeGreaterThan(10);
    if (job !== "miller") expect(state.resources.flour).toBe(normal.resources.flour);
    if (job !== "enzymer") expect(state.resources.sugar).toBe(normal.resources.sugar);
  }
});
