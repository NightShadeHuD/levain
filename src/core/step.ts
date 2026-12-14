import { FEAST_JOB_FACTOR, MAX_ADVANCE_SECONDS, MICROS_PER_SECOND, STEP_MICROS } from "./data";
import { settleDoctrine } from "./doctrine";
import { quoteBake } from "./bake";
import { runFridgeTick } from "./fridge";
import { runJobsTick } from "./jobs";
import { updateReveal } from "./reveal";
import { tickRaisinTimer } from "./raisins";
import { recordMotherRate } from "./splits";
import { assertPlayableState, type GameState } from "./state";
import { TRIAL_RULES } from "./data";
import { runTrialTick } from "./trials";
import { runAutomationTick } from "./automation";
import { updateMilestones } from "./milestones";

const TICK_MILESTONE_METRICS = ["cells", "flour", "murmurs"] as const;

export function batchSeconds(state: GameState): number {
  return state.ticks / (MICROS_PER_SECOND / STEP_MICROS);
}

export function step(state: GameState, seconds: number, mode: "active" | "away" = "active", visible = mode === "active"): void {
  assertPlayableState(state);
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > MAX_ADVANCE_SECONDS) {
    throw new RangeError("Invalid game advance duration");
  }
  const realMicros = Math.round(seconds * MICROS_PER_SECOND);
  if (state.activeTrial === "Hot Kitchen") seconds *= TRIAL_RULES.hotSpeed;
  const elapsed = state.carryMicros + Math.round(seconds * MICROS_PER_SECOND);
  const completeTicks = Math.max(0, Math.floor(elapsed / STEP_MICROS));
  const visibleActive = mode === "active" && visible;
  const raisinElapsed = visibleActive ? state.minute.raisin.carryMicros + realMicros : 0;
  const raisinTicks = visibleActive ? Math.floor(raisinElapsed / STEP_MICROS) : 0;
  if (!Number.isSafeInteger(state.ticks + completeTicks)) throw new RangeError("Batch clock exceeded its safe range");

  for (let remaining = completeTicks; remaining !== 0; remaining -= 1) {
    const prevCells = state.cells;
    const prevPeakFlour = state.peakFlour;
    const prevMurmurs = state.murmursEver;
    const feasting = mode === "active" && state.feast.remainingTicks > 0;
    runJobsTick(state, feasting ? FEAST_JOB_FACTOR : 1, mode === "active");
    if (feasting) state.feast.remainingTicks -= 1;
    else runFridgeTick(state, mode === "away");
    runTrialTick(state, mode === "away");
    runAutomationTick(state);
    state.ticks += 1;
    settleDoctrine(state);
    const boost = state.minute.boost;
    if (boost && --boost.ticks === 0) state.minute.boost = null;
    const quote = quoteBake(state);
    if (quote) recordMotherRate(state, quote.motherClaimed);
    if (remaining === completeTicks || state.cells !== prevCells || state.peakFlour !== prevPeakFlour || state.murmursEver !== prevMurmurs) {
      updateMilestones(state, TICK_MILESTONE_METRICS);
    }
  }
  for (let tick = 0; tick < raisinTicks; tick += 1) tickRaisinTimer(state.minute.raisin, true);
  if (visibleActive) state.minute.raisin.carryMicros = raisinElapsed % STEP_MICROS;
  state.carryMicros = elapsed % STEP_MICROS;
  updateReveal(state);
}
