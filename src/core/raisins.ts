import {
  FRIDGE_RESEARCH, GEAR_NAMES, RAISIN_BOOST_TICKS, RAISIN_MAX_TICKS, RAISIN_MIN_TICKS,
  RAISIN_PRODUCTION_TICKS, RESOURCE_NAMES, WORKER_JOBS, type Gear, type WorkerJob,
} from "./data";
import { runJobsTick } from "./jobs";
import { mayStartForay, moraleAllows, proposedSquad } from "./fridge";
import { hasResearch } from "./research";
import { nextInt } from "./rng";
import { workerCount, type GameState, type RaisinTimer, type Squad } from "./state";

export type RaisinReward = { kind: "job"; job: WorkerJob } | { kind: "production" } | { kind: "gear"; gear: Gear };

function restartRaisinTimer(timer: RaisinTimer): void {
  timer.pending = false;
  timer.remainingTicks = nextInt(timer.rng, RAISIN_MIN_TICKS, RAISIN_MAX_TICKS);
}

export function tickRaisinTimer(timer: RaisinTimer, visible: boolean): void {
  if (!visible || timer.pending) return;
  if (timer.remainingTicks === 0) restartRaisinTimer(timer);
  timer.remainingTicks -= 1;
  if (timer.remainingTicks === 0) timer.pending = true;
}

function workingJobs(state: GameState): WorkerJob[] {
  if (state.minute.boost) return [];
  const ordinary = structuredClone(state);
  runJobsTick(ordinary);
  return WORKER_JOBS.filter(job => {
    if (state.jobs[job] === 0) return false;
    const boosted = structuredClone(state);
    boosted.minute.boost = { job, ticks: RAISIN_BOOST_TICKS };
    runJobsTick(boosted);
    return boosted.cells > ordinary.cells || RESOURCE_NAMES.some(name => boosted.resources[name] > ordinary.resources[name]);
  });
}

function instantProduction(state: GameState): GameState | null {
  const copy = structuredClone(state);
  copy.minute.boost = null;
  for (let tick = 0; tick < RAISIN_PRODUCTION_TICKS; tick += 1) runJobsTick(copy);
  return copy.cells > state.cells || RESOURCE_NAMES.some(name => copy.resources[name] > state.resources[name]) ? copy : null;
}

function canUseGearNow(state: GameState, next: Squad): boolean {
  const { fridge } = state;
  if (fridge.restTicks > 0 || next.guards === 0 || next.guards > state.cells - workerCount(state)) return false;
  if (!fridge.squad && mayStartForay(state, 1)) return true;
  return !fridge.foray && fridge.moldHp > 0 && moraleAllows(fridge, next);
}

export function claimRaisin(state: GameState): RaisinReward | null {
  const { raisin } = state.minute;
  if (!raisin.pending) return null;
  const jobs = workingJobs(state);
  const production = instantProduction(state);
  const gear = hasResearch(state, FRIDGE_RESEARCH)
    ? GEAR_NAMES.filter(name => {
      if (state.fridge.gear[name] >= Number.MAX_SAFE_INTEGER) return false;
      const current = proposedSquad(state);
      const nextGear = { ...state.fridge.gear, [name]: state.fridge.gear[name] + 1 };
      const next = proposedSquad(state, nextGear);
      return (next.attack > current.attack || next.maxHp > current.maxHp) && canUseGearNow(state, next);
    }) : [];
  const options: RaisinReward["kind"][] = [];
  if (jobs.length) options.push("job");
  if (production) options.push("production");
  if (gear.length) options.push("gear");
  if (options.length === 0) return null;
  const kind = options[nextInt(raisin.rng, 0, options.length - 1)]!;
  let reward: RaisinReward;
  if (kind === "job") {
    const job = jobs[nextInt(raisin.rng, 0, jobs.length - 1)]!;
    state.minute.boost = { job, ticks: RAISIN_BOOST_TICKS };
    reward = { kind, job };
  } else if (kind === "gear") {
    const name = gear[nextInt(raisin.rng, 0, gear.length - 1)]!;
    state.fridge.gear[name] += 1;
    reward = { kind, gear: name };
  } else {
    const produced = production!;
    state.resources = produced.resources;
    state.cells = produced.cells;
    state.tallies = produced.tallies;
    state.peakFlour = produced.peakFlour;
    state.murmursEver = produced.murmursEver;
    state.revealed = produced.revealed;
    reward = { kind };
  }
  state.minute.raisinsCaught = Math.min(Number.MAX_SAFE_INTEGER, state.minute.raisinsCaught + 1);
  raisin.carryMicros = 0;
  restartRaisinTimer(raisin);
  return reward;
}
