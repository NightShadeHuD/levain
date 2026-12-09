import { BONUS_MIN_FACTOR, VALUE_CAP } from "./data";

interface Modifier {
  source: string;
  percent: number;
}

export function combine(sources: readonly Modifier[]): number {
  const sums = new Map<string, number>();
  for (const { source, percent } of sources) {
    if (!Number.isFinite(percent) || Math.abs(percent) > VALUE_CAP) {
      throw new RangeError(`Invalid percent from ${source}`);
    }
    sums.set(source, (sums.get(source) ?? 0) + percent);
  }

  const factors = Array.from(sums.values(), sum => Math.max(BONUS_MIN_FACTOR, 1 + sum / 100));
  const product = factors.reduce((total, factor) => total * factor, 1);
  if (Number.isFinite(product) && product > 0) return Math.min(VALUE_CAP, product);

  const logProduct = factors.reduce((total, factor) => total + Math.log(factor), 0);
  return Math.min(VALUE_CAP, Math.exp(logProduct));
}
