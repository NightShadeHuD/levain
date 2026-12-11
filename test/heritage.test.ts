import { expect, test } from "vitest";
import { feed } from "../src/core/actions";
import { observeTime } from "../src/core/away";
import { bake } from "../src/core/bake";
import { buildingPrices, buy, buyMax } from "../src/core/buildings";
import { HERITAGE, HERITAGE_NAMES } from "../src/core/data";
import { proposedSquad } from "../src/core/fridge";
import { buyHeritage, heritageBonus, heritageCost, heritageUnlocked } from "../src/core/heritage";
import { assign } from "../src/core/jobs";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

function ready() {
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.fridge.shelf = 11;
  state.bestShelf = 10;
  state.permanent.bakes = 1;
  return state;
}

function buyOpeningHeritage() {
  const state = ready();
  expect(HERITAGE_NAMES.map(name => heritageCost(state, name))).toEqual([5, 5, 5, 8, 8, 15, 20, 30, 40, 25, 200]);
  for (const name of ["Vigor", "Appetite", "Insight", "Acidity", "Crust"] as const) {
    state.permanent.mother = heritageCost(state, name)!;
    expect(buyHeritage(state, name)).toBe(true);
    expect(state.permanent.mother).toBe(0);
    expect(heritageCost(state, name)).toBeCloseTo((name === "Acidity" || name === "Crust" ? 8 : 5) * 1.35, 12);
    state.permanent.mother = heritageCost(state, name)!;
    expect(buyHeritage(state, name)).toBe(true);
  }
  expect(heritageCost(state, "Vigor")).toBeCloseTo(9.1125, 12);
  state.housing = 20;
  state.resources.sugar = 1;
  expect(feed(state, 100)).toBe(true);
  expect(state.resources.flour).toBe(6 * 1.01);
  expect(assign(state, "miller", 2)).toBe(true);
  expect(assign(state, "ponderer", 2)).toBe(true);
  step(state, 0.1);
  expect(state.cells).toBeCloseTo(10.036, 12);
  expect(state.milestones.shots).toEqual(["first-heritage"]);
  expect(state.resources.flour).toBeCloseTo((6 + 0.096) * 1.01, 12);
  expect(assign(state, "guard", 5)).toBe(true);
  return state;
}

test("heritage: costs and effects match the table", () => {
  const state = buyOpeningHeritage();
  for (const name of ["Vigor", "Appetite", "Crust"] as const) expect(heritageBonus(state, name)).toBeCloseTo(0.2, 12);
  expect(heritageBonus(state, "Insight")).toBe(1);
  expect(heritageBonus(state, "Acidity")).toBe(1);
  expect(state.resources.murmurs).toBeCloseTo(0.04, 12);
  expect(proposedSquad(state)).toEqual({ guards: 5, attack: 10, maxHp: 60, hp: 60 });
  // A migrated legacy with preset levels has no proof of an earned shot.
  const legacy = ready();
  for (const name of ["Vigor", "Appetite", "Insight", "Acidity", "Crust"] as const) legacy.permanent.heritage[name] = 2;
  legacy.housing = 20;
  legacy.resources.sugar = 1;
  expect(feed(legacy, 100)).toBe(true);
  expect(legacy.resources.flour).toBe(6);
  expect(assign(legacy, "miller", 2)).toBe(true);
  expect(assign(legacy, "ponderer", 2)).toBe(true);
  step(legacy, 0.1);
  expect(legacy.resources.flour).toBeCloseTo(6.096, 12);
  expect(legacy.milestones.shots).toEqual([]);
});

test("heritage: the original Insight and Acidity rates still compose by level", () => {
  const insight = HERITAGE.Insight.effect;
  const acidity = HERITAGE.Acidity.effect;
  try {
    HERITAGE.Insight.effect = 0.1;
    HERITAGE.Acidity.effect = 0.1;
    const state = buyOpeningHeritage();
    for (const name of ["Vigor", "Appetite", "Insight", "Acidity", "Crust"] as const) {
      expect(heritageBonus(state, name)).toBeCloseTo(0.2, 12);
    }
    expect(state.resources.murmurs).toBeCloseTo(0.024, 12);
    expect(proposedSquad(state)).toEqual({ guards: 5, attack: 6, maxHp: 60, hp: 60 });
  } finally {
    HERITAGE.Insight.effect = insight;
    HERITAGE.Acidity.effect = acidity;
  }
});

