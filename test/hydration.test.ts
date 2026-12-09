import { expect, test } from "vitest";
import { setHydration } from "../src/core/actions";
import { assign } from "../src/core/jobs";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

test("hydration: growth, rise and tang follow the slider", () => {
  const locked = newGame(1);
  expect(setHydration(locked, 1.5)).toBe(false);
  expect(locked.hydration).toBe(1);
  locked.research.push("Hydration");
  expect(setHydration(locked, 0.73)).toBe(true);
  expect(locked.hydration).toBe(0.7);
  expect(setHydration(locked, 2)).toBe(true);
  expect(locked.hydration).toBe(1.5);
  expect(setHydration(locked, NaN)).toBe(false);
  expect(locked.hydration).toBe(1.5);

  for (const [hydration, cells, rise, tang] of [[0.5, 10.02, 0.015, 0.03], [1, 10.04, 0.03, 0.02], [1.5, 10.06, 0.045, 0.01]] as const) {
    const state = newGame(1);
    state.research.push("Diastase", "Fermentation", "Hydration", "Symbiosis");
    state.housing = 20;
    state.resources.sugar = 1;
    expect(assign(state, "fermenter", 1)).toBe(true);
    expect(assign(state, "sourer", 1)).toBe(true);
    expect(setHydration(state, hydration)).toBe(true);
    step(state, 0.1);
    expect(state.cells).toBeCloseTo(cells, 12);
    expect(state.resources.rise).toBeCloseTo(rise, 12);
    expect(state.resources.tang).toBeCloseTo(tang, 12);
  }
});
