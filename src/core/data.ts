// All constants and tables from the design.

/** Suffixes for groups of three decimal places, starting at a million. */
export const SUFFIXES = Object.freeze(["M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"] as const);

export const SUFFIX_START_EXPONENT = 6;
export const SCIENTIFIC_START_EXPONENT = 3;
export const VALUE_CAP = 1e300;
export const MIN_GROWING_PRICE_FACTOR = 1.1;

export const SAVE_VERSION = 22;
export const UTC_DAY_MS = 86_400_000;
export const DAILY_FLOUR = [
  { name: "Spelt", bonuses: { flour: 25 } },
  { name: "Einkorn", bonuses: { growth: 25 } },
  { name: "Emmer", bonuses: { tang: 25 } },
  { name: "Rye", bonuses: { rise: 25 } },
  { name: "Malted barley", bonuses: { sugar: 25 } },
  { name: "Buckwheat", bonuses: { murmurs: 25 } },
  { name: "Khorasan", bonuses: { flour: 15, growth: 15 } },
  { name: "Oat", bonuses: { growth: 15, sugar: 15 } },
  { name: "Sorghum", bonuses: { tang: 15, rise: 15 } },
  { name: "Millet", bonuses: { flour: 15, murmurs: 15 } },
  { name: "Teff", bonuses: { sugar: 15, tang: 15 } },
  { name: "Rice", bonuses: { rise: 15, murmurs: 15 } },
] as const;
export type DailyStat = "flour" | "growth" | "tang" | "rise" | "sugar" | "murmurs";
export const CRUMB_SHOT_FLOUR_PERCENT = 0.01;
export const MILESTONE_NO_WARM_SHELF = 10;
export const MILESTONE_FAST_BAKE_TICKS = 6000;
export const MILESTONE_STIFF_HYDRATION = 0.5;
export const MILESTONE_COUNTERS = ["feeds", "wins", "noWarm", "fastBake", "stiffWin", "grudgeWin"] as const;

export type MilestoneMetric = "feeds" | "wins" | "noWarm" | "fastBake" | "stiffWin" | "grudgeWin"
  | "shelf" | "bakes" | "research" | "cells" | "mother" | "arrangements" | "trials" | "strains" | "heritage" | "flour" | "murmurs";
