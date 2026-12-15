import { BUILDINGS, NEGLECT_MEMORY, SECONDS_PER_MINUTE, STEP_SECONDS, TRIAL_NAMES, TRIAL_OPEN_SHELF, TRIAL_REWARDS, TRIAL_RULES, TRIAL_TARGET_SHELF, VALUE_CAP, type ResearchName, type Trial } from "./data";
import { clearedShelf } from "./fridge";
import { idleCells } from "./jobs";
import { committedGuards, type GameState } from "./state";
import { updateMilestones } from "./milestones";

export function canStartTrial(state: GameState, trial: Trial, retained: readonly ResearchName[]): boolean {
  return TRIAL_NAMES.includes(trial) && state.bestShelf >= TRIAL_OPEN_SHELF[trial]
    && (trial !== "Neglect" || NEGLECT_MEMORY.every(name => retained.includes(name)));
}

export function abandonTrial(state: GameState): boolean {
  if (state.activeTrial === null) return false;
  state.activeTrial = null;
  return true;
}

export function stewardUnlocked(state: GameState): boolean {
  return state.permanent.trialsWon.includes("Neglect");
}

export function awardTrial(state: GameState): boolean {
  const trial = state.activeTrial;
  if (trial === null || clearedShelf(state.fridge) < TRIAL_TARGET_SHELF[trial] || state.permanent.trialsWon.includes(trial)) return false;
  state.permanent.trialsWon.push(trial);
  updateMilestones(state, ["trials"]);
  if (trial === "Rye") state.housing = Math.min(VALUE_CAP, state.housing + state.buildings.Bubble * BUILDINGS.Bubble.effect.value * TRIAL_REWARDS.bubbleHousing);
  return true;
}

export function runTrialTick(state: GameState, away: boolean): void {
  if (!away && state.activeTrial === "Hot Kitchen") state.resources.tang *= (1 - TRIAL_RULES.tangLoss) ** STEP_SECONDS;
  if (!away && state.activeTrial === "Contamination" && committedGuards(state) < state.cells * TRIAL_RULES.protectedGuardShare) {
    state.cells -= idleCells(state) * Math.min(1, clearedShelf(state.fridge) * TRIAL_RULES.contaminationPerMinute * STEP_SECONDS / SECONDS_PER_MINUTE);
  }
  awardTrial(state);
}
