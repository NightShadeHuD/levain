import { expect, test } from "vitest";
import { buy, buyMax, guardBuildingHpMultiplier } from "../src/core/buildings";
import { BUILDINGS, RESEARCH } from "../src/core/data";
import { assign } from "../src/core/jobs";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

test("buildings: costs grow by their factor", () => {
  const state = newGame(1);
  state.research.push("Fermentation", "Levain Build");
  state.resources.rise = 21.5;
  expect(buy(state, "Bubble")).toBe(true);
  expect(state.resources.rise).toBe(11.5);
  expect(buy(state, "Bubble")).toBe(true);
  expect(state.resources.rise).toBe(0);

  state.resources.rise = 240;
  expect(buy(state, "Warm Spot")).toBe(true);
  expect(buy(state, "Warm Spot")).toBe(true);
  expect(state.resources.rise).toBe(0);
});

test("costs: nothing costs flour or sugar", () => {
  for (const building of Object.values(BUILDINGS)) {
    for (const cost of building.costs) expect(["rise", "tang", "murmurs", "crackers"]).toContain(cost.resource);
  }
  for (const research of Object.values(RESEARCH)) expect(research.cost.resource).toBe("murmurs");
});

test("buildings: buy max matches single purchases and refuses incomplete payment", () => {
  const state = newGame(1);
  state.resources.rise = 3000;
  state.resources.tang = 499;
  const locked = structuredClone(state);
  expect(buy(state, "Crumb Cathedral")).toBe(false);
  expect(state).toEqual(locked);
  state.research.push("Open Crumb", "Fermentation");
  const short = structuredClone(state);
  expect(buy(state, "Crumb Cathedral")).toBe(false);
  expect(state).toEqual(short);
  state.resources.tang = 500;
  expect(buyMax(state, "Crumb Cathedral")).toBe(1);
  expect(state.resources.rise).toBe(0);
  expect(state.resources.tang).toBe(0);

  state.resources.rise = 100;
  const singles = structuredClone(state);
  for (let index = 0; index < 6; index += 1) expect(buy(singles, "Bubble")).toBe(true);
  expect(buy(singles, "Bubble")).toBe(false);
  expect(buyMax(state, "Bubble")).toBe(6);
  expect(state).toEqual(singles);
});

test("buildings: purchased upgrades change capacity and rates", () => {
  const state = newGame(1);
  state.research.push("Fermentation", "Grinding Stones", "Writing in Foam", "Levain Build",
    "Gluten Weaving", "Acid Wall", "Open Crumb");
  state.resources.rise = 5000;
  state.resources.tang = 1000;
  for (const name of ["Bubble", "Gluten Hall", "Crumb Cathedral", "Pantry", "Acid Bastion",
    "Bran Mill", "Archive", "Warm Spot", "Warm Spot"] as const) {
    expect(buy(state, name)).toBe(true);
  }
  expect(state.housing).toBe(160);
  expect(state.flourCap).toBe(1000);
  expect(guardBuildingHpMultiplier(state)).toBe(1.1);
  expect(assign(state, "miller", 1)).toBe(true);
  expect(assign(state, "ponderer", 1)).toBe(true);
  step(state, 0.1);
  expect(state.resources.flour).toBeCloseTo(0.0605, 12);
  expect(state.resources.murmurs).toBeCloseTo(0.01452, 12);
});