type MilestoneRule = { metric: MilestoneMetric; at: number };
export const CRUMB_SHOTS = [
  { id: "fifty-feeds", metric: "feeds", at: 50, hidden: false },
  { id: "five-hundred-feeds", metric: "feeds", at: 500, hidden: false },
  { id: "hundred-feeds", metric: "feeds", at: 100, hidden: false },
  { id: "thousand-feeds", metric: "feeds", at: 1000, hidden: false },
  { id: "first-victory", metric: "wins", at: 1, hidden: false },
  { id: "ten-victories", metric: "wins", at: 10, hidden: false },
  { id: "first-shelf", metric: "shelf", at: 1, hidden: false },
  { id: "fifth-shelf", metric: "shelf", at: 5, hidden: false },
  { id: "tenth-shelf", metric: "shelf", at: 10, hidden: false },
  { id: "first-bake", metric: "bakes", at: 1, hidden: false },
  { id: "five-bakes", metric: "bakes", at: 5, hidden: false },
  { id: "ten-bakes", metric: "bakes", at: 10, hidden: false },
  { id: "first-research", metric: "research", at: 1, hidden: false },
  { id: "five-research", metric: "research", at: 5, hidden: false },
  { id: "hundred-cells", metric: "cells", at: 100, hidden: false },
  { id: "first-mother", metric: "mother", at: 1, hidden: false },
  { id: "first-arrangement", metric: "arrangements", at: 1, hidden: false },
  { id: "first-trial", metric: "trials", at: 1, hidden: false },
  { id: "first-strain", metric: "strains", at: 1, hidden: false },
  { id: "first-heritage", metric: "heritage", at: 1, hidden: false },
  { id: "cold-tenth", metric: "noWarm", at: 1, hidden: true },
  { id: "quick-bake", metric: "fastBake", at: 1, hidden: true },
  { id: "stiff-victory", metric: "stiffWin", at: 1, hidden: true },
  { id: "old-grudge", metric: "grudgeWin", at: 1, hidden: true },
  { id: "ten-thousand-feeds", metric: "feeds", at: 10000, hidden: true },
  { id: "hundred-victories", metric: "wins", at: 100, hidden: true },
  { id: "twentieth-shelf", metric: "shelf", at: 20, hidden: true },
  { id: "fiftieth-shelf", metric: "shelf", at: 50, hidden: true },
  { id: "hundredth-shelf", metric: "shelf", at: 100, hidden: true },
  { id: "thousandth-shelf", metric: "shelf", at: 1000, hidden: true },
  { id: "back-wall", metric: "shelf", at: 2000, hidden: true },
  { id: "twenty-bakes", metric: "bakes", at: 20, hidden: true },
  { id: "hundred-bakes", metric: "bakes", at: 100, hidden: true },
  { id: "ten-research", metric: "research", at: 10, hidden: true },
  { id: "thousand-cells", metric: "cells", at: 1000, hidden: true },
  { id: "thousand-mother", metric: "mother", at: 1000, hidden: true },
  { id: "four-arrangements", metric: "arrangements", at: 4, hidden: true },
  { id: "all-arrangements", metric: "arrangements", at: 8, hidden: true },
  { id: "thousand-flour", metric: "flour", at: 1000, hidden: true },
  { id: "thousand-murmurs", metric: "murmurs", at: 1000, hidden: true },
] as const satisfies readonly (MilestoneRule & { id: string; hidden: boolean })[];
export type CrumbShotId = typeof CRUMB_SHOTS[number]["id"];
export const CHRONICLE_PAGES = [
  { id: "the-hand", metric: "feeds", at: 1 },
  { id: "daily-bread", metric: "feeds", at: 10 },
  { id: "a-hundred-visits", metric: "feeds", at: 100 },
  { id: "a-thousand-visits", metric: "feeds", at: 1000 },
  { id: "first-guard", metric: "wins", at: 1 },
  { id: "ten-jars", metric: "wins", at: 10 },
  { id: "first-shelf", metric: "shelf", at: 1 },
  { id: "the-fifth", metric: "shelf", at: 5 },
  { id: "the-tenth", metric: "shelf", at: 10 },
  { id: "the-twentieth", metric: "shelf", at: 20 },
  { id: "the-fiftieth", metric: "shelf", at: 50 },
  { id: "the-hundredth", metric: "shelf", at: 100 },
  { id: "the-back-wall", metric: "shelf", at: 2000 },
  { id: "first-ponderer", metric: "research", at: 1 },
  { id: "glass-school", metric: "research", at: 5 },
  { id: "glass-library", metric: "research", at: 10 },
  { id: "first-oven", metric: "bakes", at: 1 },
  { id: "five-ovens", metric: "bakes", at: 5 },
  { id: "ten-ovens", metric: "bakes", at: 10 },
  { id: "twenty-ovens", metric: "bakes", at: 20 },
  { id: "the-crowd", metric: "cells", at: 100 },
  { id: "the-city", metric: "cells", at: 1000 },
  { id: "mother", metric: "mother", at: 1 },
  { id: "inheritance", metric: "heritage", at: 1 },
  { id: "a-stranger", metric: "strains", at: 1 },
  { id: "the-trial", metric: "trials", at: 1 },
  { id: "the-display", metric: "arrangements", at: 1 },
  { id: "the-market", metric: "arrangements", at: 4 },
  { id: "the-grudge", metric: "grudgeWin", at: 1 },
  { id: "harvest-festival", metric: "arrangements", at: 8 },
] as const satisfies readonly (MilestoneRule & { id: string })[];
export type ChroniclePageId = typeof CHRONICLE_PAGES[number]["id"];
export const AUTOMATION_RATIO_MAX = 1_000_000;
export const AUTOMATION_RATIO_BAKES = 3;
export const AUTOMATION_BUILDER_SHELF = 25;
export const AUTOMATION_TIMER_BAKES = 20;
export const AUTOMATION_DEFAULT_BAKE_SHELF = 15;
export const FORAY_JARS = 5;
export const FORAY_RESEARCH = "Cartography";
export const FORAY_PRICE_PER_SHELF = 10;
export const FORAY_LOOT_FACTOR = 3;
export const FORAY_STRAIN_FIRST_SHELF = 10;
export const FORAY_STRAIN_ODDS = 25;
export const SAVE_MAX_BYTES = 512 * 1024;
export const MAX_RNG_STATE = 0xffff_ffff;
export const RESOURCE_NAMES = ["flour", "sugar", "rise", "tang", "murmurs", "crackers"] as const;
export const STARTING_CELLS = 10;
export const STARTING_FLOUR_CAP = 500;

