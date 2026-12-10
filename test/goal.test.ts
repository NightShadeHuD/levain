import { expect, test } from "vitest";
import { RESEARCH_NAMES } from "../src/core/data";
import { nextGoal } from "../src/core/goal";
import { newGame } from "../src/core/state";

test("goal: the next-goal line always names the nearest unlock", () => {
  const state = newGame(1);
  expect(nextGoal(state)).toEqual({ label: "Work", current: 0, required: 25, unit: "flour" });

  state.peakFlour = 20;
  state.murmursEver = 0.9;
  expect(nextGoal(state)).toEqual({ label: "Murmurs", current: 0.9, required: 1, unit: "murmurs" });

  state.peakFlour = 25;
  state.revealed.push("Work");
  expect(nextGoal(state)).toEqual({ label: "Murmurs", current: 0.9, required: 1, unit: "murmurs" });

  state.murmursEver = 1;
  state.revealed.push("Murmurs");
  expect(nextGoal(state)).toEqual({ label: "Diastase", current: 0, required: 10, unit: "murmurs" });

  state.research.push("Diastase");
  expect(nextGoal(state)).toEqual({ label: "Fermentation", current: 0, required: 25, unit: "murmurs" });

  state.research = [...RESEARCH_NAMES];
  state.revealed.push("Build", "Chronicle", "Fridge", "Bake", "Trials", "Strains");
  state.bestShelf = 40;
  state.fridge.shelf = 6;
  state.fridge.jar = 1;
  expect(nextGoal(state)).toEqual({ label: "Bake", current: 5, required: 10, unit: "shelves" });

  state.fridge.shelf = 11;
  expect(nextGoal(state)).toBeNull();
});

test("goal: an affordable unbought research item remains the goal after its tab appears", () => {
  const state = newGame(2);
  state.research = ["Diastase", "Fermentation", "Hydration", "Grinding Stones", "Autolyse",
    "Writing in Foam", "Symbiosis", "Stretch and Fold"];
  state.resources.murmurs = 500;
  state.murmursEver = 500;
  state.peakFlour = 25;
  state.revealed.push("Work", "Murmurs", "Build", "Chronicle", "Fridge");
  expect(nextGoal(state)).toEqual({ label: "Acid Wall", current: 500, required: 400, unit: "murmurs" });
});

test("goal: initial Murmurs needs Work or ponderer progress", () => {
  const state = newGame(3);
  state.peakFlour = 25;
  expect(nextGoal(state)?.label).toBe("Diastase");
  state.jobs.ponderer = 1;
  expect(nextGoal(state)?.label).toBe("Murmurs");
});
