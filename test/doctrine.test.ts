import { expect, test } from "vitest";
import { feed } from "../src/core/actions";
import { projectedDoctrine } from "../src/core/doctrine";
import { proposedSquad } from "../src/core/fridge";
import { assign } from "../src/core/jobs";
import { buyResearch, researchCost } from "../src/core/research";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

test("doctrine: the highest tally at 15 minutes becomes the doctrine", () => {
  const state = newGame(1);
  expect(projectedDoctrine(state)).toBe("The Middle Rise");
  state.tallies.thought = 100;
  state.tallies.valour = 110;
  expect(projectedDoctrine(state)).toBe("The Middle Rise");
  state.tallies.valour = 110.01;
  expect(projectedDoctrine(state)).toBe("The Acid Creed");
  state.tallies.devotion = 150;
  state.devotionBursts = 150;
  state.ticks = 8_998;
  step(state, 0.1);
  expect(state.ticks).toBe(8_999);
  expect(state.doctrine).toBeNull();
  step(state, 0.1);
  expect(state.ticks).toBe(9_000);
  expect(state.doctrine).toBe("The Hand Provides");
  state.tallies.thought = 1e300;
  step(state, 20);
  expect(state.doctrine).toBe("The Hand Provides");

  const edge = newGame(1);
  edge.tallies.valour = 11;
  edge.tallies.thought = 9.999;
  expect(assign(edge, "ponderer", 2)).toBe(true);
  expect(projectedDoctrine(edge)).toBe("The Acid Creed");
  edge.ticks = 8_999;
  step(edge, 0.1);
  expect(edge.doctrine).toBe("The Middle Rise");
  expect(edge.tallies.thought).toBeCloseTo(10.001, 12);
});

test("doctrine: repeat feeding does not farm Devotion", () => {
  const state = newGame(1);
  expect(feed(state, 100)).toBe(true);
  expect(feed(state, 101)).toBe(true);
  expect(feed(state, 1_100)).toBe(true);
  expect(state.tallies.devotion).toBe(3);
  expect(state.devotionBursts).toBe(1);
  expect(feed(state, 2_100)).toBe(true);
  expect(state.devotionBursts).toBe(2);
  state.resources.flour = state.flourCap;
  expect(feed(state, 3_100)).toBe(false);
  expect(state.devotionBursts).toBe(2);
});

test("doctrine: Glass Philosophy changes thought, research prices and guard attack", () => {
  const state = newGame(1);
  state.doctrine = "Glass Philosophy";
  state.resources.murmurs = 8.99;
  expect(researchCost(state, "Diastase")).toEqual({ amount: 9, resource: "murmurs" });
  expect(buyResearch(state, "Diastase")).toBe(false);
  state.resources.murmurs = 9;
  expect(buyResearch(state, "Diastase")).toBe(true);
  expect(state.resources.murmurs).toBe(0);
  expect(assign(state, "ponderer", 2)).toBe(true);
  step(state, 0.1);
  expect(state.resources.murmurs).toBeCloseTo(0.03, 12);
  state.research.push("Fermentation", "Symbiosis", "Acid Wall");
  expect(assign(state, "guard", 8)).toBe(true);
  expect(proposedSquad(state).attack).toBeCloseTo(6.8, 12);
});

test("doctrine: the Hand multiplies Feed and flour while murmurs fall", () => {
  const state = newGame(1);
  state.doctrine = "The Hand Provides";
  state.research.push("Autolyse");
  expect(feed(state, 1)).toBe(true);
  expect(state.resources.flour).toBe(60);
  expect(assign(state, "miller", 2)).toBe(true);
  expect(assign(state, "ponderer", 2)).toBe(true);
  step(state, 0.1);
  expect(state.milestones.shots).toEqual([]);
  expect(state.resources.flour).toBeCloseTo(60.096, 12);
  expect(state.resources.murmurs).toBeCloseTo(0.015, 12);
});

test("doctrine: the Acid Creed grows fewer cells and raises Tang and guard attack", () => {
  const state = newGame(1);
  state.doctrine = "The Acid Creed";
  state.housing = 20;
  state.resources.sugar = 10;
  state.research.push("Symbiosis", "Acid Wall");
  expect(assign(state, "sourer", 2)).toBe(true);
  expect(assign(state, "guard", 8)).toBe(true);
  step(state, 0.1);
  expect(state.cells).toBeCloseTo(10.032, 12);
  expect(state.resources.tang).toBeCloseTo(0.048, 12);
  expect(state.fridge.squad?.attack).toBeCloseTo(10.4, 12);
});

test("doctrine: the Middle Rise boosts outputs without spending more inputs", () => {
  const state = newGame(1);
  state.doctrine = "The Middle Rise";
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  for (const role of ["miller", "ponderer", "enzymer", "fermenter", "sourer", "guard"] as const) {
    expect(assign(state, role, 1)).toBe(true);
  }
  state.resources.flour = 1;
  step(state, 0.1);
  expect(state.resources.flour).toBeCloseTo(0.994, 12);
  expect(state.resources.murmurs).toBeCloseTo(0.011, 12);
  expect(state.resources.sugar).toBe(0);
  expect(state.resources.rise).toBeCloseTo(0.03025, 12);
  expect(state.resources.tang).toBeCloseTo(0.020166666666666667, 12);
  expect(state.fridge.squad?.attack).toBe(1.1);
});
