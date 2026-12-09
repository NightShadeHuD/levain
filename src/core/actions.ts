import { AUTOLYSE_MULTIPLIER, AUTOLYSE_RESEARCH, FEED_FLOUR, FEED_MAX_PER_SECOND, FEED_WINDOW_MS, VALUE_CAP } from "./data";
import { assertPlayableState, type GameState } from "./state";

export function hasResearch(state: GameState, name: string): boolean {
  return state.research.includes(name);
}

export function feed(state: GameState, nowMilliseconds: number): boolean {
  assertPlayableState(state);
  const last = state.feedTimes.at(-1) ?? 0;
  if (!Number.isSafeInteger(nowMilliseconds) || nowMilliseconds < last) {
    throw new RangeError("Feed requires a monotonic real timestamp in whole milliseconds");
  }

  const recent = state.feedTimes.filter(time => time > nowMilliseconds - FEED_WINDOW_MS);
  if (recent.length >= FEED_MAX_PER_SECOND) return false;

  const added = hasResearch(state, AUTOLYSE_RESEARCH) ? FEED_FLOUR * AUTOLYSE_MULTIPLIER : FEED_FLOUR;
  const flour = Math.min(state.flourCap, state.resources.flour + added);
  if (flour === state.resources.flour) return false;

  recent.push(nowMilliseconds);
  state.feedTimes = recent;
  state.resources.flour = flour;
  state.tallies.devotion = Math.min(VALUE_CAP, state.tallies.devotion + 1);
  return true;
}
