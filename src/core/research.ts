import { canAfford } from "./cost";
import { BUILDINGS, RESEARCH, RESEARCH_MULTIPLIERS, VALUE_CAP, type ResearchName } from "./data";
import { assertPlayableState, type GameState } from "./state";

export function hasResearch(state: GameState, name: string): boolean {
  return state.research.includes(name);
}

export function researchMultiplier(state: GameState, name: keyof typeof RESEARCH_MULTIPLIERS): number {
  return hasResearch(state, name) ? RESEARCH_MULTIPLIERS[name] : 1;
}

export function buyResearch(state: GameState, name: ResearchName): boolean {
  assertPlayableState(state);
  if (!Object.hasOwn(RESEARCH, name) || hasResearch(state, name)) return false;
  const { requires, cost } = RESEARCH[name];
  if (requires && !hasResearch(state, requires)) return false;
  if (!canAfford(state.resources[cost.resource], cost.amount)) return false;

  state.resources[cost.resource] -= cost.amount;
  state.research.push(name);
  if (name === "Banneton") {
    const extra = BUILDINGS.Pantry.effect.value * state.buildings.Pantry * (researchMultiplier(state, name) - 1);
    state.flourCap = Math.min(VALUE_CAP, state.flourCap + extra);
  }
  return true;
}
