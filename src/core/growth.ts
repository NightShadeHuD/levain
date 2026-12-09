import { BIRTH_SUGAR, GROWTH_RATE, STEP_SECONDS } from "./data";
import type { GameState } from "./state";

export interface GrowthRequest {
  cells: number;
  sugar: number;
}

export function requestGrowth(state: GameState, idle: number, multiplier = 1): GrowthRequest {
  const room = Math.max(0, state.housing - state.cells);
  const cells = Math.min(room, idle * GROWTH_RATE * STEP_SECONDS * multiplier);
  return { cells, sugar: cells * BIRTH_SUGAR };
}

export function applyGrowth(state: GameState, request: GrowthRequest, share: number): void {
  state.cells = Math.min(state.housing, state.cells + request.cells * share);
}
