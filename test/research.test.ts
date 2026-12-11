import { expect, test } from "vitest";
import { buy } from "../src/core/buildings";
import { RESEARCH_NAMES } from "../src/core/data";
import { assign } from "../src/core/jobs";
import { buyResearch, buyTreatise, hasResearch, researchMultiplier, treatiseCost, treatiseMultiplier } from "../src/core/research";
import { deserialise, serialise } from "../src/core/save";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

test("research: needs its prerequisites and is bought once", () => {
  const state = newGame(1);
  state.resources.murmurs = 9;
  const short = structuredClone(state);
  expect(buyResearch(state, "Diastase")).toBe(false);
  expect(state).toEqual(short);
  state.resources.murmurs = 50;
  const locked = structuredClone(state);
  expect(buyResearch(state, "Fermentation")).toBe(false);
  expect(state).toEqual(locked);
  expect(buyResearch(state, "Diastase")).toBe(true);
  expect(state.resources.murmurs).toBe(40);
  expect(hasResearch(state, "Diastase")).toBe(true);
  expect(buyResearch(state, "Diastase")).toBe(false);
  expect(state.resources.murmurs).toBe(40);
  expect(buyResearch(state, "Fermentation")).toBe(true);
  expect(state.resources.murmurs).toBe(15);
  expect(state.research).toEqual(["Diastase", "Fermentation"]);
});

test("research: purchased effects reach job rates and Pantry capacity", () => {
  const state = newGame(1);
  state.resources.murmurs = 100_000;
  state.resources.rise = 100;
  expect(RESEARCH_NAMES).toHaveLength(18);
  for (const name of RESEARCH_NAMES) {
    if (name === "Banneton") {
      expect(buy(state, "Pantry")).toBe(true);
      expect(state.flourCap).toBe(1000);
    }
    expect(buyResearch(state, name)).toBe(true);
  }
  expect(state.flourCap).toBe(1500);
  expect(buy(state, "Pantry")).toBe(true);
  expect(state.flourCap).toBe(2500);
  expect(assign(state, "miller", 1)).toBe(true);
  step(state, 0.1);
  expect(state.milestones.shots).toEqual(["first-research", "five-research", "ten-research"]);
  expect(state.resources.flour).toBeCloseTo(0.06 * 1.03, 12);
  // Preset legacy research has no recorded achievement events.
  const legacy = newGame(1);
  legacy.research = [...RESEARCH_NAMES];
  legacy.jobs.miller = 1;
  step(legacy, 0.1);
  expect(legacy.resources.flour).toBeCloseTo(0.06, 12);
  expect(legacy.milestones.shots).toEqual([]);
  expect(researchMultiplier(state, "Scoring")).toBe(1.5);
  expect(researchMultiplier(state, "Lamination")).toBe(1.5);
  expect(researchMultiplier(state, "Cold Proof")).toBe(1.5);
  expect(researchMultiplier(state, "Oven Spring")).toBe(1.25);
});

test("research: Treatises open after every research", () => {
  const state = newGame(1);
  state.research = RESEARCH_NAMES.filter(name => name !== "Oven Spring");
  state.resources.murmurs = 1_000_000;
  const locked = structuredClone(state);
  expect(buyTreatise(state)).toBe(false);
  expect(state).toEqual(locked);

  expect(buyResearch(state, "Oven Spring")).toBe(true);
  state.resources.murmurs = 50_000;
  expect(treatiseCost(state)).toBe(20_000);
  expect(buyTreatise(state)).toBe(true);
  expect(state.resources.murmurs).toBe(30_000);
  expect(treatiseCost(state)).toBe(30_000);
  expect(buyTreatise(state)).toBe(true);
  expect(state.resources.murmurs).toBe(0);
  expect(treatiseCost(state)).toBe(45_000);
  expect(buyTreatise(state)).toBe(false);
  expect(treatiseMultiplier(state)).toBeCloseTo(1.1025, 12);
  expect(assign(state, "miller", 1)).toBe(true);
  step(state, 0.1);
  expect(state.milestones.shots).toEqual(["first-research", "five-research", "ten-research"]);
  expect(state.resources.flour).toBeCloseTo(0.06615 * 1.03, 12);
  const legacy = newGame(1);
  legacy.research = [...RESEARCH_NAMES];
  legacy.treatises = 2;
  legacy.jobs.miller = 1;
  step(legacy, 0.1);
  expect(legacy.resources.flour).toBeCloseTo(0.06615, 12);
  expect(legacy.milestones.shots).toEqual([]);
  expect(deserialise(serialise(state))).toEqual({ ok: true, state });
});
