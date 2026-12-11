import { costOf } from "./cost";
import {
  MAX_FRIDGE_SHELF, MONARCH_SHELF_INTERVAL, PERCENT_SCALE, STRAIN_BASE_ACTIVE_SLOTS, STRAIN_BONUS_KINDS,
  STRAIN_COMMON_MIN_ODDS, STRAIN_EXTRA_SLOT_BAKES, STRAIN_GRAINS, STRAIN_KEEPERS, STRAIN_REROLL_BASE_COST,
  STRAIN_REROLL_FACTOR, STRAIN_SHELF_LIMIT, STRAIN_TIER_NAMES, STRAIN_TIERS, type StrainBonusKind, type StrainTier,
} from "./data";
import { revealTab } from "./reveal";
import { updateMilestones } from "./milestones";
import { nextInt } from "./rng";
import type { GameState, Strain } from "./state";
import { bakeryKeepsakeSlots } from "./bakery";

export function tierOdds(shelf: number): Record<StrainTier, number> {
  const steps = Math.max(0, Math.floor(shelf / MONARCH_SHELF_INTERVAL) - 1);
  const moved = Math.min(steps, STRAIN_TIERS.Common.odds - STRAIN_COMMON_MIN_ODDS);
  return {
    Common: STRAIN_TIERS.Common.odds - moved,
    Hearty: STRAIN_TIERS.Hearty.odds,
    Robust: STRAIN_TIERS.Robust.odds,
    Ancient: STRAIN_TIERS.Ancient.odds + moved,
    Legendary: STRAIN_TIERS.Legendary.odds,
  };
}

function rollTier(state: GameState, shelf: number): StrainTier {
  const odds = tierOdds(shelf);
  let roll = nextInt(state.rng, 1, PERCENT_SCALE);
  for (const tier of STRAIN_TIER_NAMES) {
    roll -= odds[tier];
    if (roll <= 0) return tier;
  }
  throw new Error("Strain odds must add up to 100");
}

function pick<T>(state: GameState, pool: readonly T[]): T {
  return pool[nextInt(state.rng, 0, pool.length - 1)]!;
}

export function createStrain(state: GameState, shelf: number, grudge = false): Strain | null {
  const id = state.permanent.nextStrainId;
  if (!Number.isSafeInteger(shelf) || shelf < 1 || shelf > MAX_FRIDGE_SHELF) return null;
  if (!Number.isSafeInteger(id + 1) || id < 1) return null;
  const rolled = rollTier(state, shelf);
  const tierIndex = STRAIN_TIER_NAMES.indexOf(rolled);
  const tier = grudge ? STRAIN_TIER_NAMES[Math.min(tierIndex + 1, STRAIN_TIER_NAMES.length - 1)]! : rolled;
  const { rank, min, max } = STRAIN_TIERS[tier];
  const pool = [...STRAIN_BONUS_KINDS];
  const bonuses = Array.from({ length: rank }, () => {
    const kind = pool.splice(nextInt(state.rng, 0, pool.length - 1), 1)[0]!;
    return { kind, percent: nextInt(state.rng, min, max) };
  });
  const name = `the ${tier} ${pick(state, STRAIN_GRAINS)} of ${pick(state, STRAIN_KEEPERS)}`;
  state.permanent.nextStrainId = id + 1;
  return { id, tier, name, bonuses, rerolls: 0 };
}

export function strainSporeValue(tier: StrainTier): number {
  return STRAIN_TIERS[tier].rank;
}

function addSpores(state: GameState, strain: Strain): number {
  const spores = strainSporeValue(strain.tier);
  state.permanent.spores = Math.min(Number.MAX_SAFE_INTEGER, state.permanent.spores + spores);
  return spores;
}

export function discoverStrain(state: GameState, shelf: number, grudge = false) {
  const strain = createStrain(state, shelf, grudge);
  if (!strain) return null;
  state.permanent.discoveredStrain = true;
  updateMilestones(state, ["strains"]);
  revealTab(state, "Strains");
  const stash = state.permanent.strainShelf;
  if (stash.length >= STRAIN_SHELF_LIMIT) return { strain, spores: addSpores(state, strain) };
  stash.push(strain);
  return { strain, spores: 0 };
}

export function activeStrainLimit(bakes: number, contaminationWon = false): number {
  return STRAIN_BASE_ACTIVE_SLOTS + Number(bakes >= STRAIN_EXTRA_SLOT_BAKES) + Number(contaminationWon);
}

function locateStrain(state: GameState, id: number) {
  const { strainShelf, activeStrains, keepsakeStrains } = state.permanent;
  for (const list of [strainShelf, activeStrains, keepsakeStrains]) {
    const index = list.findIndex(strain => strain.id === id);
    if (index >= 0) return { list, index, strain: list[index]! };
  }
  return null;
}

export function moveStrain(state: GameState, id: number, destination: "shelf" | "active" | "keepsake"): boolean {
  const source = locateStrain(state, id);
  if (!source) return false;
  const { strainShelf, activeStrains, keepsakeStrains, heritage, bakes } = state.permanent;
  const slots = {
    shelf: { list: strainShelf, limit: STRAIN_SHELF_LIMIT },
    active: { list: activeStrains, limit: activeStrainLimit(bakes, state.permanent.trialsWon.includes("Contamination")) },
    keepsake: { list: keepsakeStrains, limit: heritage.Lineage + bakeryKeepsakeSlots(state) },
  };
  if (!Object.hasOwn(slots, destination)) return false;
  const target = slots[destination];
  if (source.list === target.list || target.list.length >= target.limit) return false;
  source.list.splice(source.index, 1);
  target.list.push(source.strain);
  return true;
}

export function scrapStrain(state: GameState, id: number): boolean {
  const source = locateStrain(state, id);
  if (!source) return false;
  source.list.splice(source.index, 1);
  addSpores(state, source.strain);
  return true;
}

export function strainRerollCost(strain: Strain): number | null {
  return costOf(STRAIN_REROLL_BASE_COST, STRAIN_REROLL_FACTOR, strain.rerolls);
}

export function rerollStrain(state: GameState, id: number, bonusIndex: number): boolean {
  const strain = locateStrain(state, id)?.strain;
  if (!strain || !Number.isSafeInteger(bonusIndex) || bonusIndex < 0 || bonusIndex >= strain.bonuses.length) return false;
  const cost = strainRerollCost(strain);
  if (cost === null || state.permanent.spores < cost) return false;
  const existing = new Set(strain.bonuses.map(bonus => bonus.kind));
  const pool = STRAIN_BONUS_KINDS.filter(kind => !existing.has(kind));
  const { min, max } = STRAIN_TIERS[strain.tier];
  state.permanent.spores -= cost;
  strain.bonuses[bonusIndex] = { kind: pick(state, pool), percent: nextInt(state.rng, min, max) };
  strain.rerolls += 1;
  return true;
}

export function strainFactor(state: GameState, kind: StrainBonusKind): number {
  let percent = 0;
  for (const strain of state.permanent.activeStrains) {
    const bonus = strain.bonuses.find(bonus => bonus.kind === kind);
    if (bonus) percent += bonus.percent;
  }
  return 1 + percent / PERCENT_SCALE;
}
