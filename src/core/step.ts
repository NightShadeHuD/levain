import {
  AUTOMATION_BUILDER_SHELF, AUTOMATION_RATIO_BAKES, CHRONICLE_PAGES, CRUMB_SHOTS, FEAST_JOB_FACTOR,
  MAX_ADVANCE_SECONDS, MICROS_PER_SECOND, RESEARCH, RESEARCH_NAMES, STEP_MICROS, TRIAL_RULES, type ResearchName,
} from "./data";
import { settleDoctrine } from "./doctrine";
import { quotedMother } from "./bake";
import { buildingPrices } from "./buildings";
import { runFridgeTick } from "./fridge";
import { createJobStepCache, runJobsTick, syncJobStepCache } from "./jobs";
import { updateReveal } from "./reveal";
import { hasResearch, researchCost } from "./research";
import { tickRaisinTimer } from "./raisins";
import { recordMotherRate } from "./splits";
import { assertPlayableState, committedGuards, type GameState } from "./state";
import { runTrialTick } from "./trials";
import { runAutomationTick } from "./automation";
import { updateMilestones } from "./milestones";

const TICK_MILESTONE_METRICS = ["cells", "flour", "murmurs"] as const;

function nextMetricThreshold(state: GameState, metric: "cells" | "flour" | "murmurs"): number {
  let min = Infinity;
  for (const rule of CRUMB_SHOTS) {
    if (rule.metric === metric && rule.at < min && !state.milestones.shots.includes(rule.id)) min = rule.at;
  }
  for (const rule of CHRONICLE_PAGES) {
    if (rule.metric === metric && rule.at < min && !state.milestones.pages.includes(rule.id)) min = rule.at;
  }
  return min;
}

function housingThresholds(state: GameState) {
  let minRise = Infinity;
  let cathedralRise = Infinity;
  let cathedralTang = Infinity;
  if (hasResearch(state, "Fermentation") && state.buildings.Bubble < Number.MAX_SAFE_INTEGER) {
    const price = buildingPrices(state, "Bubble")[0]?.price;
    if (price !== null && price !== undefined) minRise = Math.min(minRise, price);
  }
  if (state.activeTrial !== "Rye") {
    if (hasResearch(state, "Gluten Weaving") && state.buildings["Gluten Hall"] < Number.MAX_SAFE_INTEGER) {
      const price = buildingPrices(state, "Gluten Hall")[0]?.price;
      if (price !== null && price !== undefined) minRise = Math.min(minRise, price);
    }
    if (hasResearch(state, "Open Crumb") && state.buildings["Crumb Cathedral"] < Number.MAX_SAFE_INTEGER) {
      const prices = buildingPrices(state, "Crumb Cathedral");
      const rise = prices[0]?.price;
      const tang = prices[1]?.price;
      if (rise !== null && rise !== undefined && tang !== null && tang !== undefined) {
        cathedralRise = rise;
        cathedralTang = tang;
      }
    }
  }
  return { minRise, cathedralRise, cathedralTang };
}

