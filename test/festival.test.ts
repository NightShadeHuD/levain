import { expect, test } from "vitest";
import { bake } from "../src/core/bake";
import { moveLoaf, recogniseArrangements, setFestivalMode } from "../src/core/bakery";
import {
  BAKERY_ARRANGEMENTS, FESTIVAL_MOLD_HP_FACTOR, FESTIVAL_MOTHER_FACTOR, MAX_FRIDGE_SHELF,
  MOLD_BASE_HP, MOLD_HP_FACTOR, VALUE_CAP,
} from "../src/core/data";
import { crockMother, encounterStats, moldStats, runFridgeTick, startForay } from "../src/core/fridge";
import { deserialise, serialise } from "../src/core/save";
import { assertPlayableState, newGame } from "../src/core/state";
import { step } from "../src/core/step";

function readyForFridge() {
  const state = newGame(26);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Scoring", "Cartography");
  state.guardTarget = 5;
  return state;
}

test("ending: all arrangements start the Festival", () => {
  const state = newGame(1);
  state.bestShelf = 100;
  state.permanent.bakes = 40;
  state.permanent.arrangements = BAKERY_ARRANGEMENTS.filter(name => name !== "The Shop Window");
  state.permanent.bakeryWindow = Array.from({ length: 35 }, (_, slot) => ({
    slot,
    loaf: { id: slot + 1, kind: "Boule", size: 10, motherClaimed: 100 },
  }));
  state.permanent.loaves = [{ id: 36, kind: "Boule", size: 10, motherClaimed: 100 }];

  recogniseArrangements(state);
  expect(state.permanent.festivalStarted).toBe(false);
  expect(state.permanent.festivalMode).toBe(false);
  expect(state.milestones.pages).not.toContain("harvest-festival");

  expect(moveLoaf(state, 36, 35)).toBe(true);
  expect(state.permanent.arrangements).toHaveLength(BAKERY_ARRANGEMENTS.length);
  expect(state.permanent.festivalStarted).toBe(true);
  expect(state.permanent.festivalMode).toBe(true);
  expect(state.milestones.pages).toContain("harvest-festival");
});

test("festival: shelves scale by 1.36 and Mother doubles", () => {
  expect(moldStats(10, 1, false).hp).toBeCloseTo(MOLD_BASE_HP * MOLD_HP_FACTOR ** 9, 6);
  expect(moldStats(10, 1, true).hp).toBeCloseTo(MOLD_BASE_HP * FESTIVAL_MOLD_HP_FACTOR ** 9, 6);
  expect(moldStats(10, 1, true).hp).toBeGreaterThan(moldStats(10, 1, false).hp);

  expect(crockMother(10, false)).toBe(6);
  expect(crockMother(10, true)).toBe(6 * FESTIVAL_MOTHER_FACTOR);
  expect(crockMother(50, true)).toBe(crockMother(50, false) * FESTIVAL_MOTHER_FACTOR);

  const state = readyForFridge();
  state.permanent.festivalStarted = true;
  state.permanent.festivalMode = true;
  state.fridge.shelf = 10;
  state.fridge.jar = 10;
  state.fridge.moldHp = 0.1;
  state.fridge.squad = { guards: 5, attack: 100, hp: 1000, maxHp: 1000 };
  expect(encounterStats(state).hp).toBeCloseTo(moldStats(10, 10, true).hp, 6);

  runFridgeTick(state);
  expect(state.fridge.bankedMother).toBe(crockMother(10, true));
  expect(state.fridge.shelf).toBe(11);
  expect(state.fridge.jar).toBe(1);
  expect(state.fridge.moldHp).toBeCloseTo(MOLD_BASE_HP * FESTIVAL_MOLD_HP_FACTOR ** 10, 6);

  state.bestShelf = 10;
  state.resources.crackers = 100;
  expect(startForay(state, 10)).toBe(true);
  expect(state.fridge.foray?.moldHp).toBeCloseTo(moldStats(10, 1, true).hp, 6);
});

