import {
  BUILDING_NAMES, DEFAULT_HYDRATION, DOCTRINE_NAMES, FEED_MAX_PER_SECOND, GEAR_NAMES, HERITAGE_NAMES, HYDRATION_SCALE, JARS_PER_SHELF,
  MAX_FRIDGE_SHELF, MAX_HYDRATION, MIN_HYDRATION, MOLD_BASE_HP, MONARCH_COUNT, MORALE_LOSSES, RESOURCE_NAMES,
  MAX_RNG_STATE, SAVE_VERSION, SQUAD_REST_TICKS, STARTING_CELLS, STARTING_FLOUR_CAP, STARTING_TABS, STEP_MICROS,
  RAISIN_BOOST_TICKS, RAISIN_MAX_TICKS, SPLIT_SHELF_INTERVAL, VALUE_CAP, WORKER_JOBS, type BuildingName, type Doctrine, type Gear, type HeritageName, type LoafKind, type Tab, type WorkerJob,
  type StrainBonusKind, type StrainTier,
} from "./data";
import { makeRng, type Rng } from "./rng";
import { RAISIN_RNG_SALT } from "./data";
import { TRIAL_OPEN_SHELF, type Trial, type BakeryArrangement } from "./data";
import { AUTOMATION_DEFAULT_BAKE_SHELF } from "./data";
import { assertMilestones, newMilestones, type Milestones } from "./milestones";
import { assertDailyFlour, newDailyFlour, type DailyFlour } from "./daily";

export type ResourceName = typeof RESOURCE_NAMES[number];

export interface GuardStats { attack: number; maxHp: number }
export interface Squad extends GuardStats { guards: number; hp: number }
export interface FridgeState {
  shelf: number;
  jar: number;
  moldHp: number;
  bankedMother: number;
  squad: Squad | null;
  restTicks: number;
  losses: number;
  lastLoss: GuardStats | null;
  overrideUsed: boolean;
  gear: Record<Gear, number>;
  foray: { shelf: number; jar: number; moldHp: number } | null;
  monarchResult: { index: number; outcome: "won" | "fell" } | null;
}

export interface Loaf {
  id: number;
  kind: LoafKind;
  size: number;
  motherClaimed: number;
}

export interface StrainBonus { kind: StrainBonusKind; percent: number }
export interface Strain { id: number; name: string; tier: StrainTier; bonuses: StrainBonus[]; rerolls: number }

export interface CaptainRecord { name: string; shelf: number; batch: number; monarchIndex: number }

export interface PermanentProgress {
  trialsWon: Trial[];
  mother: number;
  bakes: number;
  loaves: Loaf[];
  bakeryWindow: { slot: number; loaf: Loaf }[];
  arrangements: BakeryArrangement[];
  breadLineKind: LoafKind | null;
  bakedDoctrines: Doctrine[];
  heritage: Record<HeritageName, number>;
  hasReturnedFromAway: boolean;
  discoveredStrain: boolean;
  nextStrainId: number;
  spores: number;
  strainShelf: Strain[];
  activeStrains: Strain[];
  keepsakeStrains: Strain[];
  monarchGrudges: boolean[];
  lastStrainDrop: { name: string; spores: number } | null;
  wall: CaptainRecord[];
  festivalStarted: boolean;
  festivalMode: boolean;
}

export interface RaisinTimer {
  rng: Rng;
  remainingTicks: number;
  carryMicros: number;
  pending: boolean;
}

export interface MinuteProgress {
  raisin: RaisinTimer;
  boost: { job: WorkerJob; ticks: number } | null;
  raisinsCaught: number;
  splits: Partial<Record<number, number>>;
  bestSplits: Partial<Record<number, number>>;
  highRate: number;
  highRateTick: number;
  bestRate: number;
}

export function newMinuteProgress(seed: number): MinuteProgress {
  return {
    raisin: { rng: makeRng(seed ^ RAISIN_RNG_SALT), remainingTicks: 0, carryMicros: 0, pending: false },
    boost: null, raisinsCaught: 0, splits: {}, bestSplits: {}, highRate: 0, highRateTick: 0, bestRate: 0,
  };
}

