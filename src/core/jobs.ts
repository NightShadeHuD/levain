import { warmSpotMultiplier } from "./buildings";
import {
  BUILDINGS, CUT_ORDER, ENZYMER_FLOUR_PER_SECOND, FERMENTER_RISE_PER_SECOND, FERMENTER_SUGAR_PER_SECOND,
  JOB_REQUIREMENTS, MILLER_FLOUR_PER_SECOND, MURMURS_PER_THOUGHT, PONDERER_MURMURS_PER_SECOND,
  SOURER_SUGAR_PER_SECOND, SOURER_TANG_PER_SECOND, STEP_SECONDS, TANG_HYDRATION_BASE, VALUE_CAP, WORKER_JOBS, type Job,
} from "./data";
import { applyGrowth, requestGrowth } from "./growth";
import { doctrineFactor } from "./doctrine";
import { heritageBonus } from "./heritage";
import { hasResearch, researchMultiplier, treatiseMultiplier } from "./research";
import { recordFlour, recordMurmurs } from "./reveal";
import { assertPlayableState, committedGuards, workerCount, type GameState } from "./state";
import { strainFactor } from "./strains";
import { RAISIN_BOOST_FACTOR, type WorkerJob } from "./data";
import { bakeryFactor, bakeryJobFactor } from "./bakery";
import { crumbShotFactor } from "./milestones";
import { TRIAL_REWARDS, TRIAL_RULES } from "./data";
import { dailyFactor } from "./daily";

function jobBoost(state: GameState, job: WorkerJob): number {
  return state.minute.boost?.job === job ? RAISIN_BOOST_FACTOR : 1;
}

export function idleCells(state: GameState): number {
  return Math.max(0, state.cells - workerCount(state) - committedGuards(state));
}

export function assign(state: GameState, job: Job, count: number): boolean {
  assertPlayableState(state);
  if (!Number.isSafeInteger(count) || count < 0 || Object.is(count, -0)) return false;
  const needed = JOB_REQUIREMENTS[job];
  if (job === "ponderer" && count > 0 && state.activeTrial === "Neglect") return false;
  if (count > 0 && needed && !hasResearch(state, needed)) return false;
  if (job === "guard") {
    state.guardTarget = count;
    return true;
  }

  if (!WORKER_JOBS.includes(job)) return false;
  const total = workerCount(state) - state.jobs[job] + count;
  if (!Number.isSafeInteger(total) || total > state.cells - committedGuards(state)) return false;
  state.jobs[job] = count;
  return true;
}

export function fitJobs(state: GameState): void {
  let excess = Math.max(0, workerCount(state) - Math.floor(state.cells - committedGuards(state)));
  for (const job of CUT_ORDER) {
    if (excess === 0) break;
    const cut = Math.min(excess, state.jobs[job]);
    state.jobs[job] -= cut;
    excess -= cut;
  }
}

function shareSugar(state: GameState, warmth: number, outputBonus: number, dailyActive: boolean): void {
  const { jobs, resources } = state;
  const growth = requestGrowth(state, idleCells(state), state.hydration * doctrineFactor(state, "growth")
    * (1 + heritageBonus(state, "Vigor")) * strainFactor(state, "growth") * bakeryFactor(state, "growth")
    * dailyFactor(state, "growth", dailyActive) * (state.activeTrial === "Salt" ? TRIAL_RULES.saltGrowth : 1));
  const fermenterInput = Math.min(VALUE_CAP, jobs.fermenter * FERMENTER_SUGAR_PER_SECOND * STEP_SECONDS * warmth);
  const sourerInput = Math.min(VALUE_CAP, jobs.sourer * SOURER_SUGAR_PER_SECOND * STEP_SECONDS * warmth);
  const total = growth.sugar + fermenterInput + sourerInput;
  if (total === 0) return;

  const sugar = resources.sugar;
  const share = Math.min(1, sugar / total);
  resources.sugar = Math.max(0, sugar - total);
  applyGrowth(state, growth, share);
  const tangMult = TANG_HYDRATION_BASE - state.hydration;
  resources.rise = Math.min(VALUE_CAP, resources.rise + fermenterInput * share * (FERMENTER_RISE_PER_SECOND / FERMENTER_SUGAR_PER_SECOND)
    * state.hydration * outputBonus * strainFactor(state, "rise") * bakeryFactor(state, "rise") * dailyFactor(state, "rise", dailyActive) * jobBoost(state, "fermenter"));
  resources.tang = Math.min(VALUE_CAP, resources.tang + sourerInput * share * (SOURER_TANG_PER_SECOND / SOURER_SUGAR_PER_SECOND)
    * tangMult * outputBonus * doctrineFactor(state, "tang") * strainFactor(state, "tang") * jobBoost(state, "sourer")
    * dailyFactor(state, "tang", dailyActive) * (state.permanent.trialsWon.includes("Hot Kitchen") ? TRIAL_REWARDS.sourer : 1));
}