test("festival: back wall holds at shelf 2,000 and festival flags persist across bake and toggle", () => {
  const wallMold = moldStats(MAX_FRIDGE_SHELF, 10, true);
  expect(Number.isFinite(wallMold.hp)).toBe(true);
  expect(wallMold.hp).toBeLessThanOrEqual(VALUE_CAP);
  expect(moldStats(2500, 10, true).hp).toBe(VALUE_CAP);
  const wallMother = crockMother(MAX_FRIDGE_SHELF, true);
  expect(Number.isFinite(wallMother)).toBe(true);
  expect(wallMother).toBe(crockMother(MAX_FRIDGE_SHELF, false) * FESTIVAL_MOTHER_FACTOR);
  expect(crockMother(10_000, true)).toBe(VALUE_CAP);

  const backWall = readyForFridge();
  backWall.permanent.festivalStarted = true;
  backWall.permanent.festivalMode = true;
  backWall.fridge.shelf = MAX_FRIDGE_SHELF;
  backWall.fridge.jar = 10;
  backWall.fridge.moldHp = 0.1;
  backWall.fridge.squad = { guards: 5, attack: 100, hp: 1000, maxHp: 1000 };
  runFridgeTick(backWall);
  expect(backWall.fridge.shelf).toBe(MAX_FRIDGE_SHELF);
  expect(backWall.fridge.jar).toBe(10);
  expect(backWall.fridge.moldHp).toBe(0);
  expect(backWall.fridge.squad).toBeNull();
  step(backWall, 1);
  expect(backWall.fridge.shelf).toBe(MAX_FRIDGE_SHELF);
  expect(backWall.fridge.moldHp).toBe(0);

  const locked = readyForFridge();
  expect(setFestivalMode(locked, true)).toBe(false);
  expect(locked.permanent.festivalMode).toBe(false);

  const state = readyForFridge();
  state.permanent.festivalStarted = true;
  state.permanent.festivalMode = true;
  state.bestShelf = 10;
  state.fridge.shelf = 10;
  state.fridge.moldHp = moldStats(10, 1, true).hp;
  state.resources.crackers = 100;
  expect(startForay(state, 9)).toBe(true);

  expect(setFestivalMode(state, false)).toBe(true);
  expect(state.permanent.festivalMode).toBe(false);
  expect(state.fridge.moldHp).toBeCloseTo(moldStats(10, 1, false).hp, 6);
  expect(state.fridge.foray?.moldHp).toBeCloseTo(moldStats(9, 1, false).hp, 6);
  expect(deserialise(serialise(state))).toEqual({ ok: true, state });

  expect(setFestivalMode(state, true)).toBe(true);
  expect(state.permanent.festivalMode).toBe(true);

  state.fridge.shelf = 11;
  state.fridge.jar = 1;
  state.fridge.moldHp = moldStats(11, 1, true).hp;
  state.fridge.foray = null;
  state.fridge.squad = null;
  state.fridge.bankedMother = 30;
  const baked = bake(state)!;
  expect(baked.next.permanent.festivalStarted).toBe(true);
  expect(baked.next.permanent.festivalMode).toBe(true);

  expect(setFestivalMode(baked.next, false)).toBe(true);
  baked.next.fridge.shelf = 11;
  baked.next.fridge.moldHp = moldStats(11, 1, false).hp;
  const bakedOff = bake(baked.next)!;
  expect(bakedOff.next.permanent.festivalStarted).toBe(true);
  expect(bakedOff.next.permanent.festivalMode).toBe(false);

  const corrupt = newGame(1);
  corrupt.permanent.festivalMode = true;
  expect(() => assertPlayableState(corrupt)).toThrow();
});

test("festival: toggling festival off then on restores proportional festival HP on main jar and foray", () => {
  const state = readyForFridge();
  state.permanent.festivalStarted = true;
  state.permanent.festivalMode = true;
  state.bestShelf = 50;
  state.fridge.shelf = 50;
  state.fridge.jar = 10;
  state.fridge.moldHp = encounterStats(state).hp;
  state.resources.crackers = 1000;
  expect(startForay(state, 40)).toBe(true);

  const fullMainFestival = encounterStats(state).hp;
  const fullForayFestival = moldStats(40, 1, true).hp;
  expect(state.fridge.moldHp).toBeCloseTo(fullMainFestival, 6);
  expect(state.fridge.foray?.moldHp).toBeCloseTo(fullForayFestival, 6);

  expect(setFestivalMode(state, false)).toBe(true);
  expect(state.fridge.moldHp).toBeCloseTo(moldStats(50, 10, false).hp, 6);
  expect(state.fridge.foray?.moldHp).toBeCloseTo(moldStats(40, 1, false).hp, 6);

  expect(setFestivalMode(state, true)).toBe(true);
  expect(state.fridge.moldHp).toBeCloseTo(fullMainFestival, 6);
  expect(state.fridge.foray?.moldHp).toBeCloseTo(fullForayFestival, 6);

  // Partial damage also scales proportionally when toggled off then on, never discounting Festival HP.
  state.fridge.moldHp = moldStats(50, 10, false).hp * 0.5;
  state.permanent.festivalMode = false;
  expect(setFestivalMode(state, true)).toBe(true);
  expect(state.fridge.moldHp).toBeCloseTo(fullMainFestival * 0.5, 6);
});
