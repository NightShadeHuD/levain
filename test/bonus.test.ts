import { expect, test } from "vitest";
import { combine } from "../src/core/bonus";
import { VALUE_CAP } from "../src/core/data";

test("bonuses: sources add within and multiply across", () => {
  expect(combine([])).toBe(1);
  expect(combine([
    { source: "heritage", percent: 10 },
    { source: "heritage", percent: 20 },
    { source: "strain", percent: 50 },
  ])).toBeCloseTo(1.95, 12);
  expect(combine([
    { source: "doctrine", percent: -120 },
    { source: "strain", percent: 100 },
  ])).toBe(0.2);
  expect(combine([
    { source: "heritage", percent: VALUE_CAP },
    { source: "strain", percent: VALUE_CAP },
  ])).toBe(VALUE_CAP);
  expect(() => combine([{ source: "heritage", percent: NaN }])).toThrow(/heritage/);
});
