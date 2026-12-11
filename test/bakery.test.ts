import { expect, test } from "vitest";
import { bake, quoteBake } from "../src/core/bake";
import { bakeryDailyFactor, bakeryFactor, bakeryFlavorFactor, bakeryJobFactor, bakeryKeepsakeSlots, bakeryMotherFactor, bakerySlotLimit, loafBonuses, moveLoaf, recogniseArrangements, sellLoaf } from "../src/core/bakery";
import { BAKERY_ARRANGEMENTS, LOAF_KINDS, TRIAL_LOAVES, VALUE_CAP, type LoafKind, type Trial } from "../src/core/data";
import { newGame, type GameState } from "../src/core/state";
import { deserialise, serialise } from "../src/core/save";
import { proposedSquad, runFridgeTick, crockMother } from "../src/core/fridge";
import { feed } from "../src/core/actions";
import { runJobsTick } from "../src/core/jobs";
import { observeTime } from "../src/core/away";
import { discoverStrain, moveStrain } from "../src/core/strains";

function ready() {
  const state = newGame(19);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.fridge.shelf = 11;
  state.fridge.bankedMother = 30;
  state.bestShelf = 100;
  return state;
}

function placed(entries: [number, LoafKind, number?][]): GameState {
  const state = newGame(3);
  state.bestShelf = 100;
  state.permanent.bakes = 40;
  state.permanent.bakeryWindow = entries.map(([slot, kind, size], index) => ({ slot, loaf: { id: index + 1, kind, size: size ?? 10, motherClaimed: 100 } }));
  return state;
}

test("bakery: loaf kind and size come from the batch", () => {
  const state = ready();
  expect(quoteBake(state)).toEqual({ id: 1, kind: "Boule", size: 10, motherClaimed: 30 });
  for (const [trial, kind] of Object.entries(TRIAL_LOAVES)) {
    state.activeTrial = trial as Trial;
    state.trialClass = trial as Trial;
    const result = bake(state)!;
    expect(result.loaf).toEqual({ id: 1, kind, size: 10, motherClaimed: 30 });
    expect(result.next.activeTrial).toBeNull();
    expect(result.next.permanent.loaves).toEqual([result.loaf]);
    expect(result.next.permanent.bakeryWindow).toEqual([]);
  }
});

test("bakery: variety and full rows", () => {
  const pair = placed([[0, "Boule", 20], [1, "Miche", 30], [7, "Boule", 40]]);
  expect(loafBonuses(pair)).toEqual([{ id: 1, kind: "Boule", percent: 4 }, { id: 2, kind: "Miche", percent: 7 }, { id: 3, kind: "Boule", percent: 6 }]);
  expect(bakeryFactor(pair, "growth")).toBe(1.1);
  const cross = placed([...Array.from({ length: 6 }, (_, x) => [x, "Boule", 100] as [number, LoafKind, number]), ...Array.from({ length: 5 }, (_, y) => [(y + 1) * 6, "Boule", 100] as [number, LoafKind, number])]);
  expect(loafBonuses(cross)[0]!.percent).toBe(15.625);
  expect(loafBonuses(cross)[1]!.percent).toBe(12.5);
  pair.permanent.arrangements.push("The Chessboard", "The Shop Window");
  pair.permanent.breadLineKind = "Boule";
  pair.permanent.arrangements.push("The Bread Line");
  expect(loafBonuses(pair)).toEqual([{ id: 1, kind: "Boule", percent: 18 }, { id: 2, kind: "Miche", percent: 16.5 }, { id: 3, kind: "Boule", percent: 24 }]);
});

test("bakery: each arrangement is recognised", () => {
  const cases: [typeof BAKERY_ARRANGEMENTS[number], [number, LoafKind, number?][]][] = [
    ["The Market Stall", [0, 1, 6, 7, 12, 13].map((slot, i) => [slot, LOAF_KINDS[i]!])],
    ["The Market Stall", [0, 1, 2, 6, 7, 8].map((slot, i) => [slot, LOAF_KINDS[i]!])],
    ["The Bread Line", Array.from({ length: 6 }, (_, i) => [i, "Miche"])],
    ["The Bread Line", Array.from({ length: 6 }, (_, i) => [i * 6, "Pretzel"])],
    ["The Wreath", [0, 1, 2, 6, 8, 12, 13, 14].map(slot => [slot, "Boule"])],
    ["The Corner Shop", [0, 5, 30, 35].map((slot, i) => [slot, LOAF_KINDS[i]!])],
    ["The Chessboard", Array.from({ length: 16 }, (_, i) => [Math.floor(i / 4) * 6 + i % 4 + 7, (Math.floor(i / 4) + i % 4) % 2 ? "Miche" : "Boule"])],
    ["The Tower", Array.from({ length: 6 }, (_, i) => [i * 6 + 3, "Boule", 10 + i])],
    ["The Sampler", LOAF_KINDS.map((kind, i) => [i, kind])],
    ["The Shop Window", Array.from({ length: 36 }, (_, i) => [i, "Boule"])],
  ];
  for (const [name, entries] of cases) {
    const state = placed(entries);
    expect(recogniseArrangements(state)).toContain(name);
    expect(recogniseArrangements(state)).toEqual([]);
    state.permanent.bakeryWindow = [];
    expect(recogniseArrangements(state)).toEqual([]);
    expect(state.permanent.arrangements).toContain(name);
    expect(deserialise(serialise(state))).toEqual({ ok: true, state });
  }
  const invalid = placed(Array.from({ length: 6 }, (_, i) => [i * 6, "Boule", i === 5 ? 14 : 10 + i]));
  expect(recogniseArrangements(invalid)).not.toContain("The Tower");
  const filledCenter = placed([0, 1, 2, 6, 7, 8, 12, 13, 14].map(slot => [slot, "Boule"]));
  expect(recogniseArrangements(filledCenter)).not.toContain("The Wreath");
  const lines = placed([...Array.from({ length: 6 }, (_, i) => [i, "Boule"] as [number, LoafKind]), ...Array.from({ length: 6 }, (_, i) => [i + 6, "Miche"] as [number, LoafKind])]);
  recogniseArrangements(lines);
  expect(lines.permanent.breadLineKind).toBe("Boule");
  lines.permanent.bakeryWindow = lines.permanent.bakeryWindow.filter(entry => entry.slot >= 6);
  recogniseArrangements(lines);
  expect(lines.permanent.breadLineKind).toBe("Boule");
});