export const MICROS_PER_SECOND = 1_000_000;
export const STEP_MICROS = 100_000;
export const STEP_SECONDS = STEP_MICROS / MICROS_PER_SECOND;
export const MAX_ADVANCE_SECONDS = 48 * 60 * 60 * 2;
export const AWAY_GAP_SECONDS = 60;
export const SECONDS_PER_MINUTE = 60;
export const TICKS_PER_MINUTE = SECONDS_PER_MINUTE / STEP_SECONDS;
export const FEAST_FIRST_SHELF = 20;
export const FEAST_TICKS = TICKS_PER_MINUTE;
export const FEAST_JOB_FACTOR = 2;
export const RAISIN_MIN_TICKS = 3 * TICKS_PER_MINUTE;
export const RAISIN_MAX_TICKS = 8 * TICKS_PER_MINUTE;
export const RAISIN_RNG_SALT = 0x72616973;
export const RAISIN_BOOST_TICKS = 30 / STEP_SECONDS;
export const RAISIN_BOOST_FACTOR = 3;
export const RAISIN_PRODUCTION_TICKS = TICKS_PER_MINUTE;
export const SPLIT_SHELF_INTERVAL = 5;
export const BAKE_PEAK_TICKS = 5 * TICKS_PER_MINUTE;
export const BASE_AWAY_SECONDS = 8 * SECONDS_PER_MINUTE ** 2;
export const COLD_PATIENCE_AWAY_SECONDS = 2 * SECONDS_PER_MINUTE ** 2;
export const MAX_AWAY_SECONDS = 48 * SECONDS_PER_MINUTE ** 2;
export const AWAY_SPEED = 0.5;
export const MILLISECONDS_PER_SECOND = 1_000;
export const GREAT_RISING_SECONDS = 4;
export const AUTOSAVE_MS = 30 * MILLISECONDS_PER_SECOND;
export const EXPORT_INTERVAL_MS = 7 * 24 * 60 * 60 * MILLISECONDS_PER_SECOND;
export const FEED_WINDOW_MS = 1_000;
export const FEED_MAX_PER_SECOND = 10;
export const FEED_FLOUR = 5;
export const AUTOLYSE_MULTIPLIER = 2;
export const AUTOLYSE_RESEARCH = "Autolyse";
export const BONUS_MIN_FACTOR = 0.1;
export const DOCTRINE_PREVIEW_TICK = 10 * 60 / STEP_SECONDS;
export const DOCTRINE_FINISH_TICK = 15 * 60 / STEP_SECONDS;
export const DOCTRINE_LEAD_FACTOR = 1.1;
export const DOCTRINE_NAMES = ["The Hand Provides", "Glass Philosophy", "The Acid Creed", "The Middle Rise"] as const;
export type Doctrine = typeof DOCTRINE_NAMES[number];
export type DoctrineEffect = "feed" | "flour" | "murmurs" | "researchCost" | "guardAttack" | "tang" | "growth" | "jobs";
export const DOCTRINE_FACTORS: Record<Doctrine, Partial<Record<DoctrineEffect, number>>> = {
  "The Hand Provides": { feed: 5, flour: 1.2, murmurs: 0.75 },
  "Glass Philosophy": { murmurs: 1.5, researchCost: 0.9, guardAttack: 0.85 },
  "The Acid Creed": { guardAttack: 1.3, tang: 1.2, growth: 0.8 },
  "The Middle Rise": { jobs: 1.1 },
};

