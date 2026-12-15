import { BAKE_FLAVOR_CAP, BAKERY_RACK_LIMIT, LOAF_REFUND_FACTOR, STARTING_CELLS, VALUE_CAP, type ResearchName, type Tab } from "./data";
import { clearedShelf, mayBake } from "./fridge";
import { heritageBonus, retainedResearch } from "./heritage";
import { recordBakeReveal, recordShelfMilestone, revealTab, updateReveal } from "./reveal";
import { assertPlayableState, newGame, type GameState, type Loaf } from "./state";
import { carryMinuteProgress } from "./splits";
import { strainSporeValue } from "./strains";
import { TRIAL_LOAVES } from "./data";
import { type Trial } from "./data";
import { canStartTrial } from "./trials";
import { helpersUnlocked } from "./automation";
import { recordSuccessfulBake, updateMilestones } from "./milestones";

const lastingTabs: readonly Tab[] = ["Heritage", "Trials", "Strains", "Bakery", "Chronicle", "Crumb Shots"];

export function bakerTimerReady(state: GameState, mode: "active" | "away" = "active", visible = true): boolean {
  return mode === "active" && visible && state.automation.bakersTimer && helpersUnlocked(state).bakersTimer
    && clearedShelf(state.fridge) >= state.automation.bakeShelf && quoteBake(state) !== null;
}

export function quotedMother(state: GameState): number | null {
  if (!mayBake(state)) return null;
  if (!Number.isSafeInteger(state.permanent.bakes + 1)) return null;
  const flavor = Math.min(state.flavor, BAKE_FLAVOR_CAP) / BAKE_FLAVOR_CAP;
  return Math.min(VALUE_CAP, state.fridge.bankedMother * (1 + flavor));
}

export function quoteBake(state: GameState): Loaf | null {
  const motherClaimed = quotedMother(state);
  if (motherClaimed === null) return null;
  return {
    id: state.permanent.bakes + 1,
    kind: state.activeTrial === null ? "Boule" : TRIAL_LOAVES[state.activeTrial],
    size: clearedShelf(state.fridge),
    motherClaimed,
  };
}

export interface BakeResult {
  next: GameState;
  loaf: Loaf;
  sale: { loaf: Loaf; refund: number } | null;
}

export function bake(state: GameState, memory: readonly ResearchName[] = [], trial: Trial | null = null): BakeResult | null {
  assertPlayableState(state);
  const loaf = quoteBake(state);
  const retained = retainedResearch(state, memory);
  if (!loaf || retained === null) return null;
  if (trial !== null && !canStartTrial(state, trial, retained as ResearchName[])) return null;
  const milestoneState = { ...state, revealed: [...state.revealed], milestones: structuredClone(state.milestones) };
  recordSuccessfulBake(milestoneState);
  const carried = carryMinuteProgress(state, loaf.motherClaimed);
  const trialRecords = structuredClone(state.trialRecords);
  trialRecords[state.trialClass ?? "Main"] = { splits: { ...carried.bestSplits }, rate: carried.bestRate };
  const comparison = trialRecords[trial ?? "Main"];

  const rack = [...state.permanent.loaves.map(saved => ({ ...saved })), loaf];
  let sale: BakeResult["sale"] = null;
  if (rack.length > BAKERY_RACK_LIMIT) {
    const smallest = rack.reduce((smallest, loaf) => loaf.size < smallest.size || (loaf.size === smallest.size && loaf.id < smallest.id) ? loaf : smallest);
    rack.splice(rack.indexOf(smallest), 1);
    sale = { loaf: smallest, refund: smallest.motherClaimed * LOAF_REFUND_FACTOR };
  }
  const bakedDoctrines = new Set(state.permanent.bakedDoctrines);
  if (state.doctrine) bakedDoctrines.add(state.doctrine);
  const nextCells = STARTING_CELLS + heritageBonus(state, "Head Start");
  const shelfSpores = state.permanent.strainShelf.reduce((total, strain) => total + strainSporeValue(strain.tier), 0);
  const copyStrains = (strains: GameState["permanent"]["activeStrains"]) => strains.map(strain => ({
    ...strain, bonuses: strain.bonuses.map(bonus => ({ ...bonus })),
  }));
  const next: GameState = {
    ...newGame(state.rng.state),
    daily: { ...state.daily },
    milestones: milestoneState.milestones,
    automation: { ...state.automation, ratios: { ...state.automation.ratios } },
    minute: { ...carried, bestSplits: { ...comparison?.splits }, bestRate: comparison?.rate ?? 0 },
    activeTrial: trial,
    trialClass: trial,
    trialRecords,
    saveCounter: state.saveCounter,
    lastSeenMs: state.lastSeenMs,
    feedTimes: [...state.feedTimes],
    bestShelf: state.bestShelf,
    cells: nextCells,
    housing: nextCells,
    research: retained,
    permanent: {
      ...state.permanent,
      trialsWon: [...state.permanent.trialsWon],
      heritage: { ...state.permanent.heritage },
      spores: Math.min(Number.MAX_SAFE_INTEGER, state.permanent.spores + shelfSpores),
      strainShelf: [],
      activeStrains: copyStrains(state.permanent.activeStrains),
      keepsakeStrains: copyStrains(state.permanent.keepsakeStrains),
      monarchGrudges: [...state.permanent.monarchGrudges],
      wall: state.permanent.wall.map(captain => ({ ...captain })),
      lastStrainDrop: null,
      mother: Math.min(VALUE_CAP, state.permanent.mother + loaf.motherClaimed + (sale?.refund ?? 0)),
      bakes: loaf.id,
      loaves: rack,
      bakeryWindow: state.permanent.bakeryWindow.map(entry => ({ slot: entry.slot, loaf: { ...entry.loaf } })),
      arrangements: [...state.permanent.arrangements],
      bakedDoctrines: [...bakedDoctrines],
      festivalStarted: state.permanent.festivalStarted,
      festivalMode: state.permanent.festivalMode,
    },
  };
  for (const tab of lastingTabs) {
    if (state.revealed.includes(tab)) revealTab(next, tab);
  }
  recordShelfMilestone(next, 0);
  recordBakeReveal(next);
  updateReveal(next);
  updateMilestones(next, ["bakes", "mother"]);
  return { next, loaf, sale };
}
