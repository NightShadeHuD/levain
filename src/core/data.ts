// All constants and tables from the design.

/** Suffixes for groups of three decimal places, starting at a million. */
export const SUFFIXES = Object.freeze(["M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"] as const);

export const SUFFIX_START_EXPONENT = 6;
export const SCIENTIFIC_START_EXPONENT = 3;
export const VALUE_CAP = 1e300;
export const MIN_GROWING_PRICE_FACTOR = 1.1;