export const GROWTH_RATE = 0.05;
export const BIRTH_SUGAR = 0.2;

export const WORKER_JOBS = ["miller", "ponderer", "enzymer", "fermenter", "sourer"] as const;
export type WorkerJob = typeof WORKER_JOBS[number];
export type Job = WorkerJob | "guard";
export const FRIDGE_RESEARCH = "Acid Wall";
export const JOB_REQUIREMENTS: Partial<Record<Job, string>> = {
  enzymer: "Diastase", fermenter: "Fermentation", sourer: "Symbiosis", guard: FRIDGE_RESEARCH,
};
export const CUT_ORDER = ["ponderer", "sourer", "fermenter", "enzymer", "miller"] as const;
export const MILLER_FLOUR_PER_SECOND = 0.4;
export const PONDERER_MURMURS_PER_SECOND = 0.1;
export const ENZYMER_FLOUR_PER_SECOND = 0.5;
export const FERMENTER_SUGAR_PER_SECOND = 0.3;
export const FERMENTER_RISE_PER_SECOND = 0.3;
export const SOURER_SUGAR_PER_SECOND = 0.3;
export const SOURER_TANG_PER_SECOND = 0.2;
export const MURMURS_PER_THOUGHT = 10;
export const DEFAULT_HYDRATION = 1;
export const MIN_HYDRATION = 0.5;
export const MAX_HYDRATION = 1.5;
export const HYDRATION_SCALE = 10;
export const TANG_HYDRATION_BASE = 2;
export const DISCARD_PERCENTS: readonly number[] = [10, 25, 50];
export const PERCENT_SCALE = 100;

export const MAX_FRIDGE_SHELF = 2_000;
export const JARS_PER_SHELF = 10;
export const MONARCH_SHELF_INTERVAL = 5;
export const MOLD_BASE_HP = 600;
export const MOLD_HP_FACTOR = 1.32;
export const FESTIVAL_MOLD_HP_FACTOR = 1.36;
export const MOLD_JAR_HP_STEP = 0.08;
export const MOLD_BASE_ATTACK = 20;
export const MOLD_ATTACK_FACTOR = 1.27;
export const CROCK_HP_FACTOR = 3;
export const MONARCH_HP_FACTOR = 6;
export const MONARCH_GRUDGE_FACTOR = 1.1;
export const MONARCH_NAMES = [
  "Baron Penicillin the Patient", "the Blue Duchess", "Lord Rhizopus of the Bread Bin", "Old Fuzz",
  "the Pink Pretender", "Countess Aspergilla", "the Grey Abbot", "Sir Botrytis",
] as const;
export const MONARCH_COUNT = MONARCH_NAMES.length;
export const GUARD_BASE_ATTACK = 1;
export const GUARD_BASE_HP = 10;
export const SQUAD_REST_TICKS = 10 / STEP_SECONDS;
export const MORALE_LOSSES = 3;
export const MORALE_STRENGTH_FACTOR = 1.25;
export const MIN_OVERRIDE_GUARDS = 2;
export const JAR_LOOT_BASE = 5;
export const JAR_LOOT_FACTOR = 1.25;
export const MOTHER_FIRST_SHELF = 5;
export const MOTHER_BASE = 4;
export const MOTHER_FACTOR = 1.1;
export const FESTIVAL_MOTHER_FACTOR = 2;
export const BAKE_GOAL_SHELF = 5;
export const BAKE_ELIGIBLE_SHELF = 10;
export const BAKE_FLAVOR_CAP = 1_000;
export const BAKERY_RACK_LIMIT = 300;
export const LOAF_REFUND_FACTOR = 0.1;
export const LOAF_KINDS = ["Boule", "Pumpernickel", "Pretzel", "Focaccia", "Miche", "Hardtack", "Blue Loaf"] as const;
export type LoafKind = typeof LOAF_KINDS[number];
export const BAKERY_SIDE = 6;
export const BAKERY_INITIAL_SLOTS = 6;
export const LOAF_SIZE_PERCENT_DIVISOR = 10;
export const BAKERY_VARIETY_PERCENT = 2;
export const BAKERY_CHESSBOARD_PERCENT = 4;
export const BAKERY_FULL_LINE_FACTOR = 1.25;
export const BAKERY_SHOP_FACTOR = 1.5;
export const BAKERY_TOWER_FACTOR = 1.1;
export const BAKERY_SAMPLER_FACTOR = 1.2;
export const BAKERY_BREAD_LINE_FACTOR = 2;
export const BAKERY_WREATH_FACTOR = 2;
export const BAKERY_CORNER_SHOP_FACTOR = 2;
export const BAKERY_MARKET_KEEPSAKE_SLOTS = 1;
export const BAKERY_MARKET_SHAPES = [[2, 3], [3, 2]] as const;
export const BAKERY_CHESSBOARD_SIDE = 4;
export const BAKERY_ARRANGEMENTS = ["The Market Stall", "The Bread Line", "The Wreath", "The Corner Shop", "The Chessboard", "The Tower", "The Sampler", "The Shop Window"] as const;
export type BakeryArrangement = typeof BAKERY_ARRANGEMENTS[number];
export const LOAF_STATS = { Boule: "growth", Pumpernickel: "flour", Pretzel: "guardHp", Focaccia: "rise", Miche: "sugar", Hardtack: "murmurs", "Blue Loaf": "guardAttack" } as const;
export const TRIAL_LOAVES = { Rye: "Pumpernickel", Salt: "Pretzel", "Hot Kitchen": "Focaccia", "Whole Grain": "Miche", Neglect: "Hardtack", Contamination: "Blue Loaf" } as const;
export const HERITAGE_COST_FACTOR = 1.35;

