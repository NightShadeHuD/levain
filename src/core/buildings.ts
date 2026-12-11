import { canAfford, costOf } from "./cost";
import { BUILDINGS, VALUE_CAP, type BuildingDefinition, type BuildingName } from "./data";
import { thriftDiscount } from "./heritage";
import { hasResearch, researchMultiplier } from "./research";
import { assertPlayableState, type GameState } from "./state";
import { TRIAL_REWARDS } from "./data";

export function buildingPrices(state: GameState, name: BuildingName) {
  const building = BUILDINGS[name];
  const discount = thriftDiscount(state);
  return building.costs.map(({ resource, base }) => ({ resource, price: costOf(base * discount, building.factor, state.buildings[name]) }));
}

function purchase(state: GameState, name: BuildingName, limit: number): number {
  assertPlayableState(state);
  if (!Object.hasOwn(BUILDINGS, name)) return 0;
  if (state.activeTrial === "Rye" && (name === "Gluten Hall" || name === "Crumb Cathedral")) return 0;
  const building: BuildingDefinition = BUILDINGS[name];
  if (!hasResearch(state, building.research)) return 0;

  let bought = 0;
  while (bought !== limit && state.buildings[name] < Number.MAX_SAFE_INTEGER) {
    const resources = { ...state.resources };
    for (const { resource, price } of buildingPrices(state, name)) {
      if (price === null || !canAfford(resources[resource], price)) return bought;
      resources[resource] -= price;
    }

    state.resources = resources;
    state.buildings[name] += 1;
    bought += 1;
    if (building.effect.kind === "housing") {
      state.housing = Math.min(VALUE_CAP, state.housing + building.effect.value
        * (name === "Bubble" && state.permanent.trialsWon.includes("Rye") ? 1 + TRIAL_REWARDS.bubbleHousing : 1));
    }
    if (building.effect.kind === "flourCap") {
      const capacity = building.effect.value * researchMultiplier(state, "Banneton");
      state.flourCap = Math.min(VALUE_CAP, state.flourCap + capacity);
    }
  }
  return bought;
}

export function buy(state: GameState, name: BuildingName): boolean {
  return purchase(state, name, 1) === 1;
}

export function buyMax(state: GameState, name: BuildingName): number {
  return purchase(state, name, Number.MAX_SAFE_INTEGER);
}

export function warmSpotMultiplier(state: GameState): number {
  return Math.min(VALUE_CAP, BUILDINGS["Warm Spot"].effect.value ** state.buildings["Warm Spot"]);
}

export function guardBuildingHpMultiplier(state: GameState): number {
  return 1 + BUILDINGS["Acid Bastion"].effect.value * state.buildings["Acid Bastion"];
}
