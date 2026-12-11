import { canAfford, costOf } from "./cost";
import { HERITAGE, HERITAGE_COST_FACTOR, RESEARCH, RESEARCH_NAMES, VALUE_CAP, type HeritageName, type ResearchName } from "./data";
import { assertPlayableState, type GameState } from "./state";
import { updateMilestones } from "./milestones";

export function heritageUnlocked(state: GameState, name: HeritageName): boolean {
  const requirement = HERITAGE[name].requires;
  if (!requirement) return true;
  const { permanent } = state;
  return permanent.bakes >= (requirement.bakes ?? 0) && state.bestShelf >= (requirement.shelf ?? 0)
    && (!requirement.away || permanent.hasReturnedFromAway) && (!requirement.strain || permanent.discoveredStrain);
}

export function heritageCost(state: GameState, name: HeritageName): number | null {
  const definition = HERITAGE[name];
  if (definition.max !== undefined && state.permanent.heritage[name] >= definition.max) return null;
  return costOf(definition.base, HERITAGE_COST_FACTOR, state.permanent.heritage[name]);
}

export function buyHeritage(state: GameState, name: HeritageName): boolean {
  assertPlayableState(state);
  if (!Object.hasOwn(HERITAGE, name) || !heritageUnlocked(state, name)) return false;
  const cost = heritageCost(state, name);
  if (cost === null || !canAfford(state.permanent.mother, cost)) return false;
  state.permanent.mother -= cost;
  state.permanent.heritage[name] += 1;
  updateMilestones(state, ["heritage"]);
  return true;
}

export function heritageBonus(state: GameState, name: Exclude<HeritageName, "Thrift">): number {
  return Math.min(VALUE_CAP, state.permanent.heritage[name] * HERITAGE[name].effect);
}

export function thriftDiscount(state: GameState): number {
  return HERITAGE.Thrift.effect ** state.permanent.heritage.Thrift;
}

export function retainedResearch(state: GameState, selection: readonly ResearchName[]): ResearchName[] | null {
  const picks = new Set<string>(selection);
  if (picks.size !== selection.length || picks.size > heritageBonus(state, "Memory")) return null;
  const ordered = RESEARCH_NAMES.filter(name => picks.has(name));
  if (ordered.length !== picks.size) return null;
  for (const name of ordered) {
    const { requires } = RESEARCH[name];
    if (!state.research.includes(name) || (requires !== null && !picks.has(requires))) return null;
  }
  return ordered;
}
