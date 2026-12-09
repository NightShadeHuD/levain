import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { runPacing, verdict } from "../sim/pacing";

const report = runPacing();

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