export interface GameState {
  daily: DailyFlour;
  milestones: Milestones;
  automation: AutomationSettings;
  trialClass: Trial | null;
  trialRecords: Partial<Record<Trial | "Main", { splits: MinuteProgress["splits"]; rate: number }>>;
  activeTrial: Trial | null;
  version: number;
  feast: { used: boolean; remainingTicks: number };
  minute: MinuteProgress;
  saveCounter: number;
  lastSeenMs: number;
  flavor: number;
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
  fridge: FridgeState;
  bestShelf: number;
  permanent: PermanentProgress;
  buildings: Record<BuildingName, number>;
  hydration: number;
  treatises: number;
  peakFlour: number;
  murmursEver: number;
  revealed: Tab[];
  feedTimes: number[];
  tallies: { devotion: number; thought: number; valour: number };
  devotionBursts: number;
  doctrine: Doctrine | null;
}

export function emptyJobs(): GameState["jobs"] {
  return { miller: 0, ponderer: 0, enzymer: 0, fermenter: 0, sourer: 0 };
}

export interface AutomationSettings {
  ratioKeeper: boolean;
  ratios: Record<WorkerJob, number>;
  buildersHand: boolean;
  steward: boolean;
  bakersTimer: boolean;
  bakeShelf: number;
}

export function newAutomation(): AutomationSettings {
  return { ratioKeeper: false, ratios: emptyJobs(), buildersHand: false, steward: false, bakersTimer: false, bakeShelf: AUTOMATION_DEFAULT_BAKE_SHELF };
}

export function emptyBuildings(): GameState["buildings"] {
  return Object.fromEntries(BUILDING_NAMES.map(name => [name, 0])) as GameState["buildings"];
}

export function workerCount(state: GameState): number {
  return WORKER_JOBS.reduce((total, job) => total + state.jobs[job], 0);
}

export function committedGuards(state: GameState): number {
  return state.fridge.squad?.guards ?? 0;
}

export function newFridge(): FridgeState {
  return {
    shelf: 1, jar: 1, moldHp: MOLD_BASE_HP, bankedMother: 0, squad: null, restTicks: 0,
    losses: 0, lastLoss: null, overrideUsed: false,
    gear: { "Acid Spears": 0, "Crust Shields": 0 }, foray: null, monarchResult: null,
  };
}

export function emptyHeritage(): PermanentProgress["heritage"] {
  return Object.fromEntries(HERITAGE_NAMES.map(name => [name, 0])) as PermanentProgress["heritage"];
}

export function newPermanentProgress(): PermanentProgress {
  return { trialsWon: [], mother: 0, bakes: 0, loaves: [], bakeryWindow: [], arrangements: [], breadLineKind: null, bakedDoctrines: [], heritage: emptyHeritage(),
    hasReturnedFromAway: false, discoveredStrain: false, nextStrainId: 1, spores: 0,
    strainShelf: [], activeStrains: [], keepsakeStrains: [], monarchGrudges: Array<boolean>(MONARCH_COUNT).fill(false), lastStrainDrop: null,
    wall: [], festivalStarted: false, festivalMode: false };
}

export function newGame(seed: number): GameState {
  if (!Number.isSafeInteger(seed)) throw new RangeError("Seed must be a safe integer");
  return {
    version: SAVE_VERSION,
    daily: newDailyFlour(),
    milestones: newMilestones(),
    automation: newAutomation(),
    activeTrial: null,
    trialClass: null,
    trialRecords: {},
    feast: { used: false, remainingTicks: 0 },
    minute: newMinuteProgress(seed),
    saveCounter: 0,
    lastSeenMs: 0,
    flavor: 0,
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
    fridge: newFridge(),
    bestShelf: 0,
    permanent: newPermanentProgress(),
    buildings: emptyBuildings(),
    hydration: DEFAULT_HYDRATION,
    treatises: 0,
    peakFlour: 0,
    murmursEver: 0,
    revealed: [...STARTING_TABS],
    feedTimes: [],
    tallies: { devotion: 0, thought: 0, valour: 0 },
    devotionBursts: 0,
    doctrine: null,
  };
}

