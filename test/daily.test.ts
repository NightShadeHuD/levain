import { expect, test } from "vitest";
import { dailyFactor, dailyKind, observeDailyFlour, claimDailyFlour } from "../src/core/daily";
import { DAILY_FLOUR } from "../src/core/data";
import { feed } from "../src/core/actions";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";
import { runJobsTick } from "../src/core/jobs";

test("daily flour: same date, same flour", () => {
  expect(DAILY_FLOUR).toHaveLength(12);
  expect(new Set(DAILY_FLOUR.map(flour => flour.name)).size).toBe(12);
  expect(new Set(DAILY_FLOUR.map(flour => JSON.stringify(flour.bonuses))).size).toBe(12);
  for (let day = 0; day < 24; day++) {
    const a = newGame(1), b = newGame(99);
    observeDailyFlour(a, day); observeDailyFlour(b, day);
    expect(dailyKind(a.daily.pendingDay!)).toBe(day % 12);
    expect(a.daily).toEqual(b.daily);
    expect(a.resources.flour).toBe(0);
  }
  for (const day of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) expect(() => dailyKind(day)).toThrow("Invalid UTC day");
});

test("daily flour: missing a day changes nothing", () => {
  const a = newGame(1), b = newGame(1);
  observeDailyFlour(a, 0); observeDailyFlour(b, 0);
  observeDailyFlour(a, 50);
  expect(a.daily.pendingDay).toBe(0);
  step(a, 1); step(b, 1);
  expect(a).toEqual({ ...b, daily: { ...b.daily, highestDay: 50 } });
  expect(claimDailyFlour(a, 50)).toBe(true);
  expect(a.daily).toEqual({ highestDay: 50, pendingDay: null, activatedDay: 50, activatedKind: 0 });
  expect(dailyFactor(a, "flour")).toBe(1.25);
  expect(claimDailyFlour(a, 50)).toBe(false);
  observeDailyFlour(a, 50);
  expect(a.daily.pendingDay).toBeNull();
  observeDailyFlour(a, 51);
  expect(dailyFactor(a, "flour")).toBe(1);
  expect(a.daily.pendingDay).toBe(51);
  observeDailyFlour(a, 50);
  expect(claimDailyFlour(a, 50)).toBe(false);
  expect(dailyFactor(a, "flour")).toBe(1);
  expect(a.daily.highestDay).toBe(51);
  const stale = newGame(1);
  observeDailyFlour(stale, 0); claimDailyFlour(stale, 0);
  expect(feed(stale, 86_400_000)).toBe(true);
  expect(stale.resources.flour).toBe(5);
  expect(stale.daily.highestDay).toBe(0);
});

test("daily flour: production and Feed compose with Corner Shop", () => {
  for (let kind = 0; kind < DAILY_FLOUR.length; kind++) {
    const state = newGame(1);
    observeDailyFlour(state, kind); expect(claimDailyFlour(state, kind)).toBe(true);
    const bonuses: Partial<Record<string, number>> = DAILY_FLOUR[kind]!.bonuses;
    for (const stat of ["flour", "growth", "tang", "rise", "sugar", "murmurs"] as const) {
      expect(dailyFactor(state, stat)).toBe(1 + (bonuses[stat] ?? 0) / 100);
      expect(dailyFactor(state, stat, false)).toBe(1);
    }
  }
  const state = newGame(1);
  observeDailyFlour(state, 0); claimDailyFlour(state, 0);
  state.permanent.arrangements.push("The Corner Shop");
  expect(dailyFactor(state, "flour")).toBe(1.5);
  feed(state, 1000);
  expect(state.resources.flour).toBe(7.5);
  state.jobs.miller = 1;
  const before = state.resources.flour;
  runJobsTick(state);
  expect(state.resources.flour - before).toBeCloseTo(0.06, 12);
  const normal = newGame(1);
  normal.resources.flour = normal.resources.sugar = 100;
  normal.housing = 100;
  normal.jobs = { miller: 1, enzymer: 1, ponderer: 1, sourer: 1, fermenter: 1 };
  for (let kind = 0; kind < 6; kind++) {
    const a = structuredClone(normal), b = structuredClone(normal);
    observeDailyFlour(a, kind); claimDailyFlour(a, kind);
    runJobsTick(a); runJobsTick(b);
    const stat = ["flour", "growth", "tang", "rise", "sugar", "murmurs"][kind]!;
    if (stat === "growth") expect(a.cells - normal.cells).toBeCloseTo((b.cells - normal.cells) * 1.25, 12);
    else {
      const resource = stat as keyof typeof a.resources;
      expect(a.resources[resource]).toBeGreaterThan(b.resources[resource]);
    }
  }
});
