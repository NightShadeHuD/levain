import { expect, test } from "vitest";
import { discard } from "../src/core/actions";
import { assign, idleCells } from "../src/core/jobs";
import { newGame } from "../src/core/state";

test("discard: idle cells become crackers", () => {
  const state = newGame(1);
  state.housing = 40;
  state.cells = 40;
  expect(assign(state, "miller", 3)).toBe(true);
  expect(discard(state, 25)).toBe(0);
  state.research.push("Diastase", "Fermentation");
  expect(discard(state, 25)).toBe(9);
  expect(state.resources.crackers).toBe(9);
  expect(idleCells(state)).toBe(28);
  expect(state.jobs.miller).toBe(3);

  state.cells = 6;
  const before = structuredClone(state);
  expect(discard(state, 10)).toBe(0);
  expect(discard(state, 30)).toBe(0);
  expect(state).toEqual(before);
});
