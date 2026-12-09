import { expect, test } from "vitest";
import { assign, idleCells } from "../src/core/jobs";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

function unlocked() {
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  return state;
}

test("jobs: a job with no input makes nothing", () => {
  const state = unlocked();
  expect(assign(state, "enzymer", 1)).toBe(true);
  expect(assign(state, "fermenter", 1)).toBe(true);
  expect(assign(state, "sourer", 1)).toBe(true);
  step(state, 0.1);
  expect(state.resources.flour).toBe(0);
  expect(state.resources.sugar).toBe(0);
  expect(state.resources.rise).toBe(0);
  expect(state.resources.tang).toBe(0);
});

test("jobs: rates match the table", () => {
  const state = unlocked();
  for (const job of ["miller", "ponderer", "enzymer", "fermenter", "sourer"] as const) {
    expect(assign(state, job, 2)).toBe(true);
  }
  state.resources.flour = 1;
  state.resources.sugar = 1;
  step(state, 0.1);
  expect(state.resources.flour).toBeCloseTo(0.98, 12);
  expect(state.resources.sugar).toBeCloseTo(0.98, 12);
  expect(state.resources.murmurs).toBeCloseTo(0.02, 12);
  expect(state.tallies.thought).toBeCloseTo(0.002, 12);
  expect(state.resources.rise).toBeCloseTo(0.06, 12);
  expect(state.resources.tang).toBeCloseTo(0.04, 12);

  const fresh = unlocked();
  fresh.resources.flour = 499.99;
  fresh.resources.sugar = 500;
  expect(assign(fresh, "miller", 2)).toBe(true);
  expect(assign(fresh, "enzymer", 1)).toBe(true);
  step(fresh, 0.1);
  expect(fresh.resources.flour).toBe(500);
  expect(fresh.resources.sugar).toBe(500);
});

test("step: short sugar is shared in proportion", () => {
  const state = unlocked();
  state.housing = 20;
  state.resources.sugar = 0.034;
  expect(assign(state, "fermenter", 1)).toBe(true);
  expect(assign(state, "sourer", 1)).toBe(true);
  step(state, 0.1);
  expect(state.cells).toBeCloseTo(10.02, 12);
  expect(state.resources.rise).toBeCloseTo(0.015, 12);
  expect(state.resources.tang).toBeCloseTo(0.01, 12);
  expect(state.resources.sugar).toBe(0);
});

test("jobs: after losses, jobs are cut in the set order", () => {
  const state = unlocked();
  for (const job of ["miller", "ponderer", "enzymer", "fermenter", "sourer"] as const) {
    expect(assign(state, job, 2)).toBe(true);
  }
  expect(assign(state, "guard", 12)).toBe(true);
  state.cells = 9;
  step(state, 0.1);
  expect(state.jobs).toEqual({ miller: 2, ponderer: 1, enzymer: 2, fermenter: 2, sourer: 2 });
  state.cells = 3.4;
  step(state, 0.1);
  expect(state.jobs).toEqual({ miller: 2, ponderer: 0, enzymer: 1, fermenter: 0, sourer: 0 });
  expect(state.guardTarget).toBe(12);
  expect(idleCells(state)).toBeCloseTo(0.402, 12);
});

test("jobs: assignments require eligible workers and leave a guard target waiting", () => {
  const state = newGame(1);
  const before = structuredClone(state);
  expect(assign(state, "miller", -1)).toBe(false);
  expect(assign(state, "miller", -0)).toBe(false);
  expect(assign(state, "miller", 0.5)).toBe(false);
  expect(assign(state, "miller", 11)).toBe(false);
  expect(assign(state, "enzymer", 1)).toBe(false);
  expect(assign(state, "guard", 1)).toBe(false);
  expect(state).toEqual(before);

  state.research.push("Acid Wall");
  expect(assign(state, "miller", 6)).toBe(true);
  expect(assign(state, "ponderer", 5)).toBe(false);
  expect(assign(state, "miller", 0)).toBe(true);
  expect(assign(state, "guard", 12)).toBe(true);
  expect(state.guardTarget).toBe(12);
  expect(idleCells(state)).toBe(10);
});
