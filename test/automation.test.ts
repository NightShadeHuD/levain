import { expect, test } from "vitest";
import { helpersUnlocked, runAutomationTick, setAutomationEnabled, setBakeShelf, setJobRatio } from "../src/core/automation";
import { bake, bakerTimerReady } from "../src/core/bake";
import { AUTOMATION_RATIO_MAX, RESEARCH_NAMES, WORKER_JOBS } from "../src/core/data";
import { claimDailyFlour, observeDailyFlour } from "../src/core/daily";
import { newGame, workerCount } from "../src/core/state";
import { step } from "../src/core/step";

test("automation: each helper unlocks and works", () => {
  const state = newGame(22);
  expect(helpersUnlocked(state)).toEqual({ ratioKeeper: false, buildersHand: false, steward: false, bakersTimer: false });
  expect(setAutomationEnabled(state, "ratioKeeper", true)).toBe(false);
  expect(setJobRatio(state, "miller", 1)).toBe(true);
  state.permanent.bakes = 2;
  expect(helpersUnlocked(state).ratioKeeper).toBe(false);
  expect(setAutomationEnabled(state, "ratioKeeper", true)).toBe(false);
  step(state, 0.1);
  expect(state.jobs.miller).toBe(0);
  state.permanent.bakes = 3;
  expect(helpersUnlocked(state).ratioKeeper).toBe(true);
  expect(setAutomationEnabled(state, "ratioKeeper", true)).toBe(true);
  expect(setJobRatio(state, "miller", 1)).toBe(true);
  step(state, 0.1);
  expect(state.jobs.miller).toBe(10);
  state.bestShelf = 25;
  state.research.push("Diastase", "Fermentation");
  state.resources.rise = 10;
  expect(setAutomationEnabled(state, "buildersHand", true)).toBe(true);
  state.permanent.trialsWon.push("Neglect");
  expect(setAutomationEnabled(state, "steward", true)).toBe(true);
  state.resources.murmurs = 1e6;
  step(state, 0.1);
  expect(state.buildings.Bubble).toBe(1);
  expect(state.research).toContain(RESEARCH_NAMES.find(name => name !== "Diastase" && name !== "Fermentation"));
  state.permanent.bakes = 19;
  expect(setAutomationEnabled(state, "bakersTimer", true)).toBe(false);
  state.permanent.bakes = 20;
  expect(setAutomationEnabled(state, "bakersTimer", true)).toBe(true);
  state.research = [...RESEARCH_NAMES];
  state.fridge.shelf = 16;
  expect(bakerTimerReady(state)).toBe(true);
  expect(bake(state)?.next.permanent.bakes).toBe(21);
});

test("automation: ratios bound inputs and reserve guards with exact largest remainders", () => {
  const state = newGame(22);
  state.permanent.bakes = 3;
  state.automation.ratioKeeper = true;
  state.research = [...RESEARCH_NAMES];
  for (const job of WORKER_JOBS) setJobRatio(state, job, 1);
  state.guardTarget = 3;
  runAutomationTick(state);
  expect(state.jobs).toEqual({ miller: 2, ponderer: 2, enzymer: 1, fermenter: 1, sourer: 1 });
  for (const invalid of [-1, -0, 1.5, Infinity, NaN, AUTOMATION_RATIO_MAX + 1]) expect(setJobRatio(state, "miller", invalid)).toBe(false);
  expect(setJobRatio(state, "miller", AUTOMATION_RATIO_MAX)).toBe(true);
  state.cells = state.housing = Number.MAX_SAFE_INTEGER;
  runAutomationTick(state);
  expect(workerCount(state)).toBe(Number.MAX_SAFE_INTEGER - 3);
  expect(WORKER_JOBS.every(job => Number.isSafeInteger(state.jobs[job]))).toBe(true);
  state.automation.ratios.miller = NaN;
  const before = { ...state.jobs };
  runAutomationTick(state);
  expect(state.jobs).toEqual(before);
});

test("automation: all zero ratios keep jobs and unavailable jobs receive no cells", () => {
  const state = newGame(22);
  state.permanent.bakes = 3;
  state.automation.ratioKeeper = true;
  state.jobs.miller = 2;
  runAutomationTick(state);
  expect(state.jobs.miller).toBe(2);
  state.automation.ratios.enzymer = 1;
  runAutomationTick(state);
  expect(state.jobs.miller).toBe(2);
  state.research = [...RESEARCH_NAMES];
  state.activeTrial = state.trialClass = "Neglect";
  state.automation.ratios.ponderer = 100;
  runAutomationTick(state);
  expect(state.jobs.ponderer).toBe(0);
  expect(state.jobs.enzymer).toBe(10);
});

test("automation: committed guards remain reserved when target drops", () => {
  const state = newGame(22);
  state.permanent.bakes = 3;
  state.automation.ratioKeeper = true;
  state.automation.ratios.miller = 1;
  state.fridge.squad = { guards: 4, attack: 1, maxHp: 1, hp: 1 };
  runAutomationTick(state);
  expect(state.jobs.miller).toBe(6);
});

test("automation: away runs ratios construction and research in order", () => {
  const state = newGame(22);
  state.permanent.bakes = 3;
  state.bestShelf = 25;
  state.permanent.trialsWon.push("Neglect");
  state.research.push("Diastase", "Fermentation");
  Object.assign(state.automation, { ratioKeeper: true, buildersHand: true, steward: true });
  state.automation.ratios.miller = 1;
  state.resources.rise = 10;
  state.resources.murmurs = 1e6;
  step(state, 0.1, "away");
  expect(state.jobs.miller).toBe(10);
  expect(state.buildings.Bubble).toBe(1);
  expect(state.research).toHaveLength(3);
});