test("bakery: a full rack sells the smallest loaf", () => {
  for (const fullWindow of [false, true]) {
    const state = ready();
    state.permanent.bakes = 336;
    state.permanent.loaves = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, kind: "Boule" as const, size: i < 2 ? 10 : 20, motherClaimed: i === 0 ? 80 : 20 }));
    if (fullWindow) state.permanent.bakeryWindow = Array.from({ length: 36 }, (_, slot) => ({ slot, loaf: { id: slot + 301, kind: "Boule", size: 10, motherClaimed: 500 } }));
    const result = bake(state)!;
    expect(result.sale).toEqual({ loaf: state.permanent.loaves[0], refund: 8 });
    expect(result.next.permanent.mother).toBe(38);
    expect(result.next.permanent.loaves).toHaveLength(300);
    expect(result.next.permanent.loaves[0]!.id).toBe(2);
    expect(result.next.permanent.loaves[299]!.id).toBe(337);
    expect(result.next.permanent.bakeryWindow).toEqual(state.permanent.bakeryWindow);
  }
  const state = ready();
  state.permanent.bakes = 300;
  state.permanent.loaves = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, kind: "Boule", size: 20, motherClaimed: 1 }));
  expect(bake(state)!.sale).toEqual({ loaf: quoteBake(state), refund: 3 });
});

test("bakery: moves and sales use stable IDs and unlocked slots", () => {
  const state = ready();
  state.permanent.bakes = 1;
  state.permanent.loaves = [{ id: 1, kind: "Miche", size: 20, motherClaimed: 80 }];
  expect(bakerySlotLimit(newGame(1))).toBe(6);
  expect(bakerySlotLimit(state)).toBe(7);
  expect(moveLoaf(state, 1, 7)).toBe(false);
  expect(moveLoaf(state, 1, 6)).toBe(true);
  expect(moveLoaf(state, 1, 6)).toBe(false);
  expect(moveLoaf(state, 1, 5)).toBe(true);
  expect(moveLoaf(state, 1, null)).toBe(true);
  expect(moveLoaf(state, 1, 0)).toBe(true);
  state.permanent.mother = VALUE_CAP;
  expect(sellLoaf(state, 1)).toEqual({ loaf: { id: 1, kind: "Miche", size: 20, motherClaimed: 80 }, refund: 8 });
  expect(state.permanent.mother).toBe(VALUE_CAP);
  expect(sellLoaf(state, 1)).toBeNull();
  expect(moveLoaf(state, 999, 0)).toBe(false);
});

test("bakery: returning loaves restores rack order and oldest tie sales", () => {
  const state = ready();
  state.permanent.bakes = 300;
  state.permanent.loaves = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, kind: "Boule", size: 10, motherClaimed: 10 }));
  expect(moveLoaf(state, 1, 0)).toBe(true);
  expect(moveLoaf(state, 1, null)).toBe(true);
  expect(state.permanent.loaves.map(loaf => loaf.id)).toEqual(Array.from({ length: 300 }, (_, i) => i + 1));
  expect(bake(state)!.sale?.loaf.id).toBe(1);
  expect(moveLoaf(state, 1, 0)).toBe(true);
  state.permanent.loaves.push({ id: 301, kind: "Boule", size: 10, motherClaimed: 10 });
  expect(moveLoaf(state, 1, null)).toBe(false);
  expect(state.permanent.bakeryWindow[0]!.loaf.id).toBe(1);
});

