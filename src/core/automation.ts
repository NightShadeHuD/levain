import { AUTOMATION_RATIO_MAX, BAKE_ELIGIBLE_SHELF, BUILDINGS, BUILDING_NAMES, JOB_REQUIREMENTS, MAX_FRIDGE_SHELF, RESEARCH_NAMES, WORKER_JOBS, type WorkerJob } from "./data";
import { buildingPrices, buy } from "./buildings";
import { canAfford } from "./cost";
import { assign } from "./jobs";
import { buyResearch, hasResearch } from "./research";
import { committedGuards, type AutomationSettings, type GameState } from "./state";
import { AUTOMATION_BUILDER_SHELF, AUTOMATION_RATIO_BAKES, AUTOMATION_TIMER_BAKES } from "./data";

export type AutomationHelper = Exclude<keyof AutomationSettings, "ratios" | "bakeShelf">;

export function helpersUnlocked(state: GameState): Record<AutomationHelper, boolean> {
  return { ratioKeeper: state.permanent.bakes >= AUTOMATION_RATIO_BAKES, buildersHand: state.bestShelf >= AUTOMATION_BUILDER_SHELF,
    steward: state.permanent.trialsWon.includes("Neglect"), bakersTimer: state.permanent.bakes >= AUTOMATION_TIMER_BAKES };
}

export function setAutomationEnabled(state: GameState, helper: AutomationHelper, enabled: boolean): boolean {
  if (!Object.hasOwn(helpersUnlocked(state), helper) || typeof enabled !== "boolean" || (enabled && !helpersUnlocked(state)[helper])) return false;
  state.automation[helper] = enabled;
  return true;
}

export function setJobRatio(state: GameState, job: WorkerJob, ratio: number): boolean {
  if (!WORKER_JOBS.includes(job) || !validRatio(ratio)) return false;
  state.automation.ratios[job] = ratio;
  return true;
}

function validRatio(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= AUTOMATION_RATIO_MAX && !Object.is(value, -0);
}

export function setBakeShelf(state: GameState, shelf: number): boolean {
  if (!Number.isSafeInteger(shelf) || shelf < BAKE_ELIGIBLE_SHELF || shelf > MAX_FRIDGE_SHELF) return false;
  state.automation.bakeShelf = shelf;
  return true;
}

function keepRatios(state: GameState): void {
  const ratios = WORKER_JOBS.map(job => {
    const required = JOB_REQUIREMENTS[job];
    return (required && !hasResearch(state, required)) || (job === "ponderer" && state.activeTrial === "Neglect") ? 0 : state.automation.ratios[job];
  });
  if (ratios.some(value => !validRatio(value))) return;
  const total = ratios.reduce((sum, value) => sum + value, 0);
  if (total === 0) return;
  const guardReserve = Math.max(state.guardTarget, committedGuards(state));
  const available = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(state.cells - guardReserve)));
  const reserveIdle = Math.floor(state.cells) < state.housing && available >= 1 && (guardReserve === 0 || available > 1);
  const assignable = BigInt(reserveIdle ? available - 1 : available);
  const denominator = BigInt(total);
  const shares = ratios.map((ratio, index) => ({ index, count: assignable * BigInt(ratio) / denominator, remainder: assignable * BigInt(ratio) % denominator }));
  let left = assignable - shares.reduce((sum, share) => sum + share.count, 0n);
  const ranked = [...shares].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1);
  for (const share of ranked) {
    if (left === 0n) break;
    share.count += 1n;
    left -= 1n;
  }
  for (const job of WORKER_JOBS) assign(state, job, 0);
  for (const share of shares) assign(state, WORKER_JOBS[share.index]!, Number(share.count));
}

export function runAutomationTick(state: GameState): void {
  const unlocked = helpersUnlocked(state);
  if (state.automation.ratioKeeper && unlocked.ratioKeeper) keepRatios(state);
  if (state.automation.buildersHand && unlocked.buildersHand) {
    const candidates = BUILDING_NAMES.filter(name => BUILDINGS[name].effect.kind === "housing"
      && hasResearch(state, BUILDINGS[name].research)
      && !(state.activeTrial === "Rye" && name !== "Bubble"))
      .map(name => ({ name, prices: buildingPrices(state, name) }))
      .filter(({ name, prices }) => state.buildings[name] < Number.MAX_SAFE_INTEGER && prices.every(({ resource, price }) => price !== null && canAfford(state.resources[resource], price)))
      .map(({ name, prices }) => ({ name, total: prices.reduce((sum, entry) => sum + entry.price!, 0) }))
      .sort((a, b) => a.total - b.total);
    if (candidates[0]) buy(state, candidates[0].name);
  }
  if (state.automation.steward && unlocked.steward) {
    const next = RESEARCH_NAMES.find(name => !hasResearch(state, name));
    if (next) buyResearch(state, next);
  }
}