function assertAmount(value: number, field: string): void {
  if (!Number.isFinite(value) || value < 0 || value > VALUE_CAP) {
    throw new RangeError(`${field} must be a finite amount between 0 and ${VALUE_CAP}`);
  }
}

function assertGuardStats(stats: GuardStats, field: string): void {
  assertAmount(stats.attack, `${field}.attack`);
  assertAmount(stats.maxHp, `${field}.maxHp`);
  if (stats.attack === 0 || stats.maxHp === 0) throw new RangeError(`${field} must have positive attack and HP`);
}

function assertFridge(state: GameState): void {
  const fridge = state.fridge;
  if (!Number.isSafeInteger(fridge.shelf) || fridge.shelf < 1 || fridge.shelf > MAX_FRIDGE_SHELF) {
    throw new RangeError("Invalid fridge shelf");
  }
  if (!Number.isSafeInteger(fridge.jar) || fridge.jar < 1 || fridge.jar > JARS_PER_SHELF) {
    throw new RangeError("Invalid fridge jar");
  }
  assertAmount(fridge.moldHp, "fridge.moldHp");
  assertAmount(fridge.bankedMother, "fridge.bankedMother");
  if (fridge.moldHp === 0 && (fridge.shelf !== MAX_FRIDGE_SHELF || fridge.jar !== JARS_PER_SHELF
      || fridge.restTicks !== 0 || fridge.losses !== 0)) throw new RangeError("Only the final cleared mold has zero HP");
  for (const gear of GEAR_NAMES) {
    if (!Number.isSafeInteger(fridge.gear[gear]) || fridge.gear[gear] < 0) throw new RangeError(`Invalid ${gear} level`);
  }
  if (!Number.isSafeInteger(fridge.restTicks) || fridge.restTicks < 0 || fridge.restTicks > SQUAD_REST_TICKS) {
    throw new RangeError("Invalid squad recovery time");
  }
  if (!Number.isSafeInteger(fridge.losses) || fridge.losses < 0 || fridge.losses > MORALE_LOSSES
      || (fridge.losses === 0) !== (fridge.lastLoss === null) || (fridge.restTicks > 0 && fridge.losses === 0)
      || (fridge.overrideUsed && fridge.losses < MORALE_LOSSES)) {
    throw new RangeError("Invalid squad morale");
  }
  if (fridge.lastLoss) assertGuardStats(fridge.lastLoss, "fridge.lastLoss");
  const squad = fridge.squad;
  if (!squad) return;
  assertGuardStats(squad, "fridge.squad");
  assertAmount(squad.hp, "fridge.squad.hp");
  if (squad.hp === 0 || squad.hp > squad.maxHp || fridge.restTicks > 0 || (fridge.moldHp === 0 && !fridge.foray)) {
    throw new RangeError("Invalid active squad HP or recovery time");
  }
  if (!Number.isSafeInteger(squad.guards) || squad.guards < 1 || squad.guards > state.cells - workerCount(state)) {
    throw new RangeError("Squad and job assignments exceed cells");
  }
}