test("bakery: rewards and loaf sources reach production, guards, Flavor and keepsakes", () => {
  const plain = newGame(4);
  plain.cells = 100;
  plain.housing = 200;
  plain.flourCap = 10000;
  plain.resources.flour = 100;
  plain.resources.sugar = 100;
  plain.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  plain.jobs = { miller: 1, enzymer: 1, ponderer: 1, fermenter: 1, sourer: 1 };
  plain.guardTarget = 1;
  const enhanced = structuredClone(plain);
  enhanced.permanent.bakes = 40;
  enhanced.permanent.bakeryWindow = LOAF_KINDS.map((kind, index) => ({ slot: [0, 2, 4, 13, 15, 24, 26][index]!, loaf: { id: index + 1, kind, size: 100, motherClaimed: 100 } }));
  enhanced.permanent.arrangements = [...BAKERY_ARRANGEMENTS].filter(name => name !== "The Bread Line" && name !== "The Chessboard" && name !== "The Shop Window");
  expect(bakeryJobFactor(enhanced)).toBe(1.2);
  expect(bakeryMotherFactor(enhanced)).toBe(1.1);
  expect(bakeryFlavorFactor(enhanced)).toBe(2);
  expect(bakeryDailyFactor(enhanced)).toBe(2);
  expect(bakeryKeepsakeSlots(enhanced)).toBe(1);
  const before = structuredClone(plain);
  runJobsTick(plain, 2);
  runJobsTick(enhanced, 2);
  expect(enhanced.resources.murmurs).toBeCloseTo(plain.resources.murmurs * 1.2 * 1.1, 12);
  expect(enhanced.resources.rise).toBeCloseTo(plain.resources.rise * 1.2 * 1.1, 12);
  expect(enhanced.resources.tang).toBeCloseTo(plain.resources.tang * 1.2, 12);
  expect(enhanced.cells).toBeGreaterThan(plain.cells);
  const feedPlain = structuredClone(before);
  const feedEnhanced = structuredClone(before);
  feedEnhanced.permanent = structuredClone(enhanced.permanent);
  expect(feed(feedPlain, 1000)).toBe(true);
  expect(feed(feedEnhanced, 1000)).toBe(true);
  expect(feedEnhanced.resources.flour - 100).toBeCloseTo((feedPlain.resources.flour - 100) * 1.1, 12);
  expect(proposedSquad(enhanced).attack).toBeCloseTo(proposedSquad(plain).attack * 1.1 * 1.2, 12);
  expect(proposedSquad(enhanced).maxHp).toBeCloseTo(proposedSquad(plain).maxHp * 1.1, 12);
  const away = newGame(3);
  away.permanent.arrangements.push("The Wreath");
  away.lastSeenMs = 1000;
  expect(observeTime(away, 61000)!.flavorMade).toBe(2);
  const battle = ready();
  battle.fridge.shelf = 11;
  battle.fridge.jar = 10;
  battle.fridge.moldHp = 1;
  battle.fridge.bankedMother = 0;
  battle.guardTarget = 10;
  battle.permanent.arrangements.push("The Tower");
  runFridgeTick(battle);
  expect(battle.fridge.bankedMother).toBe(crockMother(11) * 1.1);
  const strain = discoverStrain(enhanced, 5)!.strain;
  expect(moveStrain(enhanced, strain.id, "keepsake")).toBe(true);
  expect(enhanced.permanent.keepsakeStrains).toEqual([strain]);
});

test("bakery: flour and sugar sources multiply job output and respect caps", () => {
  for (const [job, kind, resource, expected] of [["miller", "Pumpernickel", "flour", 0.1056], ["enzymer", "Miche", "sugar", 0.132]] as const) {
    const state = placed([[0, kind, 100]]);
    state.cells = 1;
    state.jobs[job] = 1;
    state.research.push("Diastase");
    state.resources.flour = job === "enzymer" ? 100 : 0;
    state.permanent.arrangements.push("The Sampler");
    runJobsTick(state, 2);
    expect(state.resources[resource]).toBeCloseTo(expected, 12);
    state.flourCap = 0.01;
    state.resources.flour = 0.01;
    state.resources.sugar = 0.01;
    runJobsTick(state, 2);
    expect(state.resources[resource]).toBe(0.01);
  }
});

test("bakery: bake keeps placements and arrangement rewards without sharing objects", () => {
  const state = ready();
  state.permanent.bakes = 40;
  state.permanent.arrangements.push("The Bread Line", "The Wreath");
  state.permanent.breadLineKind = "Miche";
  state.permanent.bakeryWindow = [{ slot: 35, loaf: { id: 1, kind: "Miche", size: 20, motherClaimed: 8 } }];
  const next = bake(state)!.next;
  expect(next.permanent.bakeryWindow).toEqual(state.permanent.bakeryWindow);
  expect(next.permanent.arrangements).toEqual(state.permanent.arrangements);
  expect(next.permanent.breadLineKind).toBe("Miche");
  expect(next.permanent.bakeryWindow[0]).not.toBe(state.permanent.bakeryWindow[0]);
  expect(next.permanent.bakeryWindow[0]!.loaf).not.toBe(state.permanent.bakeryWindow[0]!.loaf);
  expect(next.permanent.arrangements).not.toBe(state.permanent.arrangements);
});
