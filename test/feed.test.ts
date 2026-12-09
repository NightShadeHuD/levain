import { expect, test } from "vitest";
import { feed } from "../src/core/actions";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

test("feed: one feed adds 5 flour, 10 after Autolyse", () => {
  const state = newGame(2);
  expect(feed(state, 100)).toBe(true);
  expect(state.resources.flour).toBe(5);
  state.research.push("Autolyse");
  expect(feed(state, 200)).toBe(true);
  expect(state.resources.flour).toBe(15);
  expect(state.tallies.devotion).toBe(2);
});

test("feed: at most 10 feeds a second count", () => {
  const state = newGame(2);
  for (let time = 990; time < 1000; time += 1) expect(feed(state, time)).toBe(true);
  const before = structuredClone(state);
  expect(feed(state, 1000)).toBe(false);
  expect(state).toEqual(before);
  step(state, 60);
  expect(feed(state, 1989)).toBe(false);
  expect(feed(state, 1990)).toBe(true);
  expect(feed(state, 1990)).toBe(false);
  expect(state.resources.flour).toBe(55);
  expect(state.tallies.devotion).toBe(11);
});

test("feed: capped and invalid input leave the state unchanged", () => {
  const state = newGame(2);
  state.resources.flour = 498;
  expect(feed(state, 200)).toBe(true);
  expect(state.resources.flour).toBe(500);
  expect(state.feedTimes).toEqual([200]);
  const before = structuredClone(state);
  expect(feed(state, 201)).toBe(false);
  for (const invalid of [NaN, Infinity, 199, 200.5]) {
    expect(() => feed(state, invalid)).toThrow(/timestamp/);
  }
  expect(state).toEqual(before);
});
