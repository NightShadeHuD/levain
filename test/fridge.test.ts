import { expect, test } from "vitest";
import { discard } from "../src/core/actions";
import { buyGear, clearedShelf, gearCost, mayBake, moldStats, moraleAllows, overrideMorale, proposedSquad } from "../src/core/fridge";
import { assign, idleCells } from "../src/core/jobs";
import { isShown, unlockedTrials } from "../src/core/reveal";
import { newFridge, newGame } from "../src/core/state";
import { step } from "../src/core/step";

function ready() {
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  return state;
}

test("fridge: mold HP and attack match the formulas", () => {
  expect(moldStats(1, 1)).toEqual({ kind: "Jar", hp: 600, attack: 20 });
  const ordinary = moldStats(2, 2);
  expect(ordinary.hp).toBeCloseTo(855.36, 10);
  expect(ordinary.attack).toBeCloseTo(25.4, 10);
  expect(moldStats(1, 10)).toEqual({ kind: "Crock", hp: 3096, attack: 20 });
  const monarch = moldStats(5, 10);
  expect(monarch.kind).toBe("Monarch");
  expect(monarch.hp).toBeCloseTo(600 * 1.32 ** 4 * 1.72 * 6, 9);
  expect(monarch.attack).toBeCloseTo(20 * 1.27 ** 4, 10);
});

test("fridge: a beaten squad loses half its guards and the mold keeps its damage", () => {
  const state = ready();
  expect(assign(state, "guard", 3)).toBe(true);
  step(state, 1.5);
  expect(state.cells).toBe(9);
  expect(idleCells(state)).toBe(9);
  expect(state.fridge.squad).toBeNull();
  expect(state.fridge.lastLoss).toEqual({ attack: 3, maxHp: 30 });
  expect(state.fridge.moldHp).toBeCloseTo(595.5, 10);
  step(state, 9.9);
  expect(state.fridge.restTicks).toBe(1);
  expect(state.fridge.squad).toBeNull();
  expect(state.fridge.moldHp).toBeCloseTo(595.5, 10);
  step(state, 0.1);
  expect(state.fridge.squad).toEqual({ guards: 3, attack: 3, maxHp: 30, hp: 28 });
  expect(state.fridge.moldHp).toBeCloseTo(595.2, 10);

  const lone = ready();
  expect(assign(lone, "guard", 1)).toBe(true);
  step(lone, 0.5);
  expect(lone.fridge.squad).toBeNull();
  expect(lone.cells).toBe(10);
  expect(lone.fridge.moldHp).toBeCloseTo(599.5, 10);
});

test("fridge: guards refuse after 3 losses until 25% stronger", () => {
  const state = ready();
  expect(assign(state, "guard", 2)).toBe(true);
  step(state, 1);
  step(state, 10.9);
  step(state, 10.9);
  expect(state.fridge.losses).toBe(3);
  expect(state.cells).toBe(7);
  expect(overrideMorale(state)).toBe(false);
  step(state, 10);
  expect(state.fridge.squad).toBeNull();
  expect(state.fridge.moldHp).toBeCloseTo(594, 10);
  expect(assign(state, "guard", 1)).toBe(true);
  expect(overrideMorale(state)).toBe(false);
  expect(assign(state, "guard", 2)).toBe(true);
  expect(overrideMorale(state)).toBe(true);
  step(state, 11);
  expect(state.cells).toBe(6);
  expect(overrideMorale(state)).toBe(false);
  expect(assign(state, "guard", 3)).toBe(true);
  step(state, 0.1);
  expect(state.fridge.squad?.guards).toBe(3);
  const exact = { ...newFridge(), losses: 3, lastLoss: { attack: 2, maxHp: 16 } };
  expect(moraleAllows(exact, { guards: 2, attack: 2, hp: 20, maxHp: 20 })).toBe(true);
  expect(moraleAllows(exact, { guards: 2, attack: 2, hp: 19.99, maxHp: 19.99 })).toBe(false);
});

test("fridge: a squad forms only from free idle cells", () => {
  const state = ready();
  expect(assign(state, "miller", 5)).toBe(true);
  expect(assign(state, "guard", 6)).toBe(true);
  step(state, 0.1);
  expect(state.fridge.squad).toBeNull();
  expect(state.fridge.moldHp).toBe(600);
  expect(assign(state, "miller", 4)).toBe(true);
  step(state, 0.1);
  expect(state.fridge.squad?.guards).toBe(6);
  expect(idleCells(state)).toBe(0);
  expect(assign(state, "ponderer", 1)).toBe(false);
  expect(discard(state, 50)).toBe(0);
  state.housing = 20;
  state.resources.sugar = 10;
  expect(assign(state, "guard", 0)).toBe(true);
  step(state, 0.1);
  expect(state.fridge.squad?.guards).toBe(6);
  expect(state.cells).toBe(10);
  expect(state.resources.sugar).toBe(10);
  state.fridge.moldHp = 0.1;
  step(state, 0.1);
  expect(state.fridge.squad).toBeNull();
  expect(idleCells(state)).toBe(6);
  step(state, 0.1);
  expect(state.fridge.moldHp).toBe(648);
});

