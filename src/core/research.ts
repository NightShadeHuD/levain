import { canAfford, costOf } from "./cost";
import { doctrineFactor } from "./doctrine";
import { BUILDINGS, RESEARCH, RESEARCH_MULTIPLIERS, RESEARCH_NAMES, TREATISE_BASE, TREATISE_FACTOR, TREATISE_OUTPUT, VALUE_CAP, type ResearchName } from "./data";
import { assertPlayableState, type GameState } from "./state";
import { recordResearchReveal } from "./reveal";
import { updateMilestones } from "./milestones";

export function hasResearch(state: GameState, name: string): boolean {
  return state.research.includes(name);
}

export function researchMultiplier(state: GameState, name: keyof typeof RESEARCH_MULTIPLIERS): number {
  return hasResearch(state, name) ? RESEARCH_MULTIPLIERS[name] : 1;
}

export function researchCost(state: GameState, name: ResearchName) {
  const { cost } = RESEARCH[name];
  return { resource: cost.resource, amount: cost.amount * doctrineFactor(state, "researchCost") };
}

export function buyResearch(state: GameState, name: ResearchName): boolean {
  assertPlayableState(state);
  if (!Object.hasOwn(RESEARCH, name) || hasResearch(state, name)) return false;
  const { requires } = RESEARCH[name];
  const cost = researchCost(state, name);
  if (requires && !hasResearch(state, requires)) return false;
  if (!canAfford(state.resources[cost.resource], cost.amount)) return false;

  state.resources[cost.resource] -= cost.amount;
  state.research.push(name);
  recordResearchReveal(state, name);
  updateMilestones(state, ["research"]);
  if (name === "Banneton") {
    const extra = BUILDINGS.Pantry.effect.value * state.buildings.Pantry * (researchMultiplier(state, name) - 1);
    state.flourCap = Math.min(VALUE_CAP, state.flourCap + extra);
  }
  return true;
}

export function treatisesUnlocked(state: GameState): boolean {
  return RESEARCH_NAMES.every(name => hasResearch(state, name));
}

export function treatiseCost(state: GameState): number | null {
  return costOf(TREATISE_BASE, TREATISE_FACTOR, state.treatises);
}

export function treatiseMultiplier(state: GameState): number {
  return Math.min(VALUE_CAP, TREATISE_OUTPUT ** state.treatises);
}

export function buyTreatise(state: GameState): boolean {
  assertPlayableState(state);
  if (!treatisesUnlocked(state)) return false;
  const price = treatiseCost(state);
  if (price === null || !canAfford(state.resources.murmurs, price)) return false;
  state.resources.murmurs -= price;
  state.treatises += 1;
  return true;
}