function nextStewardCost(state: GameState): { resource: "flour" | "sugar" | "rise" | "tang" | "murmurs" | "crackers"; amount: number } | null {
  const next: ResearchName | undefined = RESEARCH_NAMES.find(name => !hasResearch(state, name));
  if (!next) return null;
  const { requires } = RESEARCH[next];
  if (requires && !hasResearch(state, requires)) return null;
  return researchCost(state, next);
}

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

  if (completeTicks > 0) {
    const jobCache = createJobStepCache(state);
    let nextCellsAt = Infinity;
    let nextFlourAt = Infinity;
    let nextMurmursAt = Infinity;
    const ratioActive = state.automation.ratioKeeper && state.permanent.bakes >= AUTOMATION_RATIO_BAKES;
    let lastRatioAvailable = -1;
    let lastRatioResearchLen = -1;
    let lastRatioHasRoom: boolean | null = null;
    let builderKey = "";
    let builderThresholds = { minRise: Infinity, cathedralRise: Infinity, cathedralTang: Infinity };
    let stewardResearchLen = -1;
    let stewardDoctrine: GameState["doctrine"] | undefined;
    let stewardCost: ReturnType<typeof nextStewardCost> = null;

    for (let remaining = completeTicks; remaining !== 0; remaining -= 1) {
      const prevCells = state.cells;
      const prevPeakFlour = state.peakFlour;
      const prevMurmurs = state.murmursEver;
      const feasting = mode === "active" && state.feast.remainingTicks > 0;
      syncJobStepCache(jobCache, state);
      runJobsTick(state, feasting ? FEAST_JOB_FACTOR : 1, mode === "active", jobCache);
      if (feasting) state.feast.remainingTicks -= 1;
      else runFridgeTick(state, mode === "away");
      runTrialTick(state, mode === "away");

      const guardReserve = Math.max(state.guardTarget, committedGuards(state));
      const available = ratioActive
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(state.cells - guardReserve)))
        : 0;
      const hasRoom = ratioActive && Math.floor(state.cells) < state.housing;
      const needsRatio = ratioActive
        && (available !== lastRatioAvailable || state.research.length !== lastRatioResearchLen || hasRoom !== lastRatioHasRoom);
      let needsBuilder = false;
      if (state.automation.buildersHand && state.bestShelf >= AUTOMATION_BUILDER_SHELF) {
        const nextBuilderKey = `${state.research.length}/${state.buildings.Bubble}/${state.buildings["Gluten Hall"]}/${state.buildings["Crumb Cathedral"]}`;
        if (nextBuilderKey !== builderKey) {
          builderKey = nextBuilderKey;
          builderThresholds = housingThresholds(state);
        }
        needsBuilder = state.resources.rise >= builderThresholds.minRise
          || (state.resources.rise >= builderThresholds.cathedralRise && state.resources.tang >= builderThresholds.cathedralTang);
      }
      let needsSteward = false;
      if (state.automation.steward && state.permanent.trialsWon.includes("Neglect")) {
        if (stewardResearchLen !== state.research.length || stewardDoctrine !== state.doctrine) {
          stewardResearchLen = state.research.length;
          stewardDoctrine = state.doctrine;
          stewardCost = nextStewardCost(state);
        }
        needsSteward = stewardCost !== null && state.resources[stewardCost.resource] >= stewardCost.amount;
      }
      if (needsRatio || needsBuilder || needsSteward) {
        const researchLenBefore = state.research.length;
        runAutomationTick(state);
        if (ratioActive) {
          lastRatioAvailable = available;
          lastRatioResearchLen = researchLenBefore;
          lastRatioHasRoom = hasRoom;
        }
      }

      state.ticks += 1;
      settleDoctrine(state);
      const boost = state.minute.boost;
      if (boost && --boost.ticks === 0) state.minute.boost = null;
      const motherClaimed = quotedMother(state);
      if (motherClaimed !== null && motherClaimed > 0) recordMotherRate(state, motherClaimed);
      if (remaining === completeTicks
          || (state.cells !== prevCells && state.cells >= nextCellsAt)
          || (state.peakFlour !== prevPeakFlour && state.peakFlour >= nextFlourAt)
          || (state.murmursEver !== prevMurmurs && state.murmursEver >= nextMurmursAt)) {
        updateMilestones(state, TICK_MILESTONE_METRICS);
        nextCellsAt = nextMetricThreshold(state, "cells");
        nextFlourAt = nextMetricThreshold(state, "flour");
        nextMurmursAt = nextMetricThreshold(state, "murmurs");
      }
    }
  }
  for (let tick = 0; tick < raisinTicks; tick += 1) tickRaisinTimer(state.minute.raisin, true);
  if (visibleActive) state.minute.raisin.carryMicros = raisinElapsed % STEP_MICROS;
  state.carryMicros = elapsed % STEP_MICROS;
  updateReveal(state);
}
