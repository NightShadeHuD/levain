import { BAKE_PEAK_TICKS, SPLIT_SHELF_INTERVAL, TICKS_PER_MINUTE, VALUE_CAP } from "./data";
import type { GameState, MinuteProgress } from "./state";

export function recordSplit(state: GameState, shelf: number): void {
  if (shelf % SPLIT_SHELF_INTERVAL === 0 && state.minute.splits[shelf] === undefined) {
    state.minute.splits[shelf] = state.ticks + 1;
  }
}

export function latestSplit(state: GameState): { shelf: number; ticks: number; difference: number | null } | null {
  const shelf = Math.max(0, ...Object.keys(state.minute.splits).map(Number));
  const ticks = state.minute.splits[shelf];
  if (ticks === undefined) return null;
  const best = state.minute.bestSplits[shelf];
  return { shelf, ticks, difference: best === undefined ? null : ticks - best };
}

export function motherRate(mother: number, elapsedTicks: number): number {
  return elapsedTicks > 0 ? Math.min(VALUE_CAP, mother * (TICKS_PER_MINUTE / elapsedTicks)) : 0;
}

export function recordMotherRate(state: GameState, mother: number): void {
  const rate = motherRate(mother, state.ticks);
  if (rate > 0 && rate >= state.minute.highRate) {
    state.minute.highRate = rate;
    state.minute.highRateTick = state.ticks;
  }
}

export function bakeAdvisor(state: GameState, mother: number) {
  const current = motherRate(mother, state.ticks);
  const { highRate, highRateTick, bestRate } = state.minute;
  return { current, best: bestRate, peaked: current < highRate && state.ticks - highRateTick >= BAKE_PEAK_TICKS };
}

export function carryMinuteProgress(state: GameState, mother: number): MinuteProgress {
  const bestSplits = { ...state.minute.bestSplits };
  for (const [key, ticks] of Object.entries(state.minute.splits)) {
    const shelf = Number(key);
    if (ticks !== undefined) bestSplits[shelf] = Math.min(ticks, bestSplits[shelf] ?? ticks);
  }
  return {
    ...state.minute,
    raisin: {
      ...state.minute.raisin,
      rng: { ...state.minute.raisin.rng },
      ...(state.minute.raisin.pending ? {} : { remainingTicks: 0, carryMicros: 0 }),
    },
    boost: state.minute.boost ? { ...state.minute.boost } : null,
    splits: {},
    bestSplits,
    highRate: 0,
    highRateTick: 0,
    bestRate: Math.max(state.minute.bestRate, motherRate(mother, state.ticks)),
  };
}