test("fridge: gear levels and costs match the table", () => {
  const locked = newGame(1);
  locked.resources.tang = 100;
  expect(buyGear(locked, "Acid Spears")).toBe(false);
  expect(locked.resources.tang).toBe(100);

  const state = ready();
  state.resources.tang = 65;
  expect(assign(state, "guard", 10)).toBe(true);
  step(state, 0.1);
  expect(gearCost(state, "Acid Spears")).toBe(20);
  expect(buyGear(state, "Acid Spears")).toBe(true);
  expect(gearCost(state, "Acid Spears")).toBe(25);
  expect(buyGear(state, "Acid Spears")).toBe(true);
  expect(buyGear(state, "Crust Shields")).toBe(true);
  expect(buyGear(state, "Crust Shields")).toBe(false);
  expect(state.resources.tang).toBe(0);
  expect(state.fridge.gear).toEqual({ "Acid Spears": 2, "Crust Shields": 1 });
  expect(proposedSquad(state).attack).toBeCloseTo(12.1, 10);
  expect(proposedSquad(state).maxHp).toBeCloseTo(110, 10);
  state.research.push("Scoring", "Lamination");
  state.buildings["Acid Bastion"] = 2;
  expect(proposedSquad(state).attack).toBeCloseTo(18.15, 10);
  expect(proposedSquad(state).maxHp).toBeCloseTo(198, 10);
  expect(state.fridge.squad).toEqual({ guards: 10, attack: 10, maxHp: 100, hp: 98 });
});

test("fridge: a winning strike pays once and discards excess damage", () => {
  const state = ready();
  state.fridge.jar = 10;
  state.fridge.moldHp = 0.1;
  state.resources.flour = 499;
  expect(assign(state, "guard", 10)).toBe(true);
  expect(clearedShelf(state.fridge)).toBe(0);
  step(state, 0.1);
  expect(clearedShelf(state.fridge)).toBe(1);
  expect(state.fridge).toMatchObject({ shelf: 2, jar: 1, moldHp: 792, squad: { hp: 100 } });
  expect(state.resources).toMatchObject({ flour: 500, rise: 5, tang: 5 });
  expect(state.tallies.valour).toBe(5);
  step(state, 0.1);
  expect(state.fridge).toMatchObject({ moldHp: 791, squad: { hp: 97.46 } });
  expect(state.resources.rise).toBe(5);
});

test("numbers: values hold at 1e300 and shelf 2000 is the last", () => {
  const state = ready();
  state.fridge.shelf = 2000;
  state.fridge.jar = 10;
  state.fridge.moldHp = moldStats(2000, 10).hp;
  state.fridge.gear["Acid Spears"] = 20_000;
  state.fridge.gear["Crust Shields"] = 20_000;
  state.resources.rise = 1e300;
  state.resources.tang = 1e300;
  expect(assign(state, "guard", 10)).toBe(true);
  expect(gearCost(state, "Acid Spears")).toBeNull();
  expect(proposedSquad(state)).toEqual({ guards: 10, attack: 1e300, hp: 1e300, maxHp: 1e300 });
  expect(clearedShelf(state.fridge)).toBe(1999);
  step(state, 0.1);
  expect(clearedShelf(state.fridge)).toBe(2000);
  expect(state.fridge).toMatchObject({ shelf: 2000, jar: 10, moldHp: 0, squad: null });
  expect(state.resources).toMatchObject({ flour: 500, rise: 1e300, tang: 1e300 });
  step(state, 30);
  expect(state.tallies.valour).toBe(5);
  expect(state.fridge.squad).toBeNull();
});

test("fridge: Crocks bank Mother by the formula", () => {
  const state = ready();
  expect(assign(state, "guard", 10)).toBe(true);
  function defeat(shelf: number, jar: number) {
    Object.assign(state.fridge, { shelf, jar, moldHp: 0.1 });
    step(state, 0.1);
  }
  defeat(4, 10);
  expect(state.fridge.bankedMother).toBe(0);
  defeat(5, 9);
  expect(state.fridge.bankedMother).toBe(0);
  defeat(5, 10);
  expect(state.fridge.bankedMother).toBe(4);
  defeat(6, 10);
  expect(state.fridge.bankedMother).toBe(8);
  state.research.push("Oven Spring");
  defeat(7, 10);
  expect(state.fridge.bankedMother).toBe(14.25);
  step(state, 0.1);
  expect(state.fridge.bankedMother).toBe(14.25);
});

test("fridge: shelf milestones unlock in order", () => {
  const state = ready();
  expect(assign(state, "guard", 10)).toBe(true);
  function faceCrock(shelf: number) {
    Object.assign(state.fridge, { shelf, jar: 10, moldHp: 0.1 });
  }
  faceCrock(5);
  expect(isShown(state, "Bake")).toBe(false);
  step(state, 0.1);
  expect(isShown(state, "Bake")).toBe(true);
  expect(mayBake(state)).toBe(false);
  faceCrock(10);
  expect(mayBake(state)).toBe(false);
  step(state, 0.1);
  expect(mayBake(state)).toBe(true);
  expect(isShown(state, "Trials")).toBe(false);
  expect(unlockedTrials(state)).toEqual([]);
  const milestones = [
    [15, ["Rye"]], [20, ["Rye", "Salt"]], [25, ["Rye", "Salt", "Hot Kitchen", "Whole Grain"]],
    [30, ["Rye", "Salt", "Hot Kitchen", "Whole Grain", "Neglect"]],
    [40, ["Rye", "Salt", "Hot Kitchen", "Whole Grain", "Neglect", "Contamination"]],
  ] as const;
  let previous: readonly string[] = [];
  for (const [shelf, trials] of milestones) {
    faceCrock(shelf);
    expect(unlockedTrials(state)).toEqual(previous);
    step(state, 0.1);
    expect(state.bestShelf).toBe(shelf);
    expect(unlockedTrials(state)).toEqual(trials);
    previous = trials;
  }
  expect(isShown(state, "Trials")).toBe(true);
  state.fridge = newFridge();
  expect(mayBake(state)).toBe(false);
  expect(unlockedTrials(state)).toEqual(previous);
});
