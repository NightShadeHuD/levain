import { FEAST_FIRST_SHELF, FEAST_TICKS } from "./data";
import { clearedShelf } from "./fridge";
import { assertPlayableState, type GameState } from "./state";

export function mayStartFeast(state: GameState): boolean {
  return !state.feast.used && clearedShelf(state.fridge) >= FEAST_FIRST_SHELF;
}

export function startFeast(state: GameState): boolean {
  assertPlayableState(state);
  if (!mayStartFeast(state)) return false;
  state.feast = { used: true, remainingTicks: FEAST_TICKS };
  return true;
}

