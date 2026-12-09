import { MAX_ADVANCE_SECONDS, MICROS_PER_SECOND, STEP_MICROS } from "./data";
import { assertPlayableState, type GameState } from "./state";

export function batchSeconds(state: GameState): number {
  return state.ticks / (MICROS_PER_SECOND / STEP_MICROS);
}

export function step(state: GameState, seconds: number): void {
  assertPlayableState(state);
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > MAX_ADVANCE_SECONDS) {
    throw new RangeError("Invalid game advance duration");
  }
  const elapsed = state.carryMicros + Math.round(seconds * MICROS_PER_SECOND);
  const ticks = state.ticks + Math.floor(elapsed / STEP_MICROS);
  if (!Number.isSafeInteger(ticks)) throw new RangeError("Batch clock exceeded its safe range");

  state.ticks = ticks;
  state.carryMicros = elapsed % STEP_MICROS;
}
