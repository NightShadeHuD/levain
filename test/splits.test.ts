import { expect, test } from "vitest";
import { bakeAdvisor, carryMinuteProgress, latestSplit, recordMotherRate, recordSplit } from "../src/core/splits";
import { newGame } from "../src/core/state";
import { BAKE_PEAK_TICKS, TICKS_PER_MINUTE } from "../src/core/data";
import { step } from "../src/core/step";
import { startForay } from "../src/core/fridge";

test("splits: each fifth shelf is compared with the best batch", () => {
  const state = newGame(1);
  state.ticks = 100;
  recordSplit(state, 4);
  expect(state.minute.splits).toEqual({});
  recordSplit(state, 5);
  expect(latestSplit(state)).toEqual({ shelf: 5, ticks: 101, difference: null });

  const carried = carryMinuteProgress(state, 0);
  expect(carried.bestSplits).toEqual({ 5: 101 });
  const nextBatch = newGame(2);
  nextBatch.minute = carried;
  nextBatch.ticks = 200;
  recordSplit(nextBatch, 5);
  expect(latestSplit(nextBatch)).toEqual({ shelf: 5, ticks: 201, difference: 100 });
  nextBatch.ticks += 1;
  recordSplit(nextBatch, 10);
  expect(latestSplit(nextBatch)).toEqual({ shelf: 10, ticks: 202, difference: null });
});

test("splits: regular combat records arrival at shelf five and Forays do not", () => {
  const regular = newGame(12);
  regular.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  regular.guardTarget = 10;
  Object.assign(regular.fridge, { shelf: 4, jar: 10, moldHp: 0.1 });
  regular.bestShelf = 3;
  step(regular, 0.1);
  expect(regular.fridge.shelf).toBe(5);
  expect(regular.minute.splits).toEqual({ 5: 1 });

  const expedition = newGame(13);
  expedition.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Scoring", "Cartography");
  expedition.guardTarget = 4;
  expedition.bestShelf = 10;
  Object.assign(expedition.fridge, { shelf: 11, moldHp: 100 });
  expedition.resources.crackers = 100;
  expect(startForay(expedition, 10)).toBe(true);
  expedition.fridge.foray!.moldHp = 0.1;
  step(expedition, 0.1);
  expect(expedition.minute.splits).toEqual({});
});

test("bake advisor: quotes current and best rates, then calls a five-minute peak", () => {
  const state = newGame(5);
  state.ticks = TICKS_PER_MINUTE;
  recordMotherRate(state, 12);
  expect(bakeAdvisor(state, 12)).toEqual({ current: 12, best: 0, peaked: false });
  state.minute.bestRate = 12;
  state.ticks = TICKS_PER_MINUTE + BAKE_PEAK_TICKS;
  expect(bakeAdvisor(state, 12)).toEqual({ current: 12 / 6, best: 12, peaked: true });
});
