import { BAKE_GOAL_SHELF, MURMURS_REVEAL_TOTAL, RESEARCH_TABS, TABS, TRIAL_OPEN_SHELF, VALUE_CAP, WORK_REVEAL_FLOUR, type Tab, type Trial } from "./data";
import type { GameState } from "./state";

export function isShown(state: GameState, tab: Tab): boolean {
  return state.revealed.includes(tab);
}

export function visibleTabs(state: GameState): Tab[] {
  return TABS.filter(tab => isShown(state, tab));
}

export function revealTab(state: GameState, tab: Tab): void {
  if (!isShown(state, tab)) state.revealed.push(tab);
}

export function recordResearchReveal(state: GameState, research: string): void {
  if (!Object.hasOwn(RESEARCH_TABS, research)) return;
  const tab = RESEARCH_TABS[research];
  if (tab) revealTab(state, tab);
}

export function recordFlour(state: GameState, flour: number): void {
  state.peakFlour = Math.max(state.peakFlour, flour);
  if (state.peakFlour >= WORK_REVEAL_FLOUR) revealTab(state, "Work");
}

export function recordMurmurs(state: GameState, murmurs: number): void {
  state.murmursEver = Math.min(VALUE_CAP, state.murmursEver + murmurs);
  if (state.murmursEver >= MURMURS_REVEAL_TOTAL) revealTab(state, "Murmurs");
}

export function unlockedTrials(state: GameState): Trial[] {
  return (Object.keys(TRIAL_OPEN_SHELF) as Trial[]).filter(trial => state.bestShelf >= TRIAL_OPEN_SHELF[trial]);
}

export function recordShelfMilestone(state: GameState, cleared: number): void {
  state.bestShelf = Math.max(state.bestShelf, cleared);
  if (cleared >= BAKE_GOAL_SHELF) revealTab(state, "Bake");
  if (state.bestShelf >= TRIAL_OPEN_SHELF.Rye) revealTab(state, "Trials");
}

export function recordBakeReveal(state: GameState): void {
  if (state.permanent.bakes > 0) {
    revealTab(state, "Heritage");
    revealTab(state, "Bakery");
  }
}

export function recordCrumbShotReveal(state: GameState): void {
  if (state.milestones.shots.length > 0) revealTab(state, "Crumb Shots");
}

export function updateReveal(state: GameState): void {
  recordFlour(state, state.resources.flour);
  recordMurmurs(state, 0);
  for (const research of state.research) recordResearchReveal(state, research);
}
