import { BUILDING_NAMES, DEFAULT_HYDRATION, FEED_MAX_PER_SECOND, HYDRATION_SCALE, MAX_HYDRATION, MIN_HYDRATION, RESOURCE_NAMES, SAVE_VERSION, STARTING_CELLS, STARTING_FLOUR_CAP, STARTING_TABS, STEP_MICROS, VALUE_CAP, WORKER_JOBS, type BuildingName, type Tab, type WorkerJob } from "./data";
import { makeRng, type Rng } from "./rng";

export type ResourceName = typeof RESOURCE_NAMES[number];

export interface GameState {
  version: number;
  saveCounter: number;
  lastSeenMs: number;
  rng: Rng;
  ticks: number;
  carryMicros: number;
  resources: Record<ResourceName, number>;
  cells: number;
  housing: number;
  flourCap: number;
  research: string[];
  jobs: Record<WorkerJob, number>;
  guardTarget: number;
  buildings: Record<BuildingName, number>;
  hydration: number;
  treatises: number;
  peakFlour: number;
  murmursEver: number;
  revealed: Tab[];
  feedTimes: number[];
  tallies: { devotion: number; thought: number; valour: number };
}

export function emptyJobs(): GameState["jobs"] {
  return { miller: 0, ponderer: 0, enzymer: 0, fermenter: 0, sourer: 0 };
}

export function emptyBuildings(): GameState["buildings"] {
  return Object.fromEntries(BUILDING_NAMES.map(name => [name, 0])) as GameState["buildings"];
}

export function workerCount(state: GameState): number {
  return WORKER_JOBS.reduce((total, job) => total + state.jobs[job], 0);
}

export function newGame(seed: number): GameState {
  if (!Number.isSafeInteger(seed)) throw new RangeError("Seed must be a safe integer");
  return {
    version: SAVE_VERSION,
    saveCounter: 0,
    lastSeenMs: 0,
    rng: makeRng(seed),
    ticks: 0,
    carryMicros: 0,
    resources: { flour: 0, sugar: 0, rise: 0, tang: 0, murmurs: 0, crackers: 0 },
    cells: STARTING_CELLS,
    housing: STARTING_CELLS,
    flourCap: STARTING_FLOUR_CAP,
    research: [],
    jobs: emptyJobs(),
    guardTarget: 0,
    buildings: emptyBuildings(),
    hydration: DEFAULT_HYDRATION,
    treatises: 0,
    peakFlour: 0,
    murmursEver: 0,
    revealed: [...STARTING_TABS],
    feedTimes: [],
    tallies: { devotion: 0, thought: 0, valour: 0 },
  };
}

function assertAmount(value: number, field: string): void {
  if (!Number.isFinite(value) || value < 0 || value > VALUE_CAP) {
    throw new RangeError(`${field} must be a finite amount between 0 and ${VALUE_CAP}`);
  }
}

export function assertPlayableState(state: GameState): void {
  for (const name of RESOURCE_NAMES) assertAmount(state.resources[name], `resources.${name}`);
  assertAmount(state.cells, "cells");
  assertAmount(state.housing, "housing");
  assertAmount(state.flourCap, "flourCap");
  for (const [name, value] of Object.entries(state.tallies)) assertAmount(value, `tallies.${name}`);
  for (const job of WORKER_JOBS) {
    if (!Number.isSafeInteger(state.jobs[job]) || state.jobs[job] < 0) throw new RangeError(`Invalid ${job} count`);
  }
  if (!Number.isSafeInteger(workerCount(state))) throw new RangeError("Invalid total worker count");
  if (!Number.isSafeInteger(state.guardTarget) || state.guardTarget < 0) throw new RangeError("Invalid guard target");
  for (const name of BUILDING_NAMES) {
    if (!Number.isSafeInteger(state.buildings[name]) || state.buildings[name] < 0) throw new RangeError(`Invalid ${name} count`);
  }
  const hydration = state.hydration;
  if (hydration < MIN_HYDRATION || hydration > MAX_HYDRATION
      || Math.round(hydration * HYDRATION_SCALE) / HYDRATION_SCALE !== hydration) {
    throw new RangeError("Invalid hydration setting");
  }
  if (!Number.isSafeInteger(state.treatises) || state.treatises < 0) throw new RangeError("Invalid Treatise count");
  assertAmount(state.peakFlour, "peakFlour");
  assertAmount(state.murmursEver, "murmursEver");

  if (state.cells > state.housing) throw new RangeError("cells exceed housing");
  if (state.resources.flour > state.flourCap || state.resources.sugar > state.flourCap) {
    throw new RangeError("flour or sugar exceeds flourCap");
  }
  if (!Number.isSafeInteger(state.ticks) || state.ticks < 0) throw new RangeError("Invalid batch ticks");
  if (!Number.isSafeInteger(state.carryMicros) || state.carryMicros < 0 || state.carryMicros >= STEP_MICROS) {
    throw new RangeError("Invalid tick carry");
  }
  if (state.feedTimes.length > FEED_MAX_PER_SECOND) throw new RangeError("Too many Feed timestamps");
  let previous = 0;
  for (const time of state.feedTimes) {
    if (!Number.isSafeInteger(time) || time < previous) throw new RangeError("Invalid Feed timestamps");
    previous = time;
  }
}
