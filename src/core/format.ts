import { SCIENTIFIC_START_EXPONENT, SUFFIX_START_EXPONENT, SUFFIXES, VALUE_CAP } from "./data";

export type NumberStyle = "suffix" | "scientific";

function roundSignificant(value: number, up: boolean): { digits: string; exponent: number } {
  const nearest = value.toExponential(2);
  const [mantissa, exponentText] = nearest.split("e") as [string, string];
  let exponent = Number(exponentText);
  let coefficient = Number(mantissa.replace(".", ""));

  // Compare the decimal boundary with the original Number before scaling it for display.
  const candidate = Number(nearest);
  if (up && candidate < value) coefficient += 1;
  if (!up && candidate > value) coefficient -= 1;
  if (coefficient === 1000) {
    coefficient = 100;
    exponent += 1;
  } else if (coefficient === 99) {
    coefficient = 999;
    exponent -= 1;
  }
  return { digits: String(coefficient), exponent };
}

function format(value: number, up: boolean, mode: NumberStyle): string {
  if (!Number.isFinite(value) || value < 0 || value > VALUE_CAP) {
    throw new RangeError("Cannot format an amount outside the playable range");
  }

  const scientific = mode === "scientific";
  const startExponent = scientific ? SCIENTIFIC_START_EXPONENT : SUFFIX_START_EXPONENT;
  const limit = 10 ** startExponent;
  if (value < limit) {
    const whole = up ? Math.ceil(value) : Math.floor(value);
    if (whole < limit) return whole.toLocaleString("en-US");
    value = whole;
  }

  const { digits, exponent } = roundSignificant(value, up);
  const group = Math.floor((exponent - SUFFIX_START_EXPONENT) / 3);
  const suffix = scientific ? undefined : SUFFIXES[group];
  if (suffix === undefined) return `${digits[0]}.${digits.slice(1)}e${exponent}`;

  const wholeDigits = (exponent - SUFFIX_START_EXPONENT) % 3 + 1;
  if (wholeDigits === digits.length) return digits + suffix;
  return `${digits.slice(0, wholeDigits)}.${digits.slice(wholeDigits)}${suffix}`;
}

export function formatAmount(value: number, mode: NumberStyle = "suffix"): string {
  return format(value, false, mode);
}

export function formatCost(value: number, mode: NumberStyle = "suffix"): string {
  return format(value, true, mode);
}