test("heritage: late upgrades open at their milestones and respect their ceilings", () => {
  const state = newGame(1);
  state.permanent.mother = 1e15;
  for (const name of ["Memory", "Thrift", "Cold Patience", "Sharing", "Head Start", "Lineage"] as const) {
    expect(heritageUnlocked(state, name)).toBe(false);
    expect(buyHeritage(state, name)).toBe(false);
  }
  state.permanent.bakes = 1;
  expect(heritageUnlocked(state, "Memory")).toBe(true);
  expect(heritageUnlocked(state, "Thrift")).toBe(false);
  state.permanent.bakes = 2;
  expect(heritageUnlocked(state, "Thrift")).toBe(true);
  state.permanent.bakes = 4;
  expect(heritageUnlocked(state, "Head Start")).toBe(false);
  state.permanent.bakes = 5;
  expect(heritageUnlocked(state, "Head Start")).toBe(true);
  state.bestShelf = 19;
  expect(heritageUnlocked(state, "Sharing")).toBe(false);
  state.bestShelf = 20;
  expect(heritageUnlocked(state, "Sharing")).toBe(true);
  state.permanent.discoveredStrain = true;
  expect(heritageUnlocked(state, "Lineage")).toBe(true);
  for (const [name, limit] of [["Memory", 10], ["Thrift", 20], ["Head Start", 10], ["Lineage", 3]] as const) {
    state.permanent.heritage[name] = limit - 1;
    expect(buyHeritage(state, name)).toBe(true);
    expect(heritageCost(state, name)).toBeNull();
    expect(buyHeritage(state, name)).toBe(false);
  }
  expect(heritageBonus(state, "Lineage")).toBe(3);
});

test("heritage: Cold Patience raises the next return cap and Sharing reaches Crocks", () => {
  const state = ready();
  state.lastSeenMs = 1000;
  state.permanent.mother = 100;
  expect(observeTime(state, 61_000)?.countedSeconds).toBe(60);
  expect(buyHeritage(state, "Cold Patience")).toBe(true);
  expect(observeTime(state, 61_000 + 11 * 3600 * 1000)?.countedSeconds).toBe(10 * 3600);
  expect(bake(state)?.next.permanent.hasReturnedFromAway).toBe(true);
  state.permanent.heritage["Cold Patience"] = 20;
  expect(heritageCost(state, "Cold Patience")).toBeNull();
  state.bestShelf = 20;
  expect(buyHeritage(state, "Sharing")).toBe(true);
  Object.assign(state.fridge, { shelf: 20, jar: 10, moldHp: 0.1 });
  expect(assign(state, "guard", 10)).toBe(true);
  step(state, 0.1);
  expect(state.fridge.bankedMother).toBeCloseTo(17.85, 12);
});

test("heritage: Memory keeps research in table order", () => {
  const state = ready();
  state.permanent.heritage.Memory = 3;
  const result = bake(state, ["Symbiosis", "Fermentation", "Diastase"]);
  expect(result?.next.research).toEqual(["Diastase", "Fermentation", "Symbiosis"]);
  expect(result?.next.revealed).toContain("Build");
  expect(result?.next.revealed).not.toContain("Fridge");
});

test("heritage: Memory keeps the chosen research and its prerequisites", () => {
  const state = ready();
  state.permanent.heritage.Memory = 2;
  const before = structuredClone(state);
  expect(bake(state, ["Fermentation"])).toBeNull();
  expect(bake(state, ["Diastase", "Diastase"])).toBeNull();
  expect(bake(state, ["Diastase", "Fermentation", "Symbiosis"])).toBeNull();
  expect(bake(state, ["Diastase", "Cold Proof"])).toBeNull();
  expect(state).toEqual(before);
  expect(bake(state, ["Diastase", "Fermentation"])?.next.research).toEqual(["Diastase", "Fermentation"]);
  expect(bake(state)?.next.research).toEqual([]);
});

test("heritage: Head Start applies to new batches", () => {
  const state = ready();
  state.cells = 15;
  state.housing = 45;
  state.permanent.mother = 25;
  state.permanent.bakes = 5;
  expect(buyHeritage(state, "Head Start")).toBe(true);
  expect(state.cells).toBe(15);
  expect(state.housing).toBe(45);
  const next = bake(state)!.next;
  expect(next.cells).toBe(20);
  expect(next.housing).toBe(20);
  expect(next.permanent.heritage["Head Start"]).toBe(1);
  expect(next.permanent.heritage).not.toBe(state.permanent.heritage);
});

test("heritage: Thrift quotes the same cost the building charges", () => {
  const state = ready();
  state.research.push("Open Crumb");
  state.permanent.heritage.Thrift = 2;
  const [rise, tang] = buildingPrices(state, "Crumb Cathedral");
  expect(rise?.price).toBeCloseTo(2822.7, 9);
  expect(tang?.price).toBeCloseTo(470.45, 9);
  state.resources.rise = rise!.price!;
  state.resources.tang = tang!.price!;
  expect(buy(state, "Crumb Cathedral")).toBe(true);
  expect(state.resources.rise).toBe(0);
  expect(state.resources.tang).toBe(0);
  state.resources.rise = 20_000;
  state.resources.tang = 5_000;
  const singles = structuredClone(state);
  let bought = 0;
  while (buy(singles, "Crumb Cathedral")) bought += 1;
  expect(buyMax(state, "Crumb Cathedral")).toBe(bought);
  expect(state).toEqual(singles);
});
