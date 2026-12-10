import { MAX_ADVANCE_SECONDS, MICROS_PER_SECOND, STEP_MICROS } from "./data";
import { settleDoctrine } from "./doctrine";
import { quoteBake } from "./bake";
import { runFridgeTick } from "./fridge";
import { runJobsTick } from "./jobs";
import { updateReveal } from "./reveal";
import { tickRaisinTimer } from "./raisins";
import { recordMotherRate } from "./splits";
import { assertPlayableState, type GameState } from "./state";

export function batchSeconds(state: GameState): number {
  return state.ticks / (MICROS_PER_SECOND / STEP_MICROS);
}

export function step(state: GameState, seconds: number, mode: "active" | "away" = "active", visible = mode === "active"): void {
  assertPlayableState(state);
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > MAX_ADVANCE_SECONDS) {
    throw new RangeError("Invalid game advance duration");
  }
  const elapsed = state.carryMicros + Math.round(seconds * MICROS_PER_SECOND);
  const completeTicks = Math.max(0, Math.floor(elapsed / STEP_MICROS));
  const visibleActive = mode === "active" && visible;
  const raisinElapsed = visibleActive ? state.minute.raisin.carryMicros + Math.round(seconds * MICROS_PER_SECOND) : 0;
  const raisinTicks = visibleActive ? Math.floor(raisinElapsed / STEP_MICROS) : 0;
  if (!Number.isSafeInteger(state.ticks + completeTicks)) throw new RangeError("Batch clock exceeded its safe range");

  for (let remaining = completeTicks; remaining !== 0; remaining -= 1) {
    runJobsTick(state);
    runFridgeTick(state, mode === "away");
    state.ticks += 1;
    settleDoctrine(state);
    const boost = state.minute.boost;
    if (boost && --boost.ticks === 0) state.minute.boost = null;
    const quote = quoteBake(state);
    if (quote) recordMotherRate(state, quote.motherClaimed);
  }
  for (let tick = 0; tick < raisinTicks; tick += 1) tickRaisinTimer(state.minute.raisin, true);
  if (visibleActive) state.minute.raisin.carryMicros = raisinElapsed % STEP_MICROS;
  state.carryMicros = elapsed % STEP_MICROS;
  updateReveal(state);
}
