// All constants and tables from the design.

/** Suffixes for groups of three decimal places, starting at a million. */
export const SUFFIXES = Object.freeze(["M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"] as const);

export const SUFFIX_START_EXPONENT = 6;
export const SCIENTIFIC_START_EXPONENT = 3;
export const VALUE_CAP = 1e300;
export const MIN_GROWING_PRICE_FACTOR = 1.1;

export const SAVE_VERSION = 1;
export const SAVE_MAX_BYTES = 512 * 1024;
export const MAX_RNG_STATE = 0xffff_ffff;
export const RESOURCE_NAMES = ["flour", "sugar", "rise", "tang", "murmurs", "crackers"] as const;
export const STARTING_CELLS = 10;
export const STARTING_FLOUR_CAP = 500;

export const MICROS_PER_SECOND = 1_000_000;
export const STEP_MICROS = 100_000;
export const STEP_SECONDS = STEP_MICROS / MICROS_PER_SECOND;
export const MAX_ADVANCE_SECONDS = 48 * 60 * 60 * 2;
export const FEED_WINDOW_MS = 1_000;
export const FEED_MAX_PER_SECOND = 10;
export const FEED_FLOUR = 5;
export const AUTOLYSE_MULTIPLIER = 2;
export const AUTOLYSE_RESEARCH = "Autolyse";
export const BONUS_MIN_FACTOR = 0.1;

export const GROWTH_RATE = 0.05;
export const BIRTH_SUGAR = 0.2;
