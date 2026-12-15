import { warmSpotMultiplier } from "./buildings";
import {
  BIRTH_SUGAR, BUILDINGS, CUT_ORDER, ENZYMER_FLOUR_PER_SECOND, FEAST_JOB_FACTOR, FERMENTER_RISE_PER_SECOND, FERMENTER_SUGAR_PER_SECOND,
  GROWTH_RATE, JOB_REQUIREMENTS, MILLER_FLOUR_PER_SECOND, MURMURS_PER_THOUGHT, PONDERER_MURMURS_PER_SECOND,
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

export interface JobRates {
  cells: number;
  flour: number;
  sugar: number;
  rise: number;
  tang: number;
  murmurs: number;
  enzymerFlour: number;
  enzymerSugar: number;
  fermenterSugar: number;
  sourerSugar: number;
}

export interface JobStepCache {
  researchLen: number;
  doctrine: GameState["doctrine"];
  shotsLen: number;
  warmSpots: number;
  trialsWonLen: number;
  warmth: number;
  treatise: number;
  doctrineJobs: number;
  bakeryJobs: number;
  mill: number;
  archive: number;
  doctrineFlour: number;
  appetite: number;
  strainFlour: number;
  bakeryFlour: number;
  crumbShots: number;
  dailyFlour: number;
  wholeFlour: number;
  doctrineMurmurs: number;
  insight: number;
  bakeryMurmurs: number;
  dailyMurmurs: number;
  strainSugar: number;
  bakerySugar: number;
  dailySugar: number;
  wholeEnzymer: number;
  wonWholeGrain: number;
  doctrineGrowth: number;
  vigor: number;
  strainGrowth: number;
  bakeryGrowth: number;
  dailyGrowth: number;
  saltGrowth: number;
  strainRise: number;
  bakeryRise: number;
  dailyRise: number;
  doctrineTang: number;
  strainTang: number;
  dailyTang: number;
  wonHotKitchen: number;
}

function jobBoost(state: GameState, job: WorkerJob): number {
  return state.minute.boost?.job === job ? RAISIN_BOOST_FACTOR : 1;
}

function warmthFactor(state: GameState): number {
  return Math.min(VALUE_CAP, warmSpotMultiplier(state) * researchMultiplier(state, "Stretch and Fold"));
}

function enzymerSugarFactor(state: GameState, outputBonus: number, dailyActive: boolean): number {
  return outputBonus * strainFactor(state, "sugar") * bakeryFactor(state, "sugar") * jobBoost(state, "enzymer")
    * dailyFactor(state, "sugar", dailyActive) * (state.activeTrial === "Whole Grain" ? TRIAL_RULES.wholeEnzymer : 1)
    * (state.permanent.trialsWon.includes("Whole Grain") ? TRIAL_REWARDS.enzymer : 1);
}

function growthFactor(state: GameState, dailyActive: boolean): number {
  return state.hydration * doctrineFactor(state, "growth") * (1 + heritageBonus(state, "Vigor"))
    * strainFactor(state, "growth") * bakeryFactor(state, "growth")
    * dailyFactor(state, "growth", dailyActive) * (state.activeTrial === "Salt" ? TRIAL_RULES.saltGrowth : 1);
}

function fermenterRiseFactor(state: GameState, outputBonus: number, dailyActive: boolean): number {
  return (FERMENTER_RISE_PER_SECOND / FERMENTER_SUGAR_PER_SECOND) * state.hydration * outputBonus
    * strainFactor(state, "rise") * bakeryFactor(state, "rise")
    * dailyFactor(state, "rise", dailyActive) * jobBoost(state, "fermenter");
}

function sourerTangFactor(state: GameState, outputBonus: number, dailyActive: boolean): number {
  return (SOURER_TANG_PER_SECOND / SOURER_SUGAR_PER_SECOND) * (TANG_HYDRATION_BASE - state.hydration)
    * outputBonus * doctrineFactor(state, "tang") * strainFactor(state, "tang") * jobBoost(state, "sourer")
    * dailyFactor(state, "tang", dailyActive) * (state.permanent.trialsWon.includes("Hot Kitchen") ? TRIAL_REWARDS.sourer : 1);
}

export function createJobStepCache(state: GameState): JobStepCache {
  return {
    researchLen: state.research.length,
    doctrine: state.doctrine,
    shotsLen: state.milestones.shots.length,
    warmSpots: state.buildings["Warm Spot"],
    trialsWonLen: state.permanent.trialsWon.length,
    warmth: warmthFactor(state),
    treatise: treatiseMultiplier(state),
    doctrineJobs: doctrineFactor(state, "jobs"),
    bakeryJobs: bakeryJobFactor(state),
    mill: 1 + state.buildings["Bran Mill"] * BUILDINGS["Bran Mill"].effect.value,
    archive: 1 + state.buildings.Archive * BUILDINGS.Archive.effect.value,
    doctrineFlour: doctrineFactor(state, "flour"),
    appetite: 1 + heritageBonus(state, "Appetite"),
    strainFlour: strainFactor(state, "flour"),
    bakeryFlour: bakeryFactor(state, "flour"),
    crumbShots: crumbShotFactor(state),
    dailyFlour: dailyFactor(state, "flour", true),
    wholeFlour: state.activeTrial === "Whole Grain" ? TRIAL_RULES.wholeFlour : 1,
    doctrineMurmurs: doctrineFactor(state, "murmurs"),
    insight: 1 + heritageBonus(state, "Insight"),
    bakeryMurmurs: bakeryFactor(state, "murmurs"),
    dailyMurmurs: dailyFactor(state, "murmurs", true),
    strainSugar: strainFactor(state, "sugar"),
    bakerySugar: bakeryFactor(state, "sugar"),
    dailySugar: dailyFactor(state, "sugar", true),
    wholeEnzymer: state.activeTrial === "Whole Grain" ? TRIAL_RULES.wholeEnzymer : 1,
    wonWholeGrain: state.permanent.trialsWon.includes("Whole Grain") ? TRIAL_REWARDS.enzymer : 1,
    doctrineGrowth: doctrineFactor(state, "growth"),
    vigor: 1 + heritageBonus(state, "Vigor"),
    strainGrowth: strainFactor(state, "growth"),
    bakeryGrowth: bakeryFactor(state, "growth"),
    dailyGrowth: dailyFactor(state, "growth", true),
    saltGrowth: state.activeTrial === "Salt" ? TRIAL_RULES.saltGrowth : 1,
    strainRise: strainFactor(state, "rise"),
    bakeryRise: bakeryFactor(state, "rise"),
    dailyRise: dailyFactor(state, "rise", true),
    doctrineTang: doctrineFactor(state, "tang"),
    strainTang: strainFactor(state, "tang"),
    dailyTang: dailyFactor(state, "tang", true),
    wonHotKitchen: state.permanent.trialsWon.includes("Hot Kitchen") ? TRIAL_REWARDS.sourer : 1,
  };
}

export function syncJobStepCache(cache: JobStepCache, state: GameState): void {
  if (cache.researchLen === state.research.length && cache.doctrine === state.doctrine
      && cache.shotsLen === state.milestones.shots.length && cache.warmSpots === state.buildings["Warm Spot"]
      && cache.trialsWonLen === state.permanent.trialsWon.length) return;
  if (cache.researchLen !== state.research.length || cache.warmSpots !== state.buildings["Warm Spot"]) {
    cache.researchLen = state.research.length;
    cache.warmSpots = state.buildings["Warm Spot"];
    cache.warmth = warmthFactor(state);
  }
  if (cache.doctrine !== state.doctrine) {
    cache.doctrine = state.doctrine;
    cache.doctrineJobs = doctrineFactor(state, "jobs");
    cache.doctrineFlour = doctrineFactor(state, "flour");
    cache.doctrineMurmurs = doctrineFactor(state, "murmurs");
    cache.doctrineGrowth = doctrineFactor(state, "growth");
    cache.doctrineTang = doctrineFactor(state, "tang");
  }
  if (cache.shotsLen !== state.milestones.shots.length) {
    cache.shotsLen = state.milestones.shots.length;
    cache.crumbShots = crumbShotFactor(state);
  }
  if (cache.trialsWonLen !== state.permanent.trialsWon.length) {
    cache.trialsWonLen = state.permanent.trialsWon.length;
    cache.wonWholeGrain = state.permanent.trialsWon.includes("Whole Grain") ? TRIAL_REWARDS.enzymer : 1;
    cache.wonHotKitchen = state.permanent.trialsWon.includes("Hot Kitchen") ? TRIAL_REWARDS.sourer : 1;
  }
}

export function jobRates(state: GameState, dailyActive = true): JobRates {
  const hotSpeed = state.activeTrial === "Hot Kitchen" ? TRIAL_RULES.hotSpeed : 1;
  const outputMultiplier = state.feast.remainingTicks > 0 ? FEAST_JOB_FACTOR : 1;
  const warmth = warmthFactor(state);
  const outputBonus = Math.min(VALUE_CAP, treatiseMultiplier(state) * doctrineFactor(state, "jobs") * outputMultiplier * bakeryJobFactor(state));

  const mill = 1 + state.buildings["Bran Mill"] * BUILDINGS["Bran Mill"].effect.value;
  const millerFlour = state.jobs.miller * MILLER_FLOUR_PER_SECOND * warmth * mill * outputBonus
    * doctrineFactor(state, "flour") * (1 + heritageBonus(state, "Appetite")) * strainFactor(state, "flour")
    * bakeryFactor(state, "flour") * crumbShotFactor(state) * jobBoost(state, "miller")
    * dailyFactor(state, "flour", dailyActive) * (state.activeTrial === "Whole Grain" ? TRIAL_RULES.wholeFlour : 1) * hotSpeed;

  const archive = 1 + state.buildings.Archive * BUILDINGS.Archive.effect.value;
  const murmurs = state.activeTrial === "Neglect" ? 0
    : state.jobs.ponderer * PONDERER_MURMURS_PER_SECOND * warmth * archive * outputBonus
      * doctrineFactor(state, "murmurs") * (1 + heritageBonus(state, "Insight")) * bakeryFactor(state, "murmurs")
      * dailyFactor(state, "murmurs", dailyActive) * jobBoost(state, "ponderer") * hotSpeed;

  const enzymerDemand = state.jobs.enzymer * ENZYMER_FLOUR_PER_SECOND * warmth * hotSpeed;
  const enzymerFlour = state.resources.flour > 0 ? enzymerDemand : Math.min(millerFlour, enzymerDemand);
  const enzymerSugar = enzymerFlour * enzymerSugarFactor(state, outputBonus, dailyActive);

  const growthMult = growthFactor(state, dailyActive);
  const room = Math.max(0, state.housing - state.cells);
  const potentialCells = room > 0 ? idleCells(state) * GROWTH_RATE * growthMult * hotSpeed : 0;
  const growthSugar = potentialCells * BIRTH_SUGAR;
  const fermenterSugar = state.jobs.fermenter * FERMENTER_SUGAR_PER_SECOND * warmth * hotSpeed;
  const sourerSugar = state.jobs.sourer * SOURER_SUGAR_PER_SECOND * warmth * hotSpeed;
  const totalSugarDemand = growthSugar + fermenterSugar + sourerSugar;
  const sugarAvailable = state.resources.sugar > 0 ? totalSugarDemand : Math.min(enzymerSugar, totalSugarDemand);
  const share = totalSugarDemand > 0 ? Math.min(1, sugarAvailable / totalSugarDemand) : 0;

  const cells = potentialCells * share;
  const flour = millerFlour - enzymerFlour;
  const sugar = enzymerSugar - totalSugarDemand * share;
  const rise = fermenterSugar * share * fermenterRiseFactor(state, outputBonus, dailyActive);
  const tang = sourerSugar * share * sourerTangFactor(state, outputBonus, dailyActive);

  return { cells, flour, sugar, rise, tang, murmurs, enzymerFlour, enzymerSugar, fermenterSugar, sourerSugar };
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

function shareSugar(state: GameState, warmth: number, outputBonus: number, dailyActive: boolean, cache?: JobStepCache): void {
  const { jobs, resources } = state;
  const growthMult = cache
    ? state.hydration * cache.doctrineGrowth * cache.vigor * cache.strainGrowth * cache.bakeryGrowth * (dailyActive ? cache.dailyGrowth : 1) * cache.saltGrowth
    : growthFactor(state, dailyActive);
  const growth = requestGrowth(state, idleCells(state), growthMult);
  const fermenterInput = Math.min(VALUE_CAP, jobs.fermenter * FERMENTER_SUGAR_PER_SECOND * STEP_SECONDS * warmth);
  const sourerInput = Math.min(VALUE_CAP, jobs.sourer * SOURER_SUGAR_PER_SECOND * STEP_SECONDS * warmth);
  const total = growth.sugar + fermenterInput + sourerInput;
  if (total === 0) return;

  const sugar = resources.sugar;
  const share = Math.min(1, sugar / total);
  resources.sugar = Math.max(0, sugar - total);
  applyGrowth(state, growth, share);
  const tangMult = TANG_HYDRATION_BASE - state.hydration;
  const riseMult = cache
    ? (FERMENTER_RISE_PER_SECOND / FERMENTER_SUGAR_PER_SECOND) * state.hydration * outputBonus * cache.strainRise * cache.bakeryRise * (dailyActive ? cache.dailyRise : 1) * jobBoost(state, "fermenter")
    : fermenterRiseFactor(state, outputBonus, dailyActive);
  resources.rise = Math.min(VALUE_CAP, resources.rise + fermenterInput * share * riseMult);
  const sourerMult = cache
    ? (SOURER_TANG_PER_SECOND / SOURER_SUGAR_PER_SECOND) * tangMult * outputBonus * cache.doctrineTang * cache.strainTang * jobBoost(state, "sourer") * (dailyActive ? cache.dailyTang : 1) * cache.wonHotKitchen
    : sourerTangFactor(state, outputBonus, dailyActive);
  resources.tang = Math.min(VALUE_CAP, resources.tang + sourerInput * share * sourerMult);
}

export function runJobsTick(state: GameState, outputMultiplier = 1, dailyActive = true, cache?: JobStepCache): void {
  if (state.activeTrial === "Neglect") state.jobs.ponderer = 0;
  fitJobs(state);
  const { jobs, resources } = state;
  if (jobs.miller === 0 && jobs.ponderer === 0 && jobs.enzymer === 0 && resources.sugar === 0) {
    resources.flour = Math.min(state.flourCap, resources.flour);
    recordFlour(state, resources.flour);
    return;
  }
  const warmth = cache ? cache.warmth : warmthFactor(state);
  const outputBonus = cache
    ? Math.min(VALUE_CAP, cache.treatise * cache.doctrineJobs * outputMultiplier * cache.bakeryJobs)
    : Math.min(VALUE_CAP, treatiseMultiplier(state) * doctrineFactor(state, "jobs") * outputMultiplier * bakeryJobFactor(state));
  if (jobs.miller !== 0) {
    if (cache) {
      resources.flour = Math.min(VALUE_CAP, resources.flour + jobs.miller * MILLER_FLOUR_PER_SECOND * STEP_SECONDS
        * warmth * cache.mill * outputBonus * cache.doctrineFlour * cache.appetite
        * cache.strainFlour * cache.bakeryFlour * cache.crumbShots * jobBoost(state, "miller")
        * (dailyActive ? cache.dailyFlour : 1) * cache.wholeFlour);
    } else {
      const mill = 1 + state.buildings["Bran Mill"] * BUILDINGS["Bran Mill"].effect.value;
      resources.flour = Math.min(VALUE_CAP, resources.flour + jobs.miller * MILLER_FLOUR_PER_SECOND * STEP_SECONDS
        * warmth * mill * outputBonus * doctrineFactor(state, "flour") * (1 + heritageBonus(state, "Appetite"))
        * strainFactor(state, "flour") * bakeryFactor(state, "flour") * crumbShotFactor(state) * jobBoost(state, "miller")
        * dailyFactor(state, "flour", dailyActive) * (state.activeTrial === "Whole Grain" ? TRIAL_RULES.wholeFlour : 1));
    }
    recordFlour(state, Math.min(resources.flour, state.flourCap));
  }
  if (jobs.ponderer !== 0) {
    const murmurs = cache
      ? Math.min(VALUE_CAP, jobs.ponderer * PONDERER_MURMURS_PER_SECOND * STEP_SECONDS
        * warmth * cache.archive * outputBonus * cache.doctrineMurmurs * cache.insight * cache.bakeryMurmurs * (dailyActive ? cache.dailyMurmurs : 1) * jobBoost(state, "ponderer"))
      : Math.min(VALUE_CAP, jobs.ponderer * PONDERER_MURMURS_PER_SECOND * STEP_SECONDS
        * warmth * (1 + state.buildings.Archive * BUILDINGS.Archive.effect.value) * outputBonus * doctrineFactor(state, "murmurs") * (1 + heritageBonus(state, "Insight")) * bakeryFactor(state, "murmurs") * dailyFactor(state, "murmurs", dailyActive) * jobBoost(state, "ponderer"));
    resources.murmurs = Math.min(VALUE_CAP, resources.murmurs + murmurs);
    recordMurmurs(state, murmurs);
    state.tallies.thought = Math.min(VALUE_CAP, state.tallies.thought + murmurs / MURMURS_PER_THOUGHT);
  }

  if (jobs.enzymer !== 0) {
    const enzymerInput = jobs.enzymer * ENZYMER_FLOUR_PER_SECOND * STEP_SECONDS * warmth;
    const converted = Math.min(state.resources.flour, enzymerInput);
    resources.flour -= converted;
    const sugarMult = cache
      ? outputBonus * cache.strainSugar * cache.bakerySugar * jobBoost(state, "enzymer") * (dailyActive ? cache.dailySugar : 1) * cache.wholeEnzymer * cache.wonWholeGrain
      : enzymerSugarFactor(state, outputBonus, dailyActive);
    resources.sugar = Math.min(VALUE_CAP, resources.sugar + converted * sugarMult);
  }

  if (resources.sugar !== 0) shareSugar(state, warmth, outputBonus, dailyActive, cache);
  resources.flour = Math.min(state.flourCap, resources.flour);
  resources.sugar = Math.min(state.flourCap, resources.sugar);
}
