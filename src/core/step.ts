import { MAX_ADVANCE_SECONDS, MICROS_PER_SECOND, STEP_MICROS } from "./data";
import { applyGrowth, requestGrowth } from "./growth";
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
  const completeTicks = Math.max(0, Math.floor(elapsed / STEP_MICROS));
  if (!Number.isSafeInteger(state.ticks + completeTicks)) throw new RangeError("Batch clock exceeded its safe range");

  for (let remaining = completeTicks; remaining !== 0; remaining -= 1) {
    const growth = requestGrowth(state, state.cells);
    if (growth.sugar > 0 && state.resources.sugar > 0) {
      const spent = Math.min(growth.sugar, state.resources.sugar);
      state.resources.sugar -= spent;
      applyGrowth(state, growth, spent / growth.sugar);
    }
    state.ticks += 1;
  }
  state.carryMicros = elapsed % STEP_MICROS;
}
