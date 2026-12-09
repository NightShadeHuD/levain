import { expect, test } from "vitest";
import { costOf, costOfN, maxAffordable, canAfford } from "../src/core/cost";

test("cost: buying n at once costs the same as n single buys", () => {
  // costOfN should equal the sum of individual costs
  const base = 10;
  const factor = 1.15;
  const owned = 0;

  // Sum of single costs
  let singleSum = 0;
  for (let i = 0; i < 5; i++) {
    const price = costOf(base, factor, owned + i);
    if (price === null) throw new Error("Expected an affordable single quote");
    singleSum += price;
  }

  // costOfN for 5 items
  const nCost = costOfN(base, factor, owned, 5);

  expect(nCost).toBeCloseTo(singleSum, 10);

  // Test with different parameters
  const base2 = 100;
  const factor2 = 1.5;
  const owned2 = 3;
  const n = 10;

  let singleSum2 = 0;
  for (let i = 0; i < n; i++) {
    const price = costOf(base2, factor2, owned2 + i);
    if (price === null) throw new Error("Expected an affordable single quote");
    singleSum2 += price;
  }

  const nCost2 = costOfN(base2, factor2, owned2, n);
  expect(nCost2).toBeCloseTo(singleSum2, 10);

  // Edge case: n = 0
  expect(costOfN(base, factor, owned, 0)).toBe(0);

  // Edge case: factor = 1
  expect(costOfN(10, 1, 0, 5)).toBe(50);
});

test("cost: costOf returns base × factor^owned", () => {
  expect(costOf(10, 1.15, 0)).toBe(10);
  expect(costOf(10, 1.15, 1)).toBeCloseTo(10 * 1.15, 10);
  expect(costOf(10, 1.15, 2)).toBeCloseTo(10 * 1.15 * 1.15, 10);
});

test("cost: maxAffordable returns the largest affordable n", () => {
  const base = 10;
  const factor = 1.15;

  // Can afford at least 1
  expect(maxAffordable(base, factor, 0, 10)).toBeGreaterThanOrEqual(1);

  // Test exactness: result and result+1
  const have = 100;
  const result = maxAffordable(base, factor, 0, have);
  expect(costOfN(base, factor, 0, result)).toBeLessThanOrEqual(have);
  if (result < 10000) {
    expect(costOfN(base, factor, 0, result + 1)).toBeGreaterThan(have);
  }

  // Can't afford anything
  expect(maxAffordable(base, factor, 0, 0)).toBe(0);
  expect(maxAffordable(base, factor, 0, 9)).toBe(0);
});

test("cost: canAfford compares exact numbers", () => {
  expect(canAfford(10, 10)).toBe(true);
  expect(canAfford(10, 10.01)).toBe(false);
  expect(canAfford(10.01, 10)).toBe(true);
  expect(canAfford(9.99, 10)).toBe(false);
});

test("cost: a bulk quote sums exactly the same floating-point prices as single quotes", () => {
  const balance = 67.42381249999998;
  expect(costOfN(10, 1.15, 0, 5)).toBe(balance);
  expect(maxAffordable(10, 1.15, 0, balance)).toBe(5);
  expect(maxAffordable(10, 1.15, 0, 67.42381249999997)).toBe(4);
  expect(costOfN(10, 1.15, 18, 1)).toBe(costOf(10, 1.15, 18));
});

test("cost: buy max reaches the largest payable quantity", () => {
  expect(maxAffordable(1, 1, 0, 10010)).toBe(10010);
  expect(maxAffordable(1, 1, Number.MAX_SAFE_INTEGER - 1, 10010)).toBe(1);
  expect(maxAffordable(1e300, 1.4, 0, 1e300)).toBe(1);
  expect(costOfN(1e300, 1.4, 0, 100)).toBeNull();
  expect(costOf(100, 1.4, 3000)).toBeNull();
  const payable = costOf(1e-200, 1e200, 2);
  if (payable === null) throw new Error("Expected a payable price");
  expect(payable / 1e200).toBeCloseTo(1, 12);
});

test("cost: invalid inputs and unreachable quotes cannot authorize a purchase", () => {
  expect(maxAffordable(10, 1.15, 0, NaN)).toBe(0);
  expect(canAfford(Infinity, Infinity)).toBe(false);
  expect(canAfford(0, -1)).toBe(false);
  expect(canAfford(1e300, null)).toBe(false);
  expect(() => costOf(0, 1.15, 0)).toThrow(RangeError);
  expect(() => costOfN(10, 1.15, 0, 1.5)).toThrow(RangeError);
});
