import {
  AWAY_GAP_SECONDS, AWAY_SPEED, BASE_AWAY_SECONDS, COLD_PATIENCE_AWAY_SECONDS, MAX_AWAY_SECONDS,
  MILLISECONDS_PER_SECOND, RESOURCE_NAMES, SECONDS_PER_MINUTE, VALUE_CAP,
} from "./data";
import { clearedShelf } from "./fridge";
import { quoteBake } from "./bake";
import { researchMultiplier } from "./research";
import { recordMotherRate } from "./splits";
import type { GameState, ResourceName } from "./state";
import { step } from "./step";
import { bakeryFlavorFactor } from "./bakery";

export interface AwaySummary {
  countedSeconds: number;
  resourceGains: Partial<Record<ResourceName, number>>;
  cellsGained: number;
  shelvesCleared: number;
  guardsLost: number;
  flavorMade: number;
}

export function awayCapSeconds(coldPatience: number): number {
  if (!Number.isSafeInteger(coldPatience) || coldPatience < 0) throw new RangeError("Invalid Cold Patience level");
  return Math.min(MAX_AWAY_SECONDS, BASE_AWAY_SECONDS + coldPatience * COLD_PATIENCE_AWAY_SECONDS);
}

/** Advance to a wall-clock observation and return the payout for a gap of at least one minute. */
export function observeTime(state: GameState, nowMs: number, coldPatience = state.permanent.heritage["Cold Patience"], visible = true): AwaySummary | null {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new RangeError("Invalid wall-clock timestamp");
  if (nowMs <= state.lastSeenMs) return null;
  if (state.lastSeenMs === 0) {
    state.lastSeenMs = nowMs;
    return null;
  }
  const elapsedSeconds = (nowMs - state.lastSeenMs) / MILLISECONDS_PER_SECOND;
  if (elapsedSeconds < AWAY_GAP_SECONDS) {
    step(state, elapsedSeconds, "active", visible);
    state.lastSeenMs = nowMs;
    return null;
  }

  const countedSeconds = Math.min(elapsedSeconds, awayCapSeconds(coldPatience));
  const startingResources = { ...state.resources };
  const startingCells = state.cells;
  const startingShelf = clearedShelf(state.fridge);
  const startingFlavor = state.flavor;
  step(state, countedSeconds * AWAY_SPEED, "away");
  const resourceGains: AwaySummary["resourceGains"] = {};
  for (const resource of RESOURCE_NAMES) {
    state.resources[resource] = Math.max(startingResources[resource], state.resources[resource]);
    const gain = state.resources[resource] - startingResources[resource];
    if (gain > 0) resourceGains[resource] = gain;
  }
  const flavor = countedSeconds / SECONDS_PER_MINUTE * researchMultiplier(state, "Cold Proof") * bakeryFlavorFactor(state);
  state.flavor = Math.min(VALUE_CAP, startingFlavor + flavor);
  const quote = quoteBake(state);
  if (quote) recordMotherRate(state, quote.motherClaimed);
  state.permanent.hasReturnedFromAway = true;
  state.lastSeenMs = nowMs;
  return {
    countedSeconds,
    resourceGains,
    cellsGained: Math.max(0, state.cells - startingCells),
    shelvesCleared: clearedShelf(state.fridge) - startingShelf,
    guardsLost: Math.max(0, startingCells - state.cells),
    flavorMade: state.flavor - startingFlavor,
  };
}
