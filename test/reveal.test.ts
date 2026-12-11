import { expect, test } from "vitest";
import { feed } from "../src/core/actions";
import { assign } from "../src/core/jobs";
import { buyResearch } from "../src/core/research";
import { isShown, visibleTabs } from "../src/core/reveal";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

test("reveal: a tab appears only when its system unlocks", () => {
  const state = newGame(1);
  expect(visibleTabs(state)).toEqual(["Jar", "Settings"]);
  for (let time = 0; time < 4; time += 1) expect(feed(state, time)).toBe(true);
  expect(isShown(state, "Work")).toBe(false);
  expect(feed(state, 4)).toBe(true);
  expect(isShown(state, "Work")).toBe(true);
  expect(state.peakFlour).toBe(25);

  expect(assign(state, "ponderer", 10)).toBe(true);
  step(state, 0.9);
  expect(isShown(state, "Murmurs")).toBe(false);
  step(state, 0.2);
  expect(isShown(state, "Murmurs")).toBe(true);

  state.resources.murmurs = 1000;
  expect(buyResearch(state, "Diastase")).toBe(true);
  expect(isShown(state, "Build")).toBe(false);
  expect(buyResearch(state, "Fermentation")).toBe(true);
  expect(isShown(state, "Build")).toBe(true);
  expect(buyResearch(state, "Writing in Foam")).toBe(true);
  expect(isShown(state, "Chronicle")).toBe(true);
  expect(isShown(state, "Fridge")).toBe(false);
  expect(buyResearch(state, "Symbiosis")).toBe(true);
  expect(buyResearch(state, "Acid Wall")).toBe(true);
  expect(isShown(state, "Fridge")).toBe(true);
  expect(isShown(state, "Bake")).toBe(false);
  state.research = [];
  state.resources.flour = 0;
  state.resources.murmurs = 0;
  step(state, 0);
  expect(visibleTabs(state)).toEqual(["Jar", "Work", "Build", "Murmurs", "Fridge", "Chronicle", "Crumb Shots", "Settings"]);

  const converted = newGame(2);
  converted.resources.flour = 24.98;
  converted.research.push("Diastase");
  expect(assign(converted, "miller", 1)).toBe(true);
  expect(assign(converted, "enzymer", 1)).toBe(true);
  step(converted, 0.1);
  expect(converted.resources.flour).toBeLessThan(25);
  expect(converted.peakFlour).toBeCloseTo(25.02, 12);
  expect(isShown(converted, "Work")).toBe(true);
});
