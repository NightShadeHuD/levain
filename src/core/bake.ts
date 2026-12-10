import { BAKE_FLAVOR_CAP, BAKERY_RACK_LIMIT, LOAF_REFUND_FACTOR, STARTING_CELLS, VALUE_CAP, type ResearchName, type Tab } from "./data";
import { clearedShelf, mayBake } from "./fridge";
import { heritageBonus, retainedResearch } from "./heritage";
import { recordBakeReveal, recordShelfMilestone, revealTab, updateReveal } from "./reveal";
import { assertPlayableState, newGame, type GameState, type Loaf } from "./state";
import { carryMinuteProgress } from "./splits";
import { strainSporeValue } from "./strains";

const lastingTabs: readonly Tab[] = ["Heritage", "Trials", "Strains", "Bakery", "Chronicle", "Crumb Shots"];

export function quoteBake(state: GameState): Loaf | null {
  if (!mayBake(state)) return null;
  const id = state.permanent.bakes + 1;
  if (!Number.isSafeInteger(id)) return null;
  const flavor = Math.min(state.flavor, BAKE_FLAVOR_CAP) / BAKE_FLAVOR_CAP;
  return {
    id,
    kind: "Boule",
    size: clearedShelf(state.fridge),
    motherClaimed: Math.min(VALUE_CAP, state.fridge.bankedMother * (1 + flavor)),
  };
}

export interface BakeResult {
  next: GameState;
  loaf: Loaf;
  sale: { loaf: Loaf; refund: number } | null;
}

export function bake(state: GameState, memory: readonly ResearchName[] = []): BakeResult | null {
  assertPlayableState(state);
  const loaf = quoteBake(state);
  const retained = retainedResearch(state, memory);
  if (!loaf || retained === null) return null;

  const rack = [...state.permanent.loaves.map(saved => ({ ...saved })), loaf];
  let sale: BakeResult["sale"] = null;
  if (rack.length > BAKERY_RACK_LIMIT) {
    const smallest = rack.reduce((smallest, loaf) => loaf.size < smallest.size ? loaf : smallest);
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
    minute: carryMinuteProgress(state, loaf.motherClaimed),
    saveCounter: state.saveCounter,
    lastSeenMs: state.lastSeenMs,
    feedTimes: [...state.feedTimes],
    bestShelf: state.bestShelf,
    cells: nextCells,
    housing: nextCells,
    research: retained,
    permanent: {
      ...state.permanent,
      heritage: { ...state.permanent.heritage },
      spores: Math.min(Number.MAX_SAFE_INTEGER, state.permanent.spores + shelfSpores),
      strainShelf: [],
      activeStrains: copyStrains(state.permanent.activeStrains),
      keepsakeStrains: copyStrains(state.permanent.keepsakeStrains),
      monarchGrudges: [...state.permanent.monarchGrudges],
      lastStrainDrop: null,
      mother: Math.min(VALUE_CAP, state.permanent.mother + loaf.motherClaimed + (sale?.refund ?? 0)),
      bakes: loaf.id,
      loaves: rack,
      bakedDoctrines: [...bakedDoctrines],
    },
  };
  for (const tab of lastingTabs) {
    if (state.revealed.includes(tab)) revealTab(next, tab);
  }
  recordShelfMilestone(next, 0);
  recordBakeReveal(next);
  updateReveal(next);
  return { next, loaf, sale };
}
