import { DAILY_FLOUR, PERCENT_SCALE, type DailyStat } from "./data";
import { bakeryDailyFactor } from "./bakery";
import type { GameState } from "./state";

export interface DailyFlour {
  highestDay: number | null;
  pendingDay: number | null;
  activatedDay: number | null;
  activatedKind: number | null;
}

export function newDailyFlour(): DailyFlour {
  return { highestDay: null, pendingDay: null, activatedDay: null, activatedKind: null };
}

export function dailyKind(day: number): number {
  if (!Number.isSafeInteger(day) || day < 0) throw new RangeError("Invalid UTC day");
  return day % DAILY_FLOUR.length;
}

export function observeDailyFlour(state: GameState, day: number): void {
  dailyKind(day);
  const daily = state.daily;
  if (daily.highestDay !== null && day <= daily.highestDay) return;
  daily.highestDay = day;
  if (daily.pendingDay === null && daily.activatedDay !== day) daily.pendingDay = day;
}

export function claimDailyFlour(state: GameState, day: number): boolean {
  dailyKind(day);
  const daily = state.daily;
  if (day !== daily.highestDay || daily.pendingDay === null || daily.activatedDay === day) return false;
  daily.activatedKind = dailyKind(daily.pendingDay);
  daily.activatedDay = day;
  daily.pendingDay = null;
  return true;
}

export function dailyFactor(state: GameState, stat: DailyStat, active = true): number {
  const daily = state.daily;
  if (!active || daily.activatedDay === null || daily.activatedDay !== daily.highestDay || daily.activatedKind === null) return 1;
  const bonuses: Partial<Record<DailyStat, number>> = DAILY_FLOUR[daily.activatedKind]!.bonuses;
  return 1 + (bonuses[stat] ?? 0) * bakeryDailyFactor(state) / PERCENT_SCALE;
}

export function assertDailyFlour(daily: DailyFlour): void {
  for (const day of [daily.highestDay, daily.pendingDay, daily.activatedDay]) {
    if (day !== null) dailyKind(day);
    if (day !== null && (daily.highestDay === null || day > daily.highestDay)) throw new RangeError("Daily date exceeds observed date");
  }
  if ((daily.activatedKind === null) !== (daily.activatedDay === null)
      || (daily.activatedKind !== null && (!Number.isSafeInteger(daily.activatedKind) || daily.activatedKind < 0 || daily.activatedKind >= DAILY_FLOUR.length))) {
    throw new RangeError("Invalid activated daily flour");
  }
}
