import { expect, test } from "vitest";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

test("growth: idle cells divide only with sugar and below the cap", () => {
  const empty = newGame(1);
  empty.housing = 20;
  step(empty, 0.1);
  expect(empty.cells).toBe(10);
  expect(empty.resources.sugar).toBe(0);

  const full = newGame(1);
  full.resources.sugar = 1;
  step(full, 0.1);
  expect(full.cells).toBe(10);
  expect(full.resources.sugar).toBe(1);

  const limited = newGame(1);
  limited.housing = 20;
  limited.resources.sugar = 0.005;
  step(limited, 0.1);
  expect(limited.cells).toBeCloseTo(10.025, 12);
  expect(limited.resources.sugar).toBe(0);

  const nearCap = newGame(1);
  nearCap.cells = 9.99;
  nearCap.resources.sugar = 1;
  step(nearCap, 0.1);
  expect(nearCap.cells).toBe(10);
  expect(nearCap.resources.sugar).toBeCloseTo(0.998, 12);
  step(nearCap, 0.1);
  expect(nearCap.resources.sugar).toBeCloseTo(0.998, 12);
});
