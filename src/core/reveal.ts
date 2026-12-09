import { MURMURS_REVEAL_TOTAL, RESEARCH_TABS, TABS, VALUE_CAP, WORK_REVEAL_FLOUR, type Tab } from "./data";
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

export function updateReveal(state: GameState): void {
  recordFlour(state, state.resources.flour);
  recordMurmurs(state, 0);
  for (const research of state.research) recordResearchReveal(state, research);
}