export const STRAIN_SHELF_LIMIT = 20;
export const STRAIN_BASE_ACTIVE_SLOTS = 2;
export const STRAIN_EXTRA_SLOT_BAKES = 10;
export const STRAIN_REROLL_BASE_COST = 10;
export const STRAIN_REROLL_FACTOR = 2;
export const STRAIN_COMMON_MIN_ODDS = 20;
export const STRAIN_TIER_NAMES = ["Common", "Hearty", "Robust", "Ancient", "Legendary"] as const;
export type StrainTier = typeof STRAIN_TIER_NAMES[number];
export const STRAIN_TIERS = {
  Common: { odds: 60, rank: 1, min: 2, max: 5 },
  Hearty: { odds: 25, rank: 2, min: 4, max: 8 },
  Robust: { odds: 10, rank: 3, min: 7, max: 12 },
  Ancient: { odds: 4, rank: 4, min: 10, max: 18 },
  Legendary: { odds: 1, rank: 5, min: 15, max: 25 },
} as const;
export const STRAIN_BONUS_KINDS = ["growth", "flour", "sugar", "rise", "tang", "guardAttack", "guardHp", "mother"] as const;
export type StrainBonusKind = typeof STRAIN_BONUS_KINDS[number];
export const STRAIN_GRAINS = ["Rye", "Emmer", "Spelt", "Barley", "Einkorn", "Oats"] as const;
export const STRAIN_KEEPERS = ["Grandmother Ilse", "Baker Ada", "Aunt Tove", "Master Lin", "Uncle Soren", "Miller Bea"] as const;
export const WALL_LIMIT = 100;
export const CAPTAIN_NAME_LIMIT = 100;
export const CAPTAIN_EPITHETS = ["the Sour", "the Steady", "the Jarwise", "the Brined", "the Bold", "of the Last Crumb"] as const;
export const STRAIN_NAME_LIMIT = 96;

interface HeritageDefinition {
  base: number;
  effect: number;
  max?: number;
  requires?: { bakes?: number; shelf?: number; away?: true; strain?: true };
}

