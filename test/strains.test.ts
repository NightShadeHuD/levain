import { expect, test } from "vitest";
import { feed } from "../src/core/actions";
import { bake } from "../src/core/bake";
import { encounterStats, moldStats } from "../src/core/fridge";
import { assign } from "../src/core/jobs";
import { deserialise, serialise } from "../src/core/save";
import { newGame, type Strain } from "../src/core/state";
import { createStrain, discoverStrain, moveStrain, rerollStrain, scrapStrain, strainFactor, strainRerollCost, tierOdds } from "../src/core/strains";
import { step } from "../src/core/step";

function ready(shelf: number, seed = 1) {
  const state = newGame(seed);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.fridge.shelf = shelf;
  state.bestShelf = shelf - 1;
  state.permanent.heritage.Lineage = 1;
  return state;
}

function common(id: number): Strain {
  return { id, tier: "Common", name: "the Common Rye of Grandmother Ilse", bonuses: [{ kind: "flour", percent: 5 }], rerolls: 0 };
}

test("strains: tiers and bonuses follow the table", () => {
  expect(Object.values(tierOdds(5))).toEqual([60, 25, 10, 4, 1]);
  expect(Object.values(tierOdds(9))).toEqual([60, 25, 10, 4, 1]);
  expect(Object.values(tierOdds(10))).toEqual([59, 25, 10, 5, 1]);
  expect(Object.values(tierOdds(205))).toEqual([20, 25, 10, 44, 1]);
  expect(Object.values(tierOdds(2000))).toEqual([20, 25, 10, 44, 1]);
  const state = newGame(56);
  const copy = structuredClone(state);
  const seen = new Set<string>();
  const bounds = { Common: [1, 2, 5], Hearty: [2, 4, 8], Robust: [3, 7, 12], Ancient: [4, 10, 18], Legendary: [5, 15, 25] };
  for (let id = 1; id <= 500; id += 1) {
    const strain = createStrain(state, 5)!;
    expect(strain).toEqual(createStrain(copy, 5));
    const [rank, low, high] = bounds[strain.tier];
    expect(strain.id).toBe(id);
    expect(strain.bonuses).toHaveLength(rank!);
    expect(new Set(strain.bonuses.map(roll => roll.kind)).size).toBe(rank);
    for (const { percent } of strain.bonuses) {
      expect(Number.isInteger(percent)).toBe(true);
      expect(percent).toBeGreaterThanOrEqual(low!);
      expect(percent).toBeLessThanOrEqual(high!);
    }
    seen.add(strain.tier);
  }
  expect(seen.size).toBe(5);
  expect(state.rng).toEqual(copy.rng);
});

test("fridge: every 5th Crock is a Monarch and drops a strain", () => {
  const state = ready(4);
  state.fridge.jar = 10;
  state.fridge.moldHp = 0.1;
  expect(assign(state, "guard", 5)).toBe(true);
  const rng = state.rng.state;
  step(state, 0.1);
  expect(state.permanent.strainShelf).toEqual([]);
  expect(state.rng.state).toBe(rng);
  state.fridge.jar = 10;
  state.fridge.moldHp = 0.1;
  expect(moldStats(5, 10).kind).toBe("Monarch");
  step(state, 0.1);
  expect(state.permanent.strainShelf).toHaveLength(1);
  expect(state.permanent.discoveredStrain).toBe(true);
  expect(state.revealed).toContain("Strains");
  step(state, 0.1);
  expect(state.permanent.strainShelf).toHaveLength(1);
});

