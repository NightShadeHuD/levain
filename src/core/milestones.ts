import { CHRONICLE_PAGES, CRUMB_SHOTS, CRUMB_SHOT_FLOUR_PERCENT, MILESTONE_COUNTERS, MILESTONE_FAST_BAKE_TICKS, MILESTONE_NO_WARM_SHELF, MILESTONE_STIFF_HYDRATION, type ChroniclePageId, type CrumbShotId, type MilestoneMetric } from "./data";
import type { GameState } from "./state";
import { recordCrumbShotReveal } from "./reveal";

export interface Milestones {
  counts: Record<typeof MILESTONE_COUNTERS[number], number>;
  shots: CrumbShotId[];
  pages: ChroniclePageId[];
}
export function newMilestones(): Milestones {
  return { counts: { feeds: 0, wins: 0, noWarm: 0, fastBake: 0, stiffWin: 0, grudgeWin: 0 }, shots: [], pages: [] };
}
function increment(state: GameState, name: typeof MILESTONE_COUNTERS[number]): void {
  state.milestones.counts[name] = Math.min(Number.MAX_SAFE_INTEGER, state.milestones.counts[name] + 1);
}
export function milestoneValue(state: GameState, metric: MilestoneMetric): number {
  if (Object.hasOwn(state.milestones.counts, metric)) return state.milestones.counts[metric as keyof Milestones["counts"]];
  switch (metric) {
    case "shelf": return state.bestShelf;
    case "bakes": return state.permanent.bakes;
    case "research": return state.research.length;
    case "cells": return state.cells;
    case "mother": return state.permanent.mother;
    case "arrangements": return state.permanent.arrangements.length;
    case "trials": return state.permanent.trialsWon.length;
    case "strains": return state.permanent.discoveredStrain ? 1 : 0;
    case "heritage": return Object.values(state.permanent.heritage).reduce((sum, level) => sum + level, 0);
    case "flour": return state.peakFlour;
    case "murmurs": return state.murmursEver;
    default: return 0;
  }
}
export function updateMilestones(state: GameState, shotMetrics?: readonly MilestoneMetric[]): void {
  for (const rule of CRUMB_SHOTS) {
    if (shotMetrics && !shotMetrics.includes(rule.metric)) continue;
    if (state.milestones.shots.includes(rule.id)) continue;
    const value = milestoneValue(state, rule.metric);
    if (value >= rule.at) state.milestones.shots.push(rule.id);
  }
  for (const rule of CHRONICLE_PAGES) {
    if (!state.milestones.pages.includes(rule.id) && milestoneValue(state, rule.metric) >= rule.at) state.milestones.pages.push(rule.id);
  }
  recordCrumbShotReveal(state);
}
export function recordSuccessfulFeed(state: GameState): void {
  increment(state, "feeds");
  updateMilestones(state, ["feeds"]);
}
export function recordVictoriousFight(state: GameState, shelf: number, lastJar: boolean, grudged: boolean): void {
  increment(state, "wins");
  if (state.hydration === MILESTONE_STIFF_HYDRATION) increment(state, "stiffWin");
  if (grudged) increment(state, "grudgeWin");
  if (lastJar && shelf === MILESTONE_NO_WARM_SHELF && state.buildings["Warm Spot"] === 0) increment(state, "noWarm");
  updateMilestones(state, ["wins", "stiffWin", "grudgeWin", "noWarm"]);
}
export function recordSuccessfulBake(state: GameState): void {
  if (state.ticks < MILESTONE_FAST_BAKE_TICKS || (state.ticks === MILESTONE_FAST_BAKE_TICKS && state.carryMicros === 0)) increment(state, "fastBake");
  updateMilestones(state, ["fastBake"]);
}
export function crumbShotFactor(state: GameState): number {
  return 1 + state.milestones.shots.length * CRUMB_SHOT_FLOUR_PERCENT;
}
export function chroniclePageCount(state: GameState): number { return state.milestones.pages.length; }
export function latestEarnedShot(state: GameState): CrumbShotId | null { return state.milestones.shots.at(-1) ?? null; }
export function assertMilestones(value: Milestones): void {
  if (!value || typeof value !== "object" || Object.keys(value).sort().join() !== "counts,pages,shots") throw new RangeError("Invalid milestones fields");
  if (!value.counts || Object.keys(value.counts).sort().join() !== [...MILESTONE_COUNTERS].sort().join()) throw new RangeError("Invalid milestone counters");
  for (const count of Object.values(value.counts)) {
    if (!Number.isSafeInteger(count) || count < 0 || Object.is(count, -0)) throw new RangeError("Invalid milestone count");
  }
  for (const [ids, catalog] of [[value.shots, CRUMB_SHOTS], [value.pages, CHRONICLE_PAGES]] as const) {
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) throw new RangeError("Invalid milestone IDs");
    for (const id of ids) if (!catalog.some(rule => rule.id === id)) throw new RangeError("Invalid milestone IDs");
  }
}