const heritage = {
  Vigor: { base: 5, effect: 0.1 },
  Appetite: { base: 5, effect: 0.1 },
  Insight: { base: 5, effect: 0.5 },
  Acidity: { base: 8, effect: 0.5 },
  Crust: { base: 8, effect: 0.1 },
  Memory: { base: 15, effect: 1, max: 10, requires: { bakes: 1 } },
  Thrift: { base: 20, effect: 0.97, max: 20, requires: { bakes: 2 } },
  "Cold Patience": { base: 30, effect: COLD_PATIENCE_AWAY_SECONDS,
    max: (MAX_AWAY_SECONDS - BASE_AWAY_SECONDS) / COLD_PATIENCE_AWAY_SECONDS, requires: { away: true } },
  Sharing: { base: 40, effect: 0.05, requires: { shelf: 20 } },
  "Head Start": { base: 25, effect: 10, max: 10, requires: { bakes: 5 } },
  Lineage: { base: 200, effect: 1, max: 3, requires: { strain: true } },
} satisfies Record<string, HeritageDefinition>;
export type HeritageName = keyof typeof heritage;
export const HERITAGE: Record<HeritageName, HeritageDefinition> = heritage;
export const HERITAGE_NAMES = Object.keys(HERITAGE) as HeritageName[];
export const TRIAL_OPEN_SHELF = {
  Rye: 15, Salt: 20, "Hot Kitchen": 25, "Whole Grain": 25, Neglect: 30, Contamination: 40,
} as const;
export type Trial = keyof typeof TRIAL_OPEN_SHELF;
export const TRIAL_TARGET_SHELF = { ...TRIAL_OPEN_SHELF, Neglect: 25 } as const;
export const TRIAL_NAMES = Object.keys(TRIAL_OPEN_SHELF) as Trial[];
export const TRIAL_RULES = { saltGrowth: 0.4, hotSpeed: 2, tangLoss: 0.02, wholeFlour: 3, wholeEnzymer: 0.33,
  contaminationPerMinute: 0.01, protectedGuardShare: 0.1 } as const;
export const TRIAL_REWARDS = { bubbleHousing: 0.4, guardHp: 1.5, sourer: 2, enzymer: 1.5 } as const;
export const NEGLECT_MEMORY = ["Diastase", "Fermentation", "Symbiosis", "Acid Wall"] as const;
export const VALOUR_PER_JAR = 5;
export const GEAR_NAMES = ["Acid Spears", "Crust Shields"] as const;
export type Gear = typeof GEAR_NAMES[number];
export const GEAR_MULTIPLIER = 1.1;
export const GEAR_BASE_COST = 20;
export const GEAR_COST_FACTOR = 1.25;

type BuildingEffect = "housing" | "flourCap" | "miller" | "ponderer" | "jobs" | "guardHP";
export interface BuildingDefinition {
  research: string;
  costs: readonly { resource: typeof RESOURCE_NAMES[number]; base: number }[];
  factor: number;
  effect: { kind: BuildingEffect; value: number };
}

export const BUILDINGS = {
  Bubble: { research: "Fermentation", costs: [{ resource: "rise", base: 10 }], factor: 1.15, effect: { kind: "housing", value: 5 } },
  Pantry: { research: "Fermentation", costs: [{ resource: "rise", base: 30 }], factor: 1.15, effect: { kind: "flourCap", value: 500 } },
  "Bran Mill": { research: "Grinding Stones", costs: [{ resource: "rise", base: 60 }], factor: 1.15, effect: { kind: "miller", value: 0.25 } },
  Archive: { research: "Writing in Foam", costs: [{ resource: "rise", base: 200 }], factor: 1.15, effect: { kind: "ponderer", value: 0.20 } },
  "Warm Spot": { research: "Levain Build", costs: [{ resource: "rise", base: 100 }], factor: 1.4, effect: { kind: "jobs", value: 1.1 } },
  "Gluten Hall": { research: "Gluten Weaving", costs: [{ resource: "rise", base: 150 }], factor: 1.15, effect: { kind: "housing", value: 25 } },
  "Acid Bastion": { research: "Acid Wall", costs: [{ resource: "tang", base: 400 }], factor: 1.15, effect: { kind: "guardHP", value: 0.10 } },
  "Crumb Cathedral": {
    research: "Open Crumb", costs: [{ resource: "rise", base: 3000 }, { resource: "tang", base: 500 }],
    factor: 1.15, effect: { kind: "housing", value: 120 },
  },
} satisfies Record<string, BuildingDefinition>;

