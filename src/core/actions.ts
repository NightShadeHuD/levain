import { AUTOLYSE_MULTIPLIER, AUTOLYSE_RESEARCH, DISCARD_PERCENTS, FEED_FLOUR, FEED_MAX_PER_SECOND, FEED_WINDOW_MS, HYDRATION_SCALE, MAX_HYDRATION, MIN_HYDRATION, PERCENT_SCALE, VALUE_CAP } from "./data";
import { doctrineFactor } from "./doctrine";
import { heritageBonus } from "./heritage";
import { idleCells } from "./jobs";
import { assertPlayableState, type GameState } from "./state";
import { hasResearch } from "./research";
import { recordFlour } from "./reveal";
import { strainFactor } from "./strains";
import { bakeryFactor } from "./bakery";
import { TRIAL_RULES } from "./data";
import { crumbShotFactor, recordSuccessfulFeed } from "./milestones";
import { dailyFactor } from "./daily";
import { UTC_DAY_MS } from "./data";

export function feed(state: GameState, nowMilliseconds: number): boolean {
  assertPlayableState(state);
  if (state.activeTrial === "Neglect") return false;
  const last = state.feedTimes.at(-1) ?? 0;
  if (!Number.isSafeInteger(nowMilliseconds) || nowMilliseconds < last) {
    throw new RangeError("Feed requires a monotonic real timestamp in whole milliseconds");
  }

  const recent = state.feedTimes.filter(time => time > nowMilliseconds - FEED_WINDOW_MS);
  if (recent.length >= FEED_MAX_PER_SECOND) return false;

  const added = hasResearch(state, AUTOLYSE_RESEARCH) ? FEED_FLOUR * AUTOLYSE_MULTIPLIER : FEED_FLOUR;
  const flour = Math.min(state.flourCap, state.resources.flour + added * doctrineFactor(state, "feed")
    * doctrineFactor(state, "flour") * (1 + heritageBonus(state, "Appetite")) * strainFactor(state, "flour") * bakeryFactor(state, "flour")
    * crumbShotFactor(state) * dailyFactor(state, "flour", Math.floor(nowMilliseconds / UTC_DAY_MS) === state.daily.activatedDay) * (state.activeTrial === "Whole Grain" ? TRIAL_RULES.wholeFlour : 1));
  if (flour === state.resources.flour) return false;

  if (recent.length === 0) state.devotionBursts += 1;
  recent.push(nowMilliseconds);
  state.feedTimes = recent;
  state.resources.flour = flour;
  recordFlour(state, flour);
  state.tallies.devotion = Math.min(VALUE_CAP, state.tallies.devotion + 1);
  recordSuccessfulFeed(state);
  return true;
}

export function setHydration(state: GameState, value: number): boolean {
  assertPlayableState(state);
  if (!hasResearch(state, "Hydration") || !Number.isFinite(value)) return false;
  const clamped = Math.min(MAX_HYDRATION, Math.max(MIN_HYDRATION, value));
  state.hydration = Math.round(clamped * HYDRATION_SCALE) / HYDRATION_SCALE;
  return true;
}

export function discard(state: GameState, percent: number): number {
  assertPlayableState(state);
  if (!hasResearch(state, "Fermentation") || !DISCARD_PERCENTS.includes(percent)) return 0;
  const idle = idleCells(state);
  const cells = Math.floor(idle * percent / PERCENT_SCALE);
  if (cells === 0) return 0;
  state.cells -= cells;
  state.resources.crackers = Math.min(VALUE_CAP, state.resources.crackers + cells);
  return cells;
}
