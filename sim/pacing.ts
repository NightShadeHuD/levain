import { feed, setHydration } from "../src/core/actions";
import { bake, quoteBake } from "../src/core/bake";
import { buy } from "../src/core/buildings";
import { GEAR_NAMES, RESEARCH, WORKER_JOBS, type HeritageName, type ResearchName } from "../src/core/data";
import { buyGear, clearedShelf, mayBake, moldStats, proposedSquad } from "../src/core/fridge";
import { buyHeritage, heritageBonus, retainedResearch } from "../src/core/heritage";
import { assign } from "../src/core/jobs";
import { buyResearch, hasResearch } from "../src/core/research";
import { isShown } from "../src/core/reveal";
import { committedGuards, newGame, type GameState } from "../src/core/state";
import { batchSeconds, step } from "../src/core/step";

const MINUTE = 60;
const FEED_INTERVAL = 5;
const DECISION_INTERVAL = 10;
const FIRST_HOUR = 60 * MINUTE;
const MAX_BATCH = 120 * MINUTE;
const BATCHES = 10;
const SEED = 1;
const RESEARCH_ORDER: readonly ResearchName[] = [
  "Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Levain Build", "Gluten Weaving", "Stretch and Fold",
  "Scoring", "Lamination", "Writing in Foam", "Hydration", "Open Crumb", "Oven Spring", "Grinding Stones", "Banneton", "Autolyse",
];

interface BatchReport {
  fermentation: number;
  fridge: number;
  shelfTen: number;
  duration: number;
  shelf: number;
  cells: number;
  housing: number;
  belowHalfLongest: number;
  mother: number;
}

export interface PacingReport {
  batches: BatchReport[];
  firstHour: BatchReport;
  completedBakes: number;
  firstHeritageLevels: number;
}

function research(state: GameState) {
  for (const name of RESEARCH_ORDER) {
    if (hasResearch(state, name)) continue;
    const { requires } = RESEARCH[name];
    if (requires && !hasResearch(state, requires)) continue;
    if (!buyResearch(state, name)) break;
  }
}

function build(state: GameState) {
  if (state.cells >= state.housing - 8) {
    if (!buy(state, "Crumb Cathedral") && !buy(state, "Gluten Hall")) buy(state, "Bubble");
  }
  if (state.cells >= state.housing / 2) buy(state, "Warm Spot");
  if (state.buildings["Warm Spot"] >= 3) buy(state, "Archive");
}

function guardTarget(state: GameState): number {
  if (!hasResearch(state, "Acid Wall") || state.cells < state.housing / 2) return 0;
  const limit = Math.floor(state.cells * 0.55);
  if (limit < 2) return 0;
  const stats = proposedSquad({ ...state, guardTarget: limit });
  const { hp, attack } = moldStats(state.fridge.shelf, state.fridge.jar);
  if (stats.attack * stats.maxHp < hp * attack * 1.15) return 0;
  return limit;
}

function staff(state: GameState) {
  const guards = guardTarget(state);
  assign(state, "guard", guards);
  const workers = Math.floor(state.cells) - Math.max(guards, committedGuards(state));
  const learned = hasResearch(state, "Fermentation");
  const desired = {
    ponderer: learned ? Math.max(1, Math.floor(workers * 0.30)) : Math.min(3, workers),
    enzymer: hasResearch(state, "Diastase") ? Math.max(1, Math.floor(workers * 0.18)) : 0,
    miller: learned ? Math.floor(workers * 0.19) : 0,
    fermenter: learned ? Math.floor(workers * 0.15) : 0,
    sourer: hasResearch(state, "Symbiosis") ? Math.floor(workers * 0.08) : 0,
  };
  for (const job of WORKER_JOBS) if (desired[job] < state.jobs[job]) assign(state, job, desired[job]);
  for (const job of WORKER_JOBS) if (desired[job] > state.jobs[job]) assign(state, job, desired[job]);
}

function playBatch(state: GameState, realStart: number, stopWhenEligible: boolean, budget: number): BatchReport {
  let fermentation = hasResearch(state, "Fermentation") ? 0 : Infinity;
  let fridge = hasResearch(state, "Acid Wall") ? 0 : Infinity;
  let shelfTen = Infinity;
  let belowHalf = 0;
  let belowHalfLongest = 0;
  for (let elapsed = 0; elapsed < budget; elapsed += FEED_INTERVAL) {
    if (state.resources.flour < state.flourCap / 2) feed(state, (realStart + elapsed) * 1000);
    if (elapsed % DECISION_INTERVAL === 0 && isShown(state, "Work")) {
      research(state);
      build(state);
      if (hasResearch(state, "Hydration")) setHydration(state, 1.3);
      for (const gear of GEAR_NAMES) buyGear(state, gear);
      if (state.fridge.gear["Crust Shields"] >= 4) buy(state, "Acid Bastion");
      staff(state);
      if (hasResearch(state, "Fermentation")) fermentation = Math.min(fermentation, batchSeconds(state));
      if (hasResearch(state, "Acid Wall")) fridge = Math.min(fridge, batchSeconds(state));
    }
    for (let seconds = 0; seconds < FEED_INTERVAL; seconds += 1) {
      step(state, 1);
      belowHalf = state.cells < state.housing / 2 ? belowHalf + 1 : 0;
      belowHalfLongest = Math.max(belowHalfLongest, belowHalf);
      if (mayBake(state)) {
        shelfTen = Math.min(shelfTen, batchSeconds(state));
        if (stopWhenEligible) break;
      }
    }
    if (stopWhenEligible && mayBake(state)) break;
  }
  return {
    fermentation, fridge, shelfTen, belowHalfLongest, duration: batchSeconds(state),
    shelf: clearedShelf(state.fridge), cells: state.cells, housing: state.housing,
    mother: quoteBake(state)?.motherClaimed ?? 0,
  };
}

