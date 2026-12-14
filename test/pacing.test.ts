import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { deepVerdict, runDeepPacing, runPacing, verdict } from "../sim/pacing";

const report = runPacing();
const deep = runDeepPacing();

test("pacing: the fixed-tick bot meets the opening and ten-bake targets", () => {
  expect(verdict(report)).toEqual([]);
  expect(report.completedBakes).toBe(10);
  expect(report.batches[0]?.shelf).toBe(10);
  expect(report.batches[1]?.shelf).toBe(10);
  expect(report.firstHour.duration).toBe(3600);
});

test("pacing: a stalled or slow opening fails the target report", () => {
  const slow = structuredClone(report);
  slow.batches[0]!.shelfTen = 61 * 60;
  expect(verdict(slow)).toContain("The first bake must be possible in 30–60 minutes");
  const unfinished = structuredClone(report);
  unfinished.completedBakes = 9;
  expect(verdict(unfinished)).toContain("The best shelf must rise in at least seven of ten bakes");
});

test("pacing: the command prints a passing verdict", () => {
  const output = execFileSync(process.execPath, ["sim/run.mjs"], { encoding: "utf8" });
  expect(output.trim().split("\n").at(-1)).toBe("pacing: all targets met");
});

test("pacing: the deep bot reaches 20 bakes with Trials and Bakery bonuses", () => {
  expect(deepVerdict(deep)).toEqual([]);
  expect(deep.completedBakes).toBe(20);
  expect(deep.batches).toHaveLength(20);
  expect(deep.bestShelf).toBeGreaterThanOrEqual(15);
  expect(deep.trialsWon.length).toBeGreaterThanOrEqual(1);
  expect(deep.bakeryWindowCount).toBeGreaterThanOrEqual(10);
  expect(deep.bakeryBonusTotal).toBeGreaterThan(0);
});

test("pacing: a deep run missing Trials or Bakery fails the deep verdict", () => {
  const noTrials = structuredClone(deep);
  noTrials.trialsWon = [];
  expect(deepVerdict(noTrials)).toContain("The deep bot must win at least one Grain Trial");
  const noBakery = structuredClone(deep);
  noBakery.bakeryWindowCount = 0;
  expect(deepVerdict(noBakery)).toContain("The deep bot must place loaves in the Bakery window");
  const zeroBonus = structuredClone(deep);
  zeroBonus.bakeryBonusTotal = 0;
  expect(deepVerdict(zeroBonus)).toContain("Placed Bakery loaves must grant a positive bonus");
});