test("fridge: a grudge Monarch is stronger and drops a higher tier", () => {
  const state = ready(5);
  const base = moldStats(5, 10).hp;
  Object.assign(state.fridge, { jar: 10, moldHp: base - 100 });
  state.fridge.squad = { guards: 1, attack: 10, maxHp: 10, hp: 1 };
  step(state, 0.1);
  const stronger = encounterStats(state).hp;
  expect(stronger).toBeCloseTo(base * 1.1, 9);
  expect(state.fridge.moldHp).toBeCloseTo(stronger - 101, 9);
  expect(state.permanent.monarchGrudges[0]).toBe(true);
  const reload = deserialise(serialise(state));
  if (!reload.ok) throw Error(reload.problem);
  expect(encounterStats(reload.state).hp).toBe(stronger);

  const ungrudged = createStrain(structuredClone(state), 5)!;
  Object.assign(state.fridge, { moldHp: 0.1, restTicks: 0 });
  expect(assign(state, "guard", 5)).toBe(true);
  step(state, 0.1);
  const tier = state.permanent.strainShelf[0]!.tier;
  const order = ["Common", "Hearty", "Robust", "Ancient", "Legendary"];
  expect(tier).toBe(order[Math.min(4, order.indexOf(ungrudged.tier) + 1)]);
  expect(state.permanent.monarchGrudges[0]).toBe(false);
});

test("strains: active apply, active and keepsakes survive", () => {
  const state = ready(11);
  state.permanent.discoveredStrain = true;
  state.permanent.nextStrainId = 5;
  state.permanent.strainShelf = [common(1), common(2), common(3), common(4)];
  expect(moveStrain(state, 1, "active")).toBe(true);
  expect(moveStrain(state, 2, "active")).toBe(true);
  expect(moveStrain(state, 3, "active")).toBe(false);
  expect(moveStrain(state, 3, "keepsake")).toBe(true);
  expect(moveStrain(state, 4, "keepsake")).toBe(false);
  expect(strainFactor(state, "flour")).toBe(1.1);
  expect(feed(state, 100)).toBe(true);
  expect(state.resources.flour).toBe(5.5);
  const result = bake(state)!;
  expect(result.next.permanent.activeStrains.map(strain => strain.id)).toEqual([1, 2]);
  expect(result.next.permanent.keepsakeStrains.map(strain => strain.id)).toEqual([3]);
  expect(result.next.permanent.strainShelf).toEqual([]);
  expect(result.next.permanent.spores).toBe(1);
  expect(state.permanent.strainShelf.map(strain => strain.id)).toEqual([4]);
});

test("strains: reroll cost doubles", () => {
  const state = ready(11);
  const strain = common(1);
  state.permanent.strainShelf = [strain];
  state.permanent.nextStrainId = 2;
  state.permanent.spores = 29;
  const original = structuredClone(state);
  expect(rerollStrain(state, 1, 1)).toBe(false);
  expect(state).toEqual(original);
  expect(strainRerollCost(strain)).toBe(10);
  expect(rerollStrain(state, 1, 0)).toBe(true);
  expect(strain.bonuses[0]?.kind).not.toBe("flour");
  expect(strainRerollCost(strain)).toBe(20);
  const saved = structuredClone(state);
  expect(rerollStrain(state, 1, 0)).toBe(false);
  expect(state).toEqual(saved);
  state.permanent.spores = 20;
  expect(rerollStrain(state, 1, 0)).toBe(true);
  expect(strainRerollCost(strain)).toBe(40);
  expect(state.permanent.spores).toBe(0);
  expect(scrapStrain(state, 1)).toBe(true);
  expect(state.permanent.spores).toBe(1);
  expect(scrapStrain(state, 1)).toBe(false);
});

test("strains: a drop onto a full shelf becomes spores", () => {
  const state = ready(11);
  state.permanent.strainShelf = Array.from({ length: 20 }, (_, index) => common(index + 1));
  state.permanent.nextStrainId = 21;
  const result = discoverStrain(state, 5, false)!;
  expect(result.strain.id).toBe(21);
  expect(result.spores).toBeGreaterThan(0);
  expect(state.permanent.spores).toBe(result.spores);
  expect(state.permanent.strainShelf.map(strain => strain.id)).toEqual(Array.from({ length: 20 }, (_, index) => index + 1));
});

test("strains: the shelf turns into spores at a bake", () => {
  const state = ready(11);
  state.permanent.spores = 9;
  state.permanent.strainShelf = [common(1), common(2)];
  state.permanent.nextStrainId = 3;
  const result = bake(state)!;
  expect(result.next.permanent.spores).toBe(11);
  expect(result.next.permanent.strainShelf).toEqual([]);
  expect(state.permanent.spores).toBe(9);
});
