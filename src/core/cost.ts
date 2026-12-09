import { MIN_GROWING_PRICE_FACTOR, VALUE_CAP } from "./data";

function isAmount(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= VALUE_CAP;
}

function checkCurve(base: number, factor: number, owned: number): void {
  if (!isAmount(base) || base === 0) throw new RangeError("Invalid base price");
  if (!Number.isFinite(factor) || (factor !== 1 && factor < MIN_GROWING_PRICE_FACTOR)) {
    throw new RangeError("Invalid price growth factor");
  }
  if (!Number.isSafeInteger(owned) || owned < 0) throw new RangeError("Invalid owned count");
}

function priceAt(base: number, factor: number, owned: number): number {
  const growth = factor ** owned;
  // A small base can keep the price payable even when the power alone overflows.
  return Number.isFinite(growth) ? base * growth : Math.exp(Math.log(base) + owned * Math.log(factor));
}

/** Null means the next price exceeds the largest playable balance. */
export function costOf(base: number, factor: number, owned: number): number | null {
  checkCurve(base, factor, owned);
  const price = priceAt(base, factor, owned);
  return price <= VALUE_CAP ? price : null;
}

function sumGrowingPrices(base: number, factor: number, owned: number, limit: number, balance: number) {
  let total = 0;
  let quantity = 0;
  while (quantity < limit) {
    const price = priceAt(base, factor, owned + quantity);
    const next = total + price;
    if (next > balance) break;
    total = next;
    quantity += 1;
  }
  return { total, quantity };
}

/** Sum single prices in purchase order. Null means the quote exceeds the balance cap. */
export function costOfN(base: number, factor: number, owned: number, n: number): number | null {
  checkCurve(base, factor, owned);
  if (!Number.isSafeInteger(n) || n < 0 || n > Number.MAX_SAFE_INTEGER - owned) {
    throw new RangeError("Invalid purchase count");
  }
  if (factor === 1) {
    const total = base * n;
    return total <= VALUE_CAP ? total : null;
  }
  const quote = sumGrowingPrices(base, factor, owned, n, VALUE_CAP);
  return quote.quantity === n ? quote.total : null;
}

/** The largest representable quantity whose quote is within the balance. */
export function maxAffordable(base: number, factor: number, owned: number, have: number): number {
  checkCurve(base, factor, owned);
  if (!isAmount(have) || have === 0) return 0;
  const limit = Number.MAX_SAFE_INTEGER - owned;
  if (factor !== 1) return sumGrowingPrices(base, factor, owned, limit, have).quantity;

  let low = 0;
  let high = limit;
  while (low < high) {
    const mid = low + Math.ceil((high - low) / 2);
    if (base * mid <= have) low = mid;
    else high = mid - 1;
  }
  return low;
}

export function canAfford(have: number, cost: number | null): boolean {
  return cost !== null && isAmount(have) && isAmount(cost) && have >= cost;
}