export type BuildingName = keyof typeof BUILDINGS;
export const BUILDING_NAMES = Object.keys(BUILDINGS) as BuildingName[];

interface ResearchDefinition {
  requires: string | null;
  cost: { resource: typeof RESOURCE_NAMES[number]; amount: number };
}

export const RESEARCH = {
  Diastase: { requires: null, cost: { resource: "murmurs", amount: 10 } },
  Fermentation: { requires: "Diastase", cost: { resource: "murmurs", amount: 25 } },
  Hydration: { requires: "Fermentation", cost: { resource: "murmurs", amount: 40 } },
  "Grinding Stones": { requires: "Fermentation", cost: { resource: "murmurs", amount: 40 } },
  [AUTOLYSE_RESEARCH]: { requires: "Fermentation", cost: { resource: "murmurs", amount: 60 } },
  "Writing in Foam": { requires: "Fermentation", cost: { resource: "murmurs", amount: 80 } },
  Symbiosis: { requires: "Fermentation", cost: { resource: "murmurs", amount: 120 } },
  "Stretch and Fold": { requires: "Symbiosis", cost: { resource: "murmurs", amount: 200 } },
  "Acid Wall": { requires: "Symbiosis", cost: { resource: "murmurs", amount: 400 } },
  "Levain Build": { requires: "Acid Wall", cost: { resource: "murmurs", amount: 1500 } },
  "Gluten Weaving": { requires: "Levain Build", cost: { resource: "murmurs", amount: 1100 } },
  Scoring: { requires: "Acid Wall", cost: { resource: "murmurs", amount: 900 } },
  Cartography: { requires: "Scoring", cost: { resource: "murmurs", amount: 1200 } },
  Banneton: { requires: "Gluten Weaving", cost: { resource: "murmurs", amount: 1500 } },
  Lamination: { requires: "Scoring", cost: { resource: "murmurs", amount: 2500 } },
  "Open Crumb": { requires: "Gluten Weaving", cost: { resource: "murmurs", amount: 5000 } },
  "Cold Proof": { requires: "Open Crumb", cost: { resource: "murmurs", amount: 8000 } },
  "Oven Spring": { requires: "Open Crumb", cost: { resource: "murmurs", amount: 12000 } },
} satisfies Record<string, ResearchDefinition>;

export type ResearchName = keyof typeof RESEARCH;
export const RESEARCH_NAMES = Object.keys(RESEARCH) as ResearchName[];
export const RESEARCH_MULTIPLIERS = {
  "Stretch and Fold": 1.5, Banneton: 2, Scoring: 1.5, Lamination: 1.5,
  "Cold Proof": 1.5, "Oven Spring": 1.25,
} as const;
export const TREATISE_BASE = 20_000;
export const TREATISE_FACTOR = 1.5;
export const TREATISE_OUTPUT = 1.05;

export const TABS = ["Jar", "Work", "Build", "Murmurs", "Fridge", "Bake", "Heritage", "Trials",
  "Strains", "Bakery", "Chronicle", "Crumb Shots", "Settings"] as const;
export type Tab = typeof TABS[number];
export const STARTING_TABS: readonly Tab[] = ["Jar", "Settings"];
export const WORK_REVEAL_FLOUR = 25;
export const MURMURS_REVEAL_TOTAL = 1;
export const RESEARCH_TABS: Partial<Record<string, Tab>> = {
  Fermentation: "Build", "Acid Wall": "Fridge", "Writing in Foam": "Chronicle",
};
