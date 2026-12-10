import { expect, test } from "vitest";
import { claimRaisin, tickRaisinTimer } from "../src/core/raisins";
import { moraleAllows, proposedSquad } from "../src/core/fridge";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";
import { GEAR_MULTIPLIER, MORALE_STRENGTH_FACTOR, RAISIN_MAX_TICKS, RAISIN_MIN_TICKS } from "../src/core/data";

test("raisins: seeded, visible only, missing costs nothing", () => {
  const first = newGame(41).minute.raisin;
  const replay = structuredClone(first);
  const untouched = structuredClone(first);
  for (let tick = 0; tick < 10_000; tick += 1) tickRaisinTimer(first, false);
  expect(first).toEqual(untouched);

  let visibleTicks = 0;
  while (!first.pending) {
    tickRaisinTimer(first, true);
    visibleTicks += 1;
  }
  while (!replay.pending) tickRaisinTimer(replay, true);
  expect(visibleTicks).toBeGreaterThanOrEqual(RAISIN_MIN_TICKS);
  expect(visibleTicks).toBeLessThanOrEqual(RAISIN_MAX_TICKS);
  expect(replay).toEqual(first);
  const pending = structuredClone(first);
  for (let tick = 0; tick < 1_000; tick += 1) tickRaisinTimer(first, true);
  expect(first).toEqual(pending);

  const state = newGame(41);
  state.minute.raisin = first;
  const rngBefore = structuredClone(first.rng);
  expect(claimRaisin(state)).toBeNull();
  expect(state.minute.raisin).toEqual({ ...pending, rng: rngBefore });
  expect(state.minute.raisinsCaught).toBe(0);
});

test("raisins: only rewards that work now", () => {
  const state = newGame(7);
  state.minute.raisin.pending = true;
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.guardTarget = 1_000;
  expect(claimRaisin(state)).toBeNull();
  expect(state.minute.raisin.pending).toBe(true);
  expect(state.minute.raisinsCaught).toBe(0);

  state.guardTarget = 10;
  const before = proposedSquad(state);
  const gear = claimRaisin(state);
  expect(gear?.kind).toBe("gear");
  expect(state.minute.raisin.pending).toBe(false);
  expect(state.minute.raisinsCaught).toBe(1);
  expect(proposedSquad(state).attack + proposedSquad(state).maxHp)
    .toBeGreaterThan(before.attack + before.maxHp);

  state.minute.raisin.pending = true;
  state.fridge.gear["Acid Spears"] = 20_000;
  state.fridge.gear["Crust Shields"] = 20_000;
  expect(claimRaisin(state)).toBeNull();
  expect(state.minute.raisin.pending).toBe(true);
});

test("raisins: each morale-clearing gear upgrade is checked against the future squad", () => {
  const eligible = new Set<string>();
  for (let seed = 0; seed < 64; seed += 1) {
    const state = newGame(seed + 100);
    state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
    state.guardTarget = 10;
    const baseline = proposedSquad(state);
    state.fridge.gear["Acid Spears"] = 2;
    state.fridge.losses = 3;
    const current = proposedSquad(state);
    state.fridge.lastLoss = { attack: baseline.attack, maxHp: current.maxHp };
    expect(current.attack / baseline.attack).toBeCloseTo(1.21, 10);
    expect(moraleAllows(state.fridge, current)).toBe(false);

    for (const gear of ["Acid Spears", "Crust Shields"] as const) {
      const next = proposedSquad(state, { ...state.fridge.gear, [gear]: state.fridge.gear[gear] + 1 });
      const ratio = (next.attack / state.fridge.lastLoss.attack) * (next.maxHp / state.fridge.lastLoss.maxHp);
      expect(ratio).toBeCloseTo(1.331, 10);
      expect(ratio).toBeGreaterThanOrEqual(MORALE_STRENGTH_FACTOR);
    }

    state.minute.raisin.pending = true;
    state.minute.raisin.rng.state = seed;
    const reward = claimRaisin(state);
    if (reward?.kind === "gear") eligible.add(reward.gear);
  }
  expect(eligible).toEqual(new Set(["Acid Spears", "Crust Shields"]));
});

test("raisins: gear can help a fresh Foray or a replacement squad", () => {
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Scoring", "Cartography");
  state.fridge.shelf = 2;
  state.bestShelf = 1;
  state.guardTarget = 4;
  state.resources.crackers = 10;
  state.fridge.losses = 3;
  state.fridge.lastLoss = proposedSquad(state);
  state.minute.raisin.pending = true;
  expect(claimRaisin(state)?.kind).toBe("gear");
  expect(moraleAllows(state.fridge, proposedSquad(state))).toBe(false);

  const replacement = newGame(2);
  replacement.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  replacement.guardTarget = 6;
  replacement.fridge.squad = proposedSquad(replacement);
  replacement.minute.raisin.pending = true;
  expect(claimRaisin(replacement)?.kind).toBe("gear");
});

test("raisins: job boosts and instant production use only their eligible output", () => {
  const boosted = newGame(3);
  boosted.jobs.miller = 1;
  boosted.minute.raisin.pending = true;
  boosted.minute.raisin.rng.state = 0;
  expect(claimRaisin(boosted)).toEqual({ kind: "job", job: "miller" });
  expect(boosted.minute.boost).toEqual({ job: "miller", ticks: 300 });
  expect(boosted.ticks).toBe(0);

  const produced = newGame(3);
  produced.jobs.miller = 1;
  produced.minute.raisin.pending = true;
  produced.minute.raisin.rng.state = 1;
  const mainRng = structuredClone(produced.rng);
  const fridge = structuredClone(produced.fridge);
  expect(claimRaisin(produced)).toEqual({ kind: "production" });
  expect(produced.resources.flour).toBeCloseTo(24, 10);
  expect(produced.ticks).toBe(0);
  expect(produced.rng).toEqual(mainRng);
  expect(produced.fridge).toEqual(fridge);
});

test("raisins: a job boost triples output for exactly 30 seconds", () => {
  const state = newGame(9);
  state.jobs.miller = 1;
  state.minute.boost = { job: "miller", ticks: 300 };
  step(state, 29.9);
  expect(state.minute.boost).toEqual({ job: "miller", ticks: 1 });
  const beforeLastBoostedTick = state.resources.flour;
  step(state, 0.1);
  expect(state.minute.boost).toBeNull();
  expect(state.resources.flour - beforeLastBoostedTick).toBeCloseTo(0.12, 10);
  const beforeRegularTick = state.resources.flour;
  step(state, 0.1);
  expect(state.resources.flour - beforeRegularTick).toBeCloseTo(0.04, 10);
  expect(state.ticks).toBe(301);
});
