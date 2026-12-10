import { BAKE_ELIGIBLE_SHELF, BAKE_GOAL_SHELF, MONARCH_SHELF_INTERVAL, MURMURS_REVEAL_TOTAL, RESEARCH, RESEARCH_NAMES, TRIAL_OPEN_SHELF, WORK_REVEAL_FLOUR } from "./data";
import { hasResearch, researchCost } from "./research";
import { isShown } from "./reveal";
import { clearedShelf } from "./fridge";
import type { GameState, ResourceName } from "./state";

export type Goal = { label: string; current: number; required: number; unit: ResourceName | "shelves" | "bakes" | "strains" };

type Candidate = Goal & { order: number };

export function nextGoal(state: GameState): Goal | null {
  const candidates: Candidate[] = [];
  let order = 0;
  const add = (label: string, current: number, required: number, unit: Candidate["unit"], includeComplete = false): void => {
    if (includeComplete || current < required) candidates.push({ label, current, required, unit, order });
    order += 1;
  };

  if (!isShown(state, "Work")) add("Work", state.peakFlour, WORK_REVEAL_FLOUR, "flour");
  if (!isShown(state, "Murmurs") && (isShown(state, "Work") || state.jobs.ponderer > 0 || state.murmursEver > 0)) {
    add("Murmurs", state.murmursEver, MURMURS_REVEAL_TOTAL, "murmurs");
  }

  for (const name of RESEARCH_NAMES) {
    if (hasResearch(state, name)) continue;
    const definition = RESEARCH[name];
    if (definition.requires && !hasResearch(state, definition.requires)) continue;
    const cost = researchCost(state, name);
    add(name, state.resources[cost.resource], cost.amount, cost.resource, true);
  }

  if (isShown(state, "Fridge")) {
    const batchShelf = clearedShelf(state.fridge);
    if (!isShown(state, "Bake")) add("Bake", batchShelf, BAKE_GOAL_SHELF, "shelves");
    if (!isShown(state, "Trials")) add("Trials", state.bestShelf, TRIAL_OPEN_SHELF.Rye, "shelves");
    const nextTrial = (Object.entries(TRIAL_OPEN_SHELF) as [string, number][])
      .find(([, shelf]) => state.bestShelf < shelf);
    if (nextTrial && isShown(state, "Trials")) add(nextTrial[0], state.bestShelf, nextTrial[1], "shelves");
    if (!isShown(state, "Strains")) add("Strains", batchShelf, MONARCH_SHELF_INTERVAL, "shelves");
    if (isShown(state, "Bake") && batchShelf < BAKE_ELIGIBLE_SHELF) {
      add("Bake", batchShelf, BAKE_ELIGIBLE_SHELF, "shelves");
    }
  }

  candidates.sort((a, b) => Math.min(1, b.current / b.required) - Math.min(1, a.current / a.required) || a.order - b.order);
  const goal = candidates[0];
  return goal ? { label: goal.label, current: goal.current, required: goal.required, unit: goal.unit } : null;
}
