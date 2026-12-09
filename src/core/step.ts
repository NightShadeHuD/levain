import { MAX_ADVANCE_SECONDS, MICROS_PER_SECOND, STEP_MICROS } from "./data";
import { settleDoctrine } from "./doctrine";
import { runFridgeTick } from "./fridge";
import { runJobsTick } from "./jobs";
import { updateReveal } from "./reveal";
import { assertPlayableState, type GameState } from "./state";

export function batchSeconds(state: GameState): number {
  return state.ticks / (MICROS_PER_SECOND / STEP_MICROS);
}

export function step(state: GameState, seconds: number, mode: "active" | "away" = "active"): void {
  assertPlayableState(state);
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > MAX_ADVANCE_SECONDS) {
    throw new RangeError("Invalid game advance duration");
  }
  const elapsed = state.carryMicros + Math.round(seconds * MICROS_PER_SECOND);
  const completeTicks = Math.max(0, Math.floor(elapsed / STEP_MICROS));
  if (!Number.isSafeInteger(state.ticks + completeTicks)) throw new RangeError("Batch clock exceeded its safe range");

  for (let remaining = completeTicks; remaining !== 0; remaining -= 1) {
    runJobsTick(state);
    runFridgeTick(state, mode === "away");
    state.ticks += 1;
    settleDoctrine(state);
  }
  state.carryMicros = elapsed % STEP_MICROS;
  updateReveal(state);
}