export function runJobsTick(state: GameState, outputMultiplier = 1, dailyActive = true): void {
  if (state.activeTrial === "Neglect") state.jobs.ponderer = 0;
  fitJobs(state);
  const { jobs, resources } = state;
  if (jobs.miller === 0 && jobs.ponderer === 0 && jobs.enzymer === 0 && resources.sugar === 0) {
    resources.flour = Math.min(state.flourCap, resources.flour);
    recordFlour(state, resources.flour);
    return;
  }
  const warmth = Math.min(VALUE_CAP, warmSpotMultiplier(state) * researchMultiplier(state, "Stretch and Fold"));
  const outputBonus = Math.min(VALUE_CAP, treatiseMultiplier(state) * doctrineFactor(state, "jobs") * outputMultiplier * bakeryJobFactor(state));
  if (jobs.miller !== 0) {
    const mill = 1 + state.buildings["Bran Mill"] * BUILDINGS["Bran Mill"].effect.value;
    resources.flour = Math.min(VALUE_CAP, resources.flour + jobs.miller * MILLER_FLOUR_PER_SECOND * STEP_SECONDS
      * warmth * mill * outputBonus * doctrineFactor(state, "flour") * (1 + heritageBonus(state, "Appetite"))
      * strainFactor(state, "flour") * bakeryFactor(state, "flour") * crumbShotFactor(state) * jobBoost(state, "miller")
      * dailyFactor(state, "flour", dailyActive) * (state.activeTrial === "Whole Grain" ? TRIAL_RULES.wholeFlour : 1));
    recordFlour(state, Math.min(resources.flour, state.flourCap));
  }
  if (jobs.ponderer !== 0) {
    const archive = 1 + state.buildings.Archive * BUILDINGS.Archive.effect.value;
    const murmurs = Math.min(VALUE_CAP, jobs.ponderer * PONDERER_MURMURS_PER_SECOND * STEP_SECONDS
      * warmth * archive * outputBonus * doctrineFactor(state, "murmurs") * (1 + heritageBonus(state, "Insight")) * bakeryFactor(state, "murmurs") * dailyFactor(state, "murmurs", dailyActive) * jobBoost(state, "ponderer"));
    resources.murmurs = Math.min(VALUE_CAP, resources.murmurs + murmurs);
    recordMurmurs(state, murmurs);
    state.tallies.thought = Math.min(VALUE_CAP, state.tallies.thought + murmurs / MURMURS_PER_THOUGHT);
  }

  if (jobs.enzymer !== 0) {
    const enzymerInput = jobs.enzymer * ENZYMER_FLOUR_PER_SECOND * STEP_SECONDS * warmth;
    const converted = Math.min(state.resources.flour, enzymerInput);
    resources.flour -= converted;
    resources.sugar = Math.min(VALUE_CAP, resources.sugar + converted * outputBonus * strainFactor(state, "sugar") * bakeryFactor(state, "sugar") * jobBoost(state, "enzymer")
      * dailyFactor(state, "sugar", dailyActive) * (state.activeTrial === "Whole Grain" ? TRIAL_RULES.wholeEnzymer : 1)
      * (state.permanent.trialsWon.includes("Whole Grain") ? TRIAL_REWARDS.enzymer : 1));
  }

  if (resources.sugar !== 0) shareSugar(state, warmth, outputBonus, dailyActive);
  resources.flour = Math.min(state.flourCap, resources.flour);
  resources.sugar = Math.min(state.flourCap, resources.sugar);
}