test("automation: builder chooses cheapest payable housing and obeys Rye", () => {
  const state = newGame(22);
  state.bestShelf = 25;
  state.research = [...RESEARCH_NAMES];
  state.automation.buildersHand = true;
  state.buildings.Bubble = 100;
  state.resources.rise = 3000;
  state.resources.tang = 500;
  runAutomationTick(state);
  expect(state.buildings["Gluten Hall"]).toBe(1);
  expect(state.resources.rise).toBe(2850);
  state.activeTrial = state.trialClass = "Rye";
  runAutomationTick(state);
  expect(state.buildings["Gluten Hall"]).toBe(1);
  expect(state.buildings["Crumb Cathedral"]).toBe(0);
});

test("automation: steward waits for first unbought research", () => {
  const state = newGame(22);
  state.permanent.trialsWon.push("Neglect");
  state.automation.steward = true;
  state.resources.rise = 1e6;
  runAutomationTick(state);
  expect(state.research).toEqual([]);
  state.resources.murmurs = 1e6;
  runAutomationTick(state);
  expect(state.research).toEqual([RESEARCH_NAMES[0]]);
});

test("automation: timer readiness requires active visible play and preserves settings across bakes", () => {
  const state = newGame(22);
  state.permanent.bakes = 20;
  state.research = [...RESEARCH_NAMES];
  state.fridge.shelf = 16;
  state.bestShelf = 15;
  state.automation.bakersTimer = true;
  expect(setBakeShelf(state, 10)).toBe(true);
  expect(setBakeShelf(state, 9)).toBe(false);
  expect(setBakeShelf(state, 2001)).toBe(false);
  expect(bakerTimerReady(state, "away")).toBe(false);
  expect(bakerTimerReady(state, "active", false)).toBe(false);
  expect(bakerTimerReady(state)).toBe(true);
  const next = bake(state)!.next;
  expect(next.automation).toEqual(state.automation);
  next.automation.ratios.miller = 1;
  expect(state.automation.ratios.miller).toBe(0);
  expect(next.activeTrial).toBe(null);
});

test("automation: ratioKeeper reserves 1 idle cell when housing opens so cells grow", () => {
  const state = newGame(23);
  state.permanent.bakes = 3;
  state.bestShelf = 25;
  state.research.push("Diastase", "Fermentation");
  state.automation.ratioKeeper = true;
  state.automation.buildersHand = true;
  state.automation.ratios.miller = 1;
  state.automation.ratios.ponderer = 1;
  state.resources.rise = 10;
  state.resources.sugar = 100;

  // Tick 1: housing is 10/10 at start so Ratio Keeper assigns all 10, then Builder's Hand buys Bubble (housing -> 15).
  step(state, 0.1);
  expect(state.buildings.Bubble).toBe(1);
  expect(state.housing).toBe(15);

  // Subsequent ticks: Ratio Keeper detects open housing, reserves 1 idle cell, and cells grow.
  step(state, 1);
  expect(state.cells).toBeGreaterThan(10);
  expect(workerCount(state)).toBe(Math.floor(state.cells) - 1);

  // With guardTarget active and available > 1, 1 extra idle cell is also reserved while room remains.
  const guarded = newGame(24);
  guarded.permanent.bakes = 3;
  guarded.housing = 20;
  guarded.guardTarget = 3;
  guarded.automation.ratioKeeper = true;
  guarded.automation.ratios.miller = 1;
  runAutomationTick(guarded);
  expect(guarded.jobs.miller).toBe(6);
});

test("automation: active step cache applies daily flour multipliers for flour, sugar, and tang", () => {
  const cases = [
    [0, "miller", "flour"],
    [4, "enzymer", "sugar"],
    [2, "sourer", "tang"],
  ] as const;
  for (const [day, job, resource] of cases) {
    const buffed = newGame(25);
    const baseline = newGame(25);
    for (const s of [buffed, baseline]) {
      s.research.push("Diastase", "Fermentation", "Symbiosis");
      s.resources.flour = 100;
      s.resources.sugar = 100;
      s.jobs[job] = 2;
    }
    observeDailyFlour(buffed, day);
    expect(claimDailyFlour(buffed, day)).toBe(true);
    step(buffed, 1, "active");
    step(baseline, 1, "active");
    const baseGain = baseline.resources[resource] - (resource === "tang" ? 0 : 100);
    const buffedGain = buffed.resources[resource] - (resource === "tang" ? 0 : 100);
    expect(buffedGain).toBeGreaterThan(baseGain);
    expect(buffedGain).toBeCloseTo(baseGain * 1.25, 10);
  }
});

test("automation: step re-runs ratioKeeper in the same step when housing expands mid-step", () => {
  const state = newGame(26);
  state.permanent.bakes = 3;
  state.bestShelf = 25;
  state.research.push("Diastase", "Fermentation");
  state.automation.ratioKeeper = true;
  state.automation.buildersHand = true;
  state.automation.ratios.miller = 1;
  state.cells = 10;
  state.housing = 10;
  state.resources.rise = 10;
  state.resources.sugar = 10;

  step(state, 0.3, "active");
  expect(state.buildings.Bubble).toBe(1);
  expect(state.housing).toBe(15);
  expect(state.jobs.miller).toBe(9);
  expect(state.cells).toBeGreaterThan(10);
});
