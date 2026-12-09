import { expect, test } from "vitest";
import { feed } from "../src/core/actions";
import { MAX_ADVANCE_SECONDS, VALUE_CAP } from "../src/core/data";
import { newGame } from "../src/core/state";
import { batchSeconds, step } from "../src/core/step";

test("step: same seed and same actions give the same state", () => {
  const first = newGame(42);
  const second = newGame(42);
  const otherSeed = newGame(43);
  for (const state of [first, second, otherSeed]) {
    step(state, 0.25);
    feed(state, 250);
    step(state, 0.75);
    feed(state, 1000);
  }
  expect(first).toEqual(second);
  expect(first.rng.state).toBe(42);
  expect(otherSeed.rng.state).toBe(43);
  expect(first.resources.flour).toBe(10);
  expect(batchSeconds(first)).toBe(1);
});

test("step: no amount is ever NaN, infinite or negative", () => {
  for (const invalid of [NaN, -5, Infinity, VALUE_CAP * 2]) {
    const state = newGame(7);
    state.resources.rise = invalid;
    const before = structuredClone(state);
    expect(() => step(state, 0.1)).toThrow(/resources\.rise/);
    expect(state).toEqual(before);
  }
  const valid = newGame(7);
  valid.resources.rise = VALUE_CAP;
  step(valid, 0.1);
  expect(valid.resources.rise).toBe(VALUE_CAP);
});

test("step: integer ticks preserve carry across partitions", () => {
  const pieces = newGame(17);
  const whole = newGame(17);
  step(pieces, 0.05);
  expect(pieces.ticks).toBe(0);
  expect(pieces.carryMicros).toBe(50000);
  step(pieces, 0.05);
  for (let index = 0; index < 9; index += 1) step(pieces, 0.1);
  step(whole, 1);
  expect(pieces.ticks).toBe(10);
  expect(pieces.carryMicros).toBe(0);
  expect(batchSeconds(pieces)).toBe(1);
  expect(pieces).toEqual(whole);
});

test("step: invalid durations leave the state unchanged", () => {
  const state = newGame(12);
  const before = structuredClone(state);
  for (const invalid of [-1, NaN, Infinity, MAX_ADVANCE_SECONDS + 1]) {
    expect(() => step(state, invalid)).toThrow(/advance duration/);
    expect(state).toEqual(before);
  }
  state.ticks = Number.MAX_SAFE_INTEGER;
  expect(() => step(state, 0.1)).toThrow(/clock/);
  expect(state.ticks).toBe(Number.MAX_SAFE_INTEGER);
});