function buyBetweenBatches(state: GameState) {
  const priorities: readonly HeritageName[] = state.permanent.bakes === 1
    ? ["Insight", "Vigor", "Appetite", "Insight", "Acidity"]
    : ["Memory", "Head Start", "Insight", "Vigor", "Thrift", "Acidity", "Crust", "Sharing", "Appetite"];
  for (const name of priorities) buyHeritage(state, name);
}

export function runPacing(): PacingReport {
  const firstHour = playBatch(newGame(SEED), 0, false, FIRST_HOUR);
  const batches: BatchReport[] = [];
  let state = newGame(SEED);
  let realStart = 0;
  let firstHeritageLevels = 0;
  for (let index = 0; index < BATCHES; index += 1) {
    const batch = playBatch(state, realStart, index < 2, index < 2 ? MAX_BATCH : FIRST_HOUR);
    batches.push(batch);
    const limit = heritageBonus(state, "Memory");
    const selection = RESEARCH_ORDER.filter(name => hasResearch(state, name)).slice(0, limit);
    const kept = retainedResearch(state, selection);
    if (!kept) throw new Error("Pacing policy chose incomplete Memory prerequisites");
    const result = bake(state, kept);
    if (!result) break;
    state = result.next;
    buyBetweenBatches(state);
    if (index === 0) firstHeritageLevels = Object.values(state.permanent.heritage).reduce((total, level) => total + level, 0);
    realStart += batch.duration + FEED_INTERVAL;
  }
  return { batches, firstHour, completedBakes: state.permanent.bakes, firstHeritageLevels };
}

export function verdict(report: PacingReport): string[] {
  const first = report.batches[0];
  if (!first) return ["No batch was measured"];
  const second = report.batches[1];
  let best = 0;
  let improvements = 0;
  for (const batch of report.batches) {
    if (batch.shelf > best) improvements += 1;
    best = Math.max(best, batch.shelf);
  }
  const checks: [boolean, string][] = [
    [first.fermentation >= 2 * MINUTE && first.fermentation <= 6 * MINUTE, "Fermentation must open in 2–6 minutes"],
    [first.fridge >= 8 * MINUTE && first.fridge <= 15 * MINUTE, "The Fridge must open in 8–15 minutes"],
    [first.shelfTen >= 30 * MINUTE && first.shelfTen <= 60 * MINUTE, "The first bake must be possible in 30–60 minutes"],
    [report.firstHeritageLevels >= 4, "The first bake must fund four Heritage levels"],
    [second !== undefined && second.shelfTen <= first.shelfTen * 0.8, "The second batch must reach shelf 10 at least 20% sooner"],
    [report.completedBakes === BATCHES && improvements >= 7, "The best shelf must rise in at least seven of ten bakes"],
    [report.firstHour.belowHalfLongest <= 5 * MINUTE, "The population must recover from below half housing within five minutes"],
  ];
  return checks.filter(([passed]) => !passed).map(([, problem]) => problem);
}

export function printPacing(): number {
  const report = runPacing();
  const minutes = (time: number) => Number.isFinite(time) ? (time / MINUTE).toFixed(2) : "missed";
  for (const [index, batch] of report.batches.entries()) {
    console.log(`Batch ${index + 1}: Fermentation ${minutes(batch.fermentation)}m, Fridge ${minutes(batch.fridge)}m, shelf 10 ${minutes(batch.shelfTen)}m, cleared ${batch.shelf}, ${batch.mother.toFixed(2)} Mother, ${Math.floor(batch.cells)}/${batch.housing} cells`);
  }
  console.log(`First hour: ${Math.floor(report.firstHour.cells)}/${report.firstHour.housing} cells, longest below half ${minutes(report.firstHour.belowHalfLongest)}m`);
  console.log(`Completed ${report.completedBakes} bakes. The first paid for ${report.firstHeritageLevels} Heritage levels.`);
  const failures = verdict(report);
  if (failures.length === 0) console.log("pacing: all targets met");
  else for (const problem of failures) console.error(`pacing: ${problem}`);
  return failures.length === 0 ? 0 : 1;
}