export function assertPlayableState(state: GameState): void {
  assertDailyFlour(state.daily);
  assertMilestones(state.milestones);
  if (state.activeTrial !== null && !Object.hasOwn(TRIAL_OPEN_SHELF, state.activeTrial)) throw new RangeError("Unknown active Trial");
  if (state.trialClass !== null && !Object.hasOwn(TRIAL_OPEN_SHELF, state.trialClass)) throw new RangeError("Unknown Trial class");
  if (state.activeTrial !== null && state.activeTrial !== state.trialClass) throw new RangeError("Active Trial differs from batch class");
  if (!Array.isArray(state.permanent.trialsWon) || new Set(state.permanent.trialsWon).size !== state.permanent.trialsWon.length
      || state.permanent.trialsWon.some(trial => !Object.hasOwn(TRIAL_OPEN_SHELF, trial))) throw new RangeError("Invalid Trials won");
  if (typeof state.permanent.festivalStarted !== "boolean" || typeof state.permanent.festivalMode !== "boolean") {
    throw new TypeError("Invalid Festival flags");
  }
  if (state.permanent.festivalMode && !state.permanent.festivalStarted) {
    throw new RangeError("festivalMode cannot be enabled before Festival starts");
  }
  for (const name of RESOURCE_NAMES) assertAmount(state.resources[name], `resources.${name}`);
  assertAmount(state.cells, "cells");
  assertAmount(state.housing, "housing");
  assertAmount(state.flourCap, "flourCap");
  assertAmount(state.flavor, "flavor");
  assertAmount(state.permanent.mother, "permanent.mother");
  if (!Number.isSafeInteger(state.permanent.bakes) || state.permanent.bakes < 0) throw new RangeError("Invalid bake count");
  for (const [name, value] of Object.entries(state.tallies)) assertAmount(value, `tallies.${name}`);
  assertAmount(state.devotionBursts, "devotionBursts");
  if (state.devotionBursts > state.tallies.devotion) throw new RangeError("Devotion credits exceed successful Feeds");
  if (state.doctrine !== null && !DOCTRINE_NAMES.includes(state.doctrine)) throw new RangeError("Unknown doctrine");
  for (const job of WORKER_JOBS) {
    if (!Number.isSafeInteger(state.jobs[job]) || state.jobs[job] < 0) throw new RangeError(`Invalid ${job} count`);
  }
  if (!Number.isSafeInteger(workerCount(state))) throw new RangeError("Invalid total worker count");
  if (!Number.isSafeInteger(state.guardTarget) || state.guardTarget < 0) throw new RangeError("Invalid guard target");
  assertFridge(state);
  if (!Number.isSafeInteger(state.bestShelf) || state.bestShelf < 0 || state.bestShelf > MAX_FRIDGE_SHELF) {
    throw new RangeError("Invalid best shelf");
  }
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
  const { raisin, boost, splits, bestSplits } = state.minute;
  if (!Number.isSafeInteger(raisin.rng.state) || raisin.rng.state < 0 || raisin.rng.state > MAX_RNG_STATE
      || !Number.isSafeInteger(raisin.remainingTicks) || raisin.remainingTicks < 0 || raisin.remainingTicks > RAISIN_MAX_TICKS
      || !Number.isSafeInteger(raisin.carryMicros) || raisin.carryMicros < 0 || raisin.carryMicros >= STEP_MICROS
      || typeof raisin.pending !== "boolean" || (raisin.pending && raisin.remainingTicks !== 0)) {
    throw new RangeError("Invalid raisin timer");
  }
  if (boost && (!WORKER_JOBS.includes(boost.job) || !Number.isSafeInteger(boost.ticks)
      || boost.ticks < 1 || boost.ticks > RAISIN_BOOST_TICKS)) throw new RangeError("Invalid raisin job boost");
  for (const [name, values] of [["splits", splits], ["bestSplits", bestSplits]] as const) {
    for (const [key, tick] of Object.entries(values)) {
      const shelf = Number(key);
      if (String(shelf) !== key || !Number.isSafeInteger(shelf) || shelf < SPLIT_SHELF_INTERVAL
          || shelf > MAX_FRIDGE_SHELF || shelf % SPLIT_SHELF_INTERVAL !== 0
          || tick === undefined || !Number.isSafeInteger(tick) || tick < 1 || (name === "splits" && tick > state.ticks)) {
        throw new RangeError(`Invalid ${name} record`);
      }
    }
  }
  for (const [name, rate] of [["highRate", state.minute.highRate], ["bestRate", state.minute.bestRate]] as const) {
    assertAmount(rate, `minute.${name}`);
  }
  if (!Number.isSafeInteger(state.minute.raisinsCaught) || state.minute.raisinsCaught < 0
      || !Number.isSafeInteger(state.minute.highRateTick) || state.minute.highRateTick < 0
      || state.minute.highRateTick > state.ticks) throw new RangeError("Invalid minute progress");
  if (state.feedTimes.length > FEED_MAX_PER_SECOND) throw new RangeError("Too many Feed timestamps");
  let previous = 0;
  for (const time of state.feedTimes) {
    if (!Number.isSafeInteger(time) || time < previous) throw new RangeError("Invalid Feed timestamps");
    previous = time;
  }
}
