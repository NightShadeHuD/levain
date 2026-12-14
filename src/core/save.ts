import { BAKE_ELIGIBLE_SHELF, BAKERY_RACK_LIMIT, BUILDING_NAMES, DEFAULT_HYDRATION, DOCTRINE_FINISH_TICK, DOCTRINE_NAMES, FEED_MAX_PER_SECOND, FEED_WINDOW_MS, FORAY_JARS, FORAY_RESEARCH, FRIDGE_RESEARCH, GEAR_NAMES, HERITAGE, HERITAGE_NAMES, JOB_REQUIREMENTS, LOAF_KINDS, MAX_FRIDGE_SHELF, MAX_RNG_STATE, MOLD_BASE_HP, MOTHER_FIRST_SHELF, RESEARCH, RESOURCE_NAMES, SAVE_MAX_BYTES, SAVE_VERSION, STARTING_TABS, TABS, VALUE_CAP, WORKER_JOBS, MONARCH_COUNT, type Doctrine, type ResearchName, type Tab } from "./data";
import { STRAIN_BONUS_KINDS, STRAIN_NAME_LIMIT, STRAIN_SHELF_LIMIT, STRAIN_TIER_NAMES, STRAIN_TIERS } from "./data";
import { RAISIN_BOOST_TICKS, RAISIN_MAX_TICKS, SPLIT_SHELF_INTERVAL, STEP_MICROS } from "./data";
import { CAPTAIN_NAME_LIMIT, FEAST_FIRST_SHELF, FEAST_TICKS, JARS_PER_SHELF, WALL_LIMIT } from "./data";
import { settleDoctrine } from "./doctrine";
import { clearedShelf, crockMother, encounterStats, moldStats, monarchIndex } from "./fridge";
import { hasResearch, treatisesUnlocked } from "./research";
import { recordShelfMilestone, updateReveal } from "./reveal";
import { assertPlayableState, emptyBuildings, emptyHeritage, emptyJobs, newFridge, newMinuteProgress, newPermanentProgress, workerCount, type FridgeState, type GameState, type GuardStats, type MinuteProgress, type PermanentProgress, type Strain } from "./state";
import { activeStrainLimit } from "./strains";
import { BAKERY_ARRANGEMENTS, TRIAL_OPEN_SHELF, type BakeryArrangement } from "./data";
import { bakeryKeepsakeSlots, bakerySlotLimit } from "./bakery";
import { newAutomation } from "./state";
import { AUTOMATION_RATIO_MAX } from "./data";
import { assertMilestones, newMilestones, type Milestones } from "./milestones";
import { assertDailyFlour, newDailyFlour, type DailyFlour } from "./daily";

type Fields = Record<string, unknown>;
type LoadResult = { ok: true; state: GameState } | { ok: false; problem: string };
type Migration = (old: Fields) => Fields;

const V1_SAVE_FIELDS = ["version", "saveCounter", "lastSeenMs", "rng", "ticks", "carryMicros", "resources",
  "cells", "housing", "flourCap", "research", "feedTimes", "tallies"];
const V2_SAVE_FIELDS = [...V1_SAVE_FIELDS, "jobs", "guardTarget"];
const V3_SAVE_FIELDS = [...V2_SAVE_FIELDS, "buildings"];
const V4_SAVE_FIELDS = [...V3_SAVE_FIELDS, "hydration"];
const V5_SAVE_FIELDS = [...V4_SAVE_FIELDS, "treatises"];
const V6_SAVE_FIELDS = [...V5_SAVE_FIELDS, "peakFlour", "murmursEver", "revealed"];
const V7_SAVE_FIELDS = [...V6_SAVE_FIELDS, "fridge"];
const V8_SAVE_FIELDS = [...V7_SAVE_FIELDS, "bestShelf"];
const V9_SAVE_FIELDS = [...V8_SAVE_FIELDS, "doctrine", "devotionBursts"];
const V10_SAVE_FIELDS = [...V9_SAVE_FIELDS, "flavor"];
const V14_SAVE_FIELDS = [...V10_SAVE_FIELDS, "permanent"];
const V15_SAVE_FIELDS = [...V14_SAVE_FIELDS, "minute"];
const V16_SAVE_FIELDS = [...V15_SAVE_FIELDS, "feast"];
const V17_SAVE_FIELDS = [...V16_SAVE_FIELDS, "activeTrial"];
const V18_SAVE_FIELDS = [...V17_SAVE_FIELDS, "trialClass", "trialRecords"];
const V19_SAVE_FIELDS = [...V18_SAVE_FIELDS, "automation"];
const V20_SAVE_FIELDS = [...V19_SAVE_FIELDS, "milestones"];
const SAVE_FIELDS = [...V20_SAVE_FIELDS, "daily"];
const V11_PERMANENT_FIELDS = ["mother", "bakes", "loaves", "bakedDoctrines"];
const V12_PERMANENT_FIELDS = [...V11_PERMANENT_FIELDS, "heritage", "hasReturnedFromAway", "discoveredStrain"];
const V15_PERMANENT_FIELDS = [...V12_PERMANENT_FIELDS, "nextStrainId", "spores", "strainShelf", "activeStrains",
  "keepsakeStrains", "monarchGrudges", "lastStrainDrop"];
const V16_PERMANENT_FIELDS = [...V15_PERMANENT_FIELDS, "wall"];
const V17_PERMANENT_FIELDS = [...V16_PERMANENT_FIELDS, "bakeryWindow", "arrangements", "breadLineKind"];
const V18_PERMANENT_FIELDS = [...V17_PERMANENT_FIELDS, "trialsWon"];
const PERMANENT_FIELDS = [...V18_PERMANENT_FIELDS, "festivalStarted", "festivalMode"];
const V7_FRIDGE_FIELDS = ["shelf", "jar", "moldHp", "squad", "restTicks", "losses", "lastLoss", "overrideUsed", "gear"];
const V13_FRIDGE_FIELDS = [...V7_FRIDGE_FIELDS, "bankedMother"];
const MIGRATIONS = new Map<number, Migration>([
  [21, old => {
    checkFields(old, "", SAVE_FIELDS);
    const permanent = object(old.permanent, "permanent");
    checkFields(permanent, "permanent.", V18_PERMANENT_FIELDS);
    const festivalStarted = Array.isArray(permanent.arrangements) && permanent.arrangements.length === BAKERY_ARRANGEMENTS.length;
    return { ...old, version: 22, permanent: { ...permanent, festivalStarted, festivalMode: festivalStarted } };
  }],
  [20, old => {
    checkFields(old, "", V20_SAVE_FIELDS);
    return { ...old, version: 21, daily: newDailyFlour() };
  }],
  [19, old => {
    checkFields(old, "", V19_SAVE_FIELDS);
    const milestones = newMilestones();
    milestones.counts.feeds = Math.min(Number.MAX_SAFE_INTEGER, Math.floor(amount(object(old.tallies, "tallies").devotion, "tallies.devotion")));
    return { ...old, version: 20, milestones };
  }],
  [18, old => {
    checkFields(old, "", V18_SAVE_FIELDS);
    return { ...old, version: 19, automation: newAutomation() };
  }],
  [1, old => {
    checkFields(old, "", V1_SAVE_FIELDS);
    return { ...old, version: 2, jobs: emptyJobs(), guardTarget: 0 };
  }],
  [2, old => {
    checkFields(old, "", V2_SAVE_FIELDS);
    return { ...old, version: 3, buildings: emptyBuildings() };
  }],
  [3, old => {
    checkFields(old, "", V3_SAVE_FIELDS);
    return { ...old, version: 4, hydration: DEFAULT_HYDRATION };
  }],
  [4, old => {
    checkFields(old, "", V4_SAVE_FIELDS);
    return { ...old, version: 5, treatises: 0 };
  }],
  [5, old => {
    checkFields(old, "", V5_SAVE_FIELDS);
    const resources = object(old.resources, "resources");
    return { ...old, version: 6, peakFlour: resources.flour,
      murmursEver: resources.murmurs, revealed: [...STARTING_TABS] };
  }],
  [6, old => {
    checkFields(old, "", V6_SAVE_FIELDS);
    const { bankedMother, foray, monarchResult, ...fridge } = newFridge();
    return { ...old, version: 7, fridge };
  }],
  [7, old => {
    checkFields(old, "", V7_SAVE_FIELDS);
    const fields = object(old.fridge, "fridge");
    checkFields(fields, "fridge.", V7_FRIDGE_FIELDS);
    const { foray: _foray, monarchResult: _monarchResult, ...fridge } = readFridge({ ...fields, bankedMother: 0, foray: null, monarchResult: null });
    if (fridge.shelf < 1 || fridge.shelf > MAX_FRIDGE_SHELF) throw new RangeError("Invalid fridge shelf");
    const bestShelf = clearedShelf(fridge);
    for (let shelf = MOTHER_FIRST_SHELF; shelf <= bestShelf; shelf += 1) fridge.bankedMother += crockMother(shelf);
    return { ...old, version: 8, fridge, bestShelf };
  }],
  [8, old => {
    checkFields(old, "", V8_SAVE_FIELDS);
    return { ...old, version: 9, doctrine: null, devotionBursts: 0 };
  }],
  [9, old => {
    checkFields(old, "", V9_SAVE_FIELDS);
    return { ...old, version: 10, flavor: 0 };
  }],
  [10, old => {
    checkFields(old, "", V10_SAVE_FIELDS);
    return { ...old, version: 11, permanent: { mother: 0, bakes: 0, loaves: [], bakedDoctrines: [] } };
  }],
  [11, old => {
    checkFields(old, "", V14_SAVE_FIELDS);
    const permanent = object(old.permanent, "permanent");
    checkFields(permanent, "permanent.", V11_PERMANENT_FIELDS);
    const hasReturnedFromAway = amount(old.flavor, "flavor") > 0;
    return { ...old, version: 12, permanent: { ...permanent, heritage: emptyHeritage(), hasReturnedFromAway, discoveredStrain: false } };
  }],
  [12, old => {
    checkFields(old, "", V14_SAVE_FIELDS);
    const permanent = object(old.permanent, "permanent");
    checkFields(permanent, "permanent.", V12_PERMANENT_FIELDS);
    const { wall, bakeryWindow, arrangements, breadLineKind, trialsWon, festivalStarted: _fs, festivalMode: _fm, ...defaults } = newPermanentProgress();
    return { ...old, version: 13, permanent: { ...defaults, ...permanent } };
  }],
  [13, old => {
    checkFields(old, "", V14_SAVE_FIELDS);
    const fridge = object(old.fridge, "fridge");
    checkFields(fridge, "fridge.", V13_FRIDGE_FIELDS);
    return { ...old, version: 14, fridge: { ...fridge, foray: null, monarchResult: null } };
  }],
  [14, old => {
    checkFields(old, "", V14_SAVE_FIELDS);
    const seed = counter(object(old.rng, "rng").state, "rng.state");
    return { ...old, version: 15, minute: newMinuteProgress(seed) };
  }],
  [15, old => {
    checkFields(old, "", V15_SAVE_FIELDS);
    const permanent = object(old.permanent, "permanent");
    checkFields(permanent, "permanent.", V15_PERMANENT_FIELDS);
    return { ...old, version: 16, permanent: { ...permanent, wall: [] }, feast: { used: false, remainingTicks: 0 } };
  }],
  [16, old => {
    checkFields(old, "", V16_SAVE_FIELDS);
    const permanent = object(old.permanent, "permanent");
    checkFields(permanent, "permanent.", V16_PERMANENT_FIELDS);
    return { ...old, version: 17, activeTrial: null, permanent: { ...permanent, bakeryWindow: [], arrangements: [], breadLineKind: null } };
  }],
  [17, old => {
    checkFields(old, "", V17_SAVE_FIELDS);
    const permanent = object(old.permanent, "permanent");
    checkFields(permanent, "permanent.", V17_PERMANENT_FIELDS);
    return { ...old, version: 18, trialClass: old.activeTrial, trialRecords: {}, permanent: { ...permanent, trialsWon: [] } };
  }],
]);
const TALLY_FIELDS = ["devotion", "thought", "valour"];
const MAX_BASE64_LENGTH = 4 * Math.ceil(SAVE_MAX_BYTES / 3);

function object(value: unknown, name: string): Fields {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${name} must be an object`);
  }
  return value as Fields;
}

function checkFields(value: Fields, name: string, keys: readonly string[]): void {
  for (const key of keys) {
    if (!Object.hasOwn(value, key)) throw new TypeError(`Missing field ${name}${key}`);
  }
  for (const key of Object.keys(value)) {
    if (!keys.includes(key)) throw new TypeError(`Unknown field ${name}${key}`);
  }
}

function amount(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > VALUE_CAP || Object.is(value, -0)) {
    throw new RangeError(`${field} must be a finite amount between 0 and ${VALUE_CAP}`);
  }
  return value;
}

function counter(value: unknown, field: string): number {
  const result = amount(value, field);
  if (!Number.isSafeInteger(result)) throw new RangeError(`${field} must be a safe integer`);
  return result;
}

function counterList(value: unknown, field: string): number[] {
  if (!Array.isArray(value) || value.length > FEED_MAX_PER_SECOND) {
    throw new RangeError(`${field} must contain at most ${FEED_MAX_PER_SECOND} timestamps`);
  }
  const times = value.map((entry: unknown, index) => counter(entry, `${field}[${index}]`));
  const first = times[0];
  const last = times.at(-1);
  if (first !== undefined && last !== undefined && last - first >= FEED_WINDOW_MS) {
    throw new RangeError(`${field} must span less than one second`);
  }
  return times;
}

function readResearch(value: unknown): string[] {
  if (!Array.isArray(value)) throw new TypeError("research must be a list");
  const seen = new Set<ResearchName>();
  for (const entry of value) {
    if (typeof entry !== "string" || !Object.hasOwn(RESEARCH, entry)) {
      throw new TypeError(`Unknown research name: ${JSON.stringify(entry)}`);
    }
    const name = entry as ResearchName;
    if (seen.has(name)) throw new TypeError(`Duplicate research name: ${name}`);
    seen.add(name);
  }
  for (const name of seen) {
    const { requires } = RESEARCH[name];
    if (requires && !seen.has(requires as ResearchName)) throw new TypeError(`${name} requires ${requires}`);
  }
  return [...seen];
}

function readRevealed(value: unknown): Tab[] {
  if (!Array.isArray(value) || value.length > TABS.length) throw new TypeError("revealed must be a list of tabs");
  const revealed = new Set<Tab>();
  for (const tab of value) {
    if (!TABS.includes(tab)) throw new TypeError("revealed contains an unknown tab");
    if (revealed.has(tab)) throw new TypeError("revealed contains a duplicate tab");
    revealed.add(tab);
  }
  if (!STARTING_TABS.every(tab => revealed.has(tab))) throw new TypeError("revealed is missing a starting tab");
  return [...revealed];
}

function readVersion(root: Fields): number {
  if (!Object.hasOwn(root, "version")) throw new TypeError("Missing version field");
  const version = counter(root.version, "version");
  if (version < 1) throw new RangeError("version must be positive");
  if (version > SAVE_VERSION) throw new RangeError(`Made by a newer version of Levain (${version}); this is version ${SAVE_VERSION}`);
  return version;
}

const GUARD_STAT_FIELDS = ["attack", "maxHp"];
const FRIDGE_FIELDS = [...V13_FRIDGE_FIELDS, "foray", "monarchResult"];

function readGuardStats(fields: Fields, path: string): GuardStats {
  return { attack: amount(fields.attack, `${path}.attack`), maxHp: amount(fields.maxHp, `${path}.maxHp`) };
}

function readFridge(value: unknown): FridgeState {
  const fields = object(value, "fridge");
  checkFields(fields, "fridge.", FRIDGE_FIELDS);
  const fridge = newFridge();
  fridge.shelf = counter(fields.shelf, "fridge.shelf");
  fridge.jar = counter(fields.jar, "fridge.jar");
  fridge.moldHp = amount(fields.moldHp, "fridge.moldHp");
  fridge.bankedMother = amount(fields.bankedMother, "fridge.bankedMother");
  fridge.restTicks = counter(fields.restTicks, "fridge.restTicks");
  fridge.losses = counter(fields.losses, "fridge.losses");
  if (typeof fields.overrideUsed !== "boolean") throw new TypeError("fridge.overrideUsed must be a boolean");
  fridge.overrideUsed = fields.overrideUsed;
  if (fields.squad !== null) {
    const squad = object(fields.squad, "fridge.squad");
    checkFields(squad, "fridge.squad.", [...GUARD_STAT_FIELDS, "hp", "guards"]);
    fridge.squad = { ...readGuardStats(squad, "fridge.squad"), hp: amount(squad.hp, "fridge.squad.hp"),
      guards: counter(squad.guards, "fridge.squad.guards") };
  }
  if (fields.lastLoss !== null) {
    const loss = object(fields.lastLoss, "fridge.lastLoss");
    checkFields(loss, "fridge.lastLoss.", GUARD_STAT_FIELDS);
    fridge.lastLoss = readGuardStats(loss, "fridge.lastLoss");
  }
  const gear = object(fields.gear, "fridge.gear");
  checkFields(gear, "fridge.gear.", GEAR_NAMES);
  for (const name of GEAR_NAMES) fridge.gear[name] = counter(gear[name], `fridge.gear.${name}`);
  if (fields.foray !== null) {
    const foray = object(fields.foray, "fridge.foray");
    checkFields(foray, "fridge.foray.", ["shelf", "jar", "moldHp"]);
    fridge.foray = { shelf: counter(foray.shelf, "fridge.foray.shelf"), jar: counter(foray.jar, "fridge.foray.jar"), moldHp: amount(foray.moldHp, "fridge.foray.moldHp") };
  }
  if (fields.monarchResult !== null) {
    const result = object(fields.monarchResult, "fridge.monarchResult");
    checkFields(result, "fridge.monarchResult.", ["index", "outcome"]);
    const outcome = result.outcome;
    if (outcome !== "won" && outcome !== "fell") throw new TypeError("Invalid Monarch result outcome");
    fridge.monarchResult = { index: counter(result.index, "fridge.monarchResult.index"), outcome };
  }
  return fridge;
}

function readDoctrine(raw: unknown): Doctrine | null {
  if (raw === null) return null;
  const doctrine = DOCTRINE_NAMES.find(name => name === raw);
  if (!doctrine) throw new TypeError("Unknown doctrine");
  return doctrine;
}

function readStrainName(raw: unknown): string {
  if (typeof raw !== "string" || !raw.trim() || raw.length > STRAIN_NAME_LIMIT) throw new TypeError("Invalid strain name");
  return raw;
}

function readStrains(raw: unknown, limit: number, nextStrainId: number, ids: Set<number>): Strain[] {
  if (!Array.isArray(raw) || raw.length > limit) throw new RangeError("Invalid strain slot count");
  return raw.map((entry: unknown) => {
    const strain = object(entry, "strain");
    checkFields(strain, "strain.", ["id", "name", "tier", "bonuses", "rerolls"]);
    const id = counter(strain.id, "strain.id");
    if (id < 1 || id >= nextStrainId || ids.has(id)) throw new RangeError("Invalid or duplicate strain ID");
    ids.add(id);
    const tier = STRAIN_TIER_NAMES.find(name => name === strain.tier);
    if (!tier) throw new RangeError("Unknown strain tier");
    const { rank, min, max } = STRAIN_TIERS[tier];
    if (!Array.isArray(strain.bonuses) || strain.bonuses.length !== rank) throw new RangeError("Invalid strain bonus count");
    const kinds = new Set<string>();
    const bonuses = strain.bonuses.map((entry: unknown) => {
      const bonus = object(entry, "bonus");
      checkFields(bonus, "bonus.", ["kind", "percent"]);
      const kind = STRAIN_BONUS_KINDS.find(name => name === bonus.kind);
      if (!kind || kinds.has(kind)) throw new RangeError("Invalid or duplicate strain bonus kind");
      kinds.add(kind);
      const percent = counter(bonus.percent, "bonus.percent");
      if (percent < min || percent > max) throw new RangeError("Strain bonus exceeds its tier range");
      return { kind, percent };
    });
    return { id, name: readStrainName(strain.name), tier, bonuses, rerolls: counter(strain.rerolls, "strain.rerolls") };
  });
}

function readLastStrainDrop(raw: unknown): PermanentProgress["lastStrainDrop"] {
  if (raw === null) return null;
  const drop = object(raw, "lastStrainDrop");
  checkFields(drop, "lastStrainDrop.", ["name", "spores"]);
  const spores = counter(drop.spores, "lastStrainDrop.spores");
  if (spores > STRAIN_TIERS.Legendary.rank) throw new RangeError("Invalid strain drop spores");
  return { name: readStrainName(drop.name), spores };
}

function readWall(value: unknown, bakes: number, currentShelf: number, bestShelf: number, loaves: PermanentProgress["loaves"]): PermanentProgress["wall"] {
  if (!Array.isArray(value) || value.length > WALL_LIMIT) throw new RangeError("Invalid Wall slot count");
  let previousBatch = -1;
  let previousShelf = 0;
  return value.map((entry: unknown, index) => {
    const path = `permanent.wall[${index}]`;
    const record = object(entry, path);
    checkFields(record, `${path}.`, ["name", "shelf", "batch", "monarchIndex"]);
    const { name } = record;
    if (typeof name !== "string" || !name.trim() || name !== name.trim() || name.length > CAPTAIN_NAME_LIMIT || /\p{Cc}/u.test(name)) {
      throw new TypeError(`Invalid captain name at ${path}`);
    }
    const batch = counter(record.batch, `${path}.batch`);
    const shelf = counter(record.shelf, `${path}.shelf`);
    const monarch = counter(record.monarchIndex, `${path}.monarchIndex`);
    if (batch > bakes || batch < previousBatch || (batch === previousBatch && shelf <= previousShelf)) {
      throw new RangeError(`Invalid captain batch or shelf order at ${path}`);
    }
    const batchShelf = batch === bakes ? currentShelf : loaves.find(loaf => loaf.id === batch + 1)?.size ?? bestShelf;
    if (shelf < 1 || shelf > MAX_FRIDGE_SHELF || shelf > bestShelf || shelf > batchShelf
        || monarch !== monarchIndex({ shelf, jar: JARS_PER_SHELF })) {
      throw new RangeError(`Invalid captain shelf or Monarch at ${path}`);
    }
    previousBatch = batch;
    previousShelf = shelf;
    return { name, shelf, batch, monarchIndex: monarch };
  });
}

function readFeast(value: unknown, currentShelf: number, ticks: number): GameState["feast"] {
  const feast = object(value, "feast");
  checkFields(feast, "feast.", ["used", "remainingTicks"]);
  const { used } = feast;
  const remainingTicks = counter(feast.remainingTicks, "feast.remainingTicks");
  if (typeof used !== "boolean" || remainingTicks > FEAST_TICKS || (!used && remainingTicks !== 0)
      || (used && (currentShelf < FEAST_FIRST_SHELF || ticks < FEAST_TICKS - remainingTicks))) {
    throw new RangeError("Invalid Feast state");
  }
  return { used, remainingTicks };
}

function readTrial(value: unknown): GameState["activeTrial"] {
  if (value === null) return null;
  if (typeof value === "string" && Object.hasOwn(TRIAL_OPEN_SHELF, value)) return value as GameState["activeTrial"];
  throw new TypeError("Unknown active Trial");
}

function readBakery(fields: Fields, bakes: number, rack: PermanentProgress["loaves"]): Pick<PermanentProgress, "bakeryWindow" | "arrangements" | "breadLineKind"> {
  if (!Array.isArray(fields.arrangements) || fields.arrangements.some(name => !BAKERY_ARRANGEMENTS.includes(name as BakeryArrangement))
      || new Set(fields.arrangements).size !== fields.arrangements.length) throw new RangeError("Invalid Bakery arrangements");
  const arrangements = fields.arrangements as BakeryArrangement[];
  const breadLineKind = fields.breadLineKind === null ? null : LOAF_KINDS.find(kind => kind === fields.breadLineKind);
  if (breadLineKind === undefined || arrangements.includes("The Bread Line") !== (breadLineKind !== null)) throw new RangeError("Invalid Bread Line kind");
  const limit = bakerySlotLimit({ permanent: { bakes } });
  if (!Array.isArray(fields.bakeryWindow) || fields.bakeryWindow.length > limit) throw new RangeError("Invalid bakeryWindow size");
  const ids = new Set(rack.map(loaf => loaf.id));
  const slots = new Set<number>();
  const bakeryWindow = fields.bakeryWindow.map(entry => {
    const placement = object(entry, "bakeryWindow");
    checkFields(placement, "bakeryWindow.", ["slot", "loaf"]);
    const slot = counter(placement.slot, "bakeryWindow.slot");
    if (slot >= limit || slots.has(slot)) throw new RangeError("Invalid or duplicate bakeryWindow slot");
    slots.add(slot);
    const loaf = object(placement.loaf, "bakeryWindow.loaf");
    checkFields(loaf, "loaf.", ["id", "kind", "size", "motherClaimed"]);
    const id = counter(loaf.id, "loaf.id");
    const size = counter(loaf.size, "loaf.size");
    const kind = LOAF_KINDS.find(kind => kind === loaf.kind);
    if (id < 1 || id > bakes || ids.has(id)) throw new RangeError("Invalid or duplicate loaf ID");
    ids.add(id);
    if (!kind) throw new TypeError("Unknown loaf kind");
    if (size < BAKE_ELIGIBLE_SHELF || size > MAX_FRIDGE_SHELF) throw new RangeError("Invalid loaf size");
    return { slot, loaf: { id, kind, size, motherClaimed: amount(loaf.motherClaimed, "loaf.motherClaimed") } };
  });
  return { bakeryWindow, arrangements: [...arrangements], breadLineKind };
}

function readPermanent(value: unknown, currentShelf: number, bestShelf: number): PermanentProgress {
  const fields = object(value, "permanent");
  checkFields(fields, "permanent.", PERMANENT_FIELDS);
  const mother = amount(fields.mother, "permanent.mother");
  const bakes = counter(fields.bakes, "permanent.bakes");
  if (!Array.isArray(fields.loaves) || fields.loaves.length > Math.min(BAKERY_RACK_LIMIT, bakes)) {
    throw new RangeError("Invalid rack size");
  }
  let previousId = 0;
  const loaves = fields.loaves.map((entry: unknown) => {
    const loaf = object(entry, "loaf");
    checkFields(loaf, "loaf.", ["id", "kind", "size", "motherClaimed"]);
    const id = counter(loaf.id, "loaf.id");
    if (id <= previousId || id > bakes) throw new RangeError("Invalid loaf ID order for this bake count");
    previousId = id;
    const kind = LOAF_KINDS.find(name => name === loaf.kind);
    if (!kind) throw new TypeError("Unknown loaf kind");
    const size = counter(loaf.size, "loaf.size");
    if (size < BAKE_ELIGIBLE_SHELF || size > MAX_FRIDGE_SHELF) throw new RangeError("Invalid loaf size");
    return { id, kind, size, motherClaimed: amount(loaf.motherClaimed, "loaf.motherClaimed") };
  });
  if (!Array.isArray(fields.bakedDoctrines) || fields.bakedDoctrines.length > Math.min(DOCTRINE_NAMES.length, bakes)) {
    throw new RangeError("Invalid baked doctrines");
  }
  const doctrines = new Set<Doctrine>();
  for (const entry of fields.bakedDoctrines) {
    const doctrine = readDoctrine(entry);
    if (!doctrine || doctrines.has(doctrine)) throw new RangeError("Invalid baked doctrines");
    doctrines.add(doctrine);
  }
  const heritage = emptyHeritage();
  const levels = object(fields.heritage, "heritage");
  checkFields(levels, "heritage.", HERITAGE_NAMES);
  for (const name of HERITAGE_NAMES) {
    const level = counter(levels[name], `heritage.${name}`);
    if (level > (HERITAGE[name].max ?? Number.MAX_SAFE_INTEGER)) throw new RangeError(`${name} exceeds its level limit`);
    heritage[name] = level;
  }
  const { hasReturnedFromAway, discoveredStrain } = fields;
  if (typeof hasReturnedFromAway !== "boolean" || typeof discoveredStrain !== "boolean") {
    throw new TypeError("Invalid Heritage milestone flags");
  }
  const nextStrainId = counter(fields.nextStrainId, "permanent.nextStrainId");
  if (nextStrainId < 1) throw new RangeError("Invalid next strain ID");
  const ids = new Set<number>();
  if (!Array.isArray(fields.trialsWon) || fields.trialsWon.some(trial => readTrial(trial) === null)
      || new Set(fields.trialsWon).size !== fields.trialsWon.length) throw new RangeError("Invalid Trials won");
  const trialsWon = fields.trialsWon as NonNullable<GameState["activeTrial"]>[];
  const strainShelf = readStrains(fields.strainShelf, STRAIN_SHELF_LIMIT, nextStrainId, ids);
  const activeStrains = readStrains(fields.activeStrains, activeStrainLimit(bakes, trialsWon.includes("Contamination")), nextStrainId, ids);
  const bakery = readBakery(fields, bakes, loaves);
  const keepsakeStrains = readStrains(fields.keepsakeStrains, heritage.Lineage + bakeryKeepsakeSlots({ permanent: bakery }), nextStrainId, ids);
  const { monarchGrudges } = fields;
  if (!Array.isArray(monarchGrudges) || monarchGrudges.length !== MONARCH_COUNT
      || !monarchGrudges.every((flag: unknown) => typeof flag === "boolean")) {
    throw new RangeError("Invalid Monarch grudges");
  }
  const { festivalStarted: started, festivalMode } = fields;
  if (typeof started !== "boolean" || typeof festivalMode !== "boolean") {
    throw new TypeError("Invalid Festival flags");
  }
  if (festivalMode && !started) {
    throw new RangeError("festivalMode cannot be enabled before Festival starts");
  }
  return {
    mother, bakes, loaves, ...bakery, trialsWon: [...trialsWon], bakedDoctrines: [...doctrines], heritage, hasReturnedFromAway, discoveredStrain,
    nextStrainId, spores: counter(fields.spores, "permanent.spores"), strainShelf, activeStrains, keepsakeStrains,
    monarchGrudges: [...monarchGrudges], lastStrainDrop: readLastStrainDrop(fields.lastStrainDrop),
    wall: readWall(fields.wall, bakes, currentShelf, bestShelf, [...loaves, ...bakery.bakeryWindow.map(entry => entry.loaf)]),
    festivalStarted: started, festivalMode,
  };
}

function readSplits(value: unknown, field: string, maxTicks: number, maxShelf: number): MinuteProgress["splits"] {
  const fields = object(value, field);
  const splits: MinuteProgress["splits"] = {};
  for (const [key, ticks] of Object.entries(fields)) {
    const shelf = Number(key);
    if (String(shelf) !== key || !Number.isSafeInteger(shelf) || shelf < SPLIT_SHELF_INTERVAL
        || shelf > maxShelf || shelf % SPLIT_SHELF_INTERVAL !== 0) throw new RangeError("Invalid split shelf");
    const tick = counter(ticks, field);
    if (tick < 1 || tick > maxTicks) throw new RangeError("Invalid split time");
    splits[shelf] = tick;
  }
  return splits;
}

function readMinute(value: unknown, ticks: number, currentShelf: number, bestShelf: number): MinuteProgress {
  const fields = object(value, "minute");
  checkFields(fields, "minute.", ["raisin", "boost", "raisinsCaught", "splits", "bestSplits", "highRate", "highRateTick", "bestRate"]);
  const raisin = object(fields.raisin, "raisin");
  checkFields(raisin, "raisin.", ["rng", "remainingTicks", "carryMicros", "pending"]);
  const rng = object(raisin.rng, "raisin.rng");
  checkFields(rng, "raisin.rng.", ["state"]);
  const seed = counter(rng.state, "raisin.rng.state");
  const remainingTicks = counter(raisin.remainingTicks, "raisin.remainingTicks");
  const carryMicros = counter(raisin.carryMicros, "raisin.carryMicros");
  const { pending } = raisin;
  if (seed > MAX_RNG_STATE || remainingTicks > RAISIN_MAX_TICKS || carryMicros >= STEP_MICROS || typeof pending !== "boolean"
      || (pending && remainingTicks !== 0)) throw new RangeError("Invalid raisin timer");
  let boost: MinuteProgress["boost"] = null;
  if (fields.boost !== null) {
    const raw = object(fields.boost, "boost");
    checkFields(raw, "boost.", ["job", "ticks"]);
    const job = WORKER_JOBS.find(name => name === raw.job);
    const boostTicks = counter(raw.ticks, "boost.ticks");
    if (!job || boostTicks < 1 || boostTicks > RAISIN_BOOST_TICKS) throw new RangeError("Invalid raisin job boost");
    boost = { job, ticks: boostTicks };
  }
  const highRateTick = counter(fields.highRateTick, "minute.highRateTick");
  if (highRateTick > ticks) throw new RangeError("Invalid bake peak time");
  const splits = readSplits(fields.splits, "minute.splits", ticks, Math.min(MAX_FRIDGE_SHELF, currentShelf));
  let previousSplitTick = 0;
  for (const tick of Object.values(splits)) {
    if (tick! <= previousSplitTick) throw new RangeError("Current split times must be ordered by shelf");
    previousSplitTick = tick!;
  }
  const bestSplits = readSplits(fields.bestSplits, "minute.bestSplits", Number.MAX_SAFE_INTEGER,
    Math.min(MAX_FRIDGE_SHELF, bestShelf + 1));
  return {
    raisin: { rng: { state: seed }, remainingTicks, carryMicros, pending },
    boost,
    raisinsCaught: counter(fields.raisinsCaught, "minute.raisinsCaught"),
    splits,
    bestSplits,
    highRate: amount(fields.highRate, "minute.highRate"),
    highRateTick,
    bestRate: amount(fields.bestRate, "minute.bestRate"),
  };
}

function readTrialRecords(value: unknown, bestShelf: number): GameState["trialRecords"] {
  const fields = object(value, "trialRecords");
  const result: GameState["trialRecords"] = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key !== "Main" && readTrial(key) === null) throw new RangeError("Invalid Trial record class");
    const record = object(value, "trial record");
    checkFields(record, "trial record.", ["splits", "rate"]);
    result[key as keyof typeof result] = { splits: readSplits(record.splits, "trial record.splits", Number.MAX_SAFE_INTEGER,
      Math.min(MAX_FRIDGE_SHELF, bestShelf + 1)), rate: amount(record.rate, "trial record.rate") };
  }
  return result;
}

function readAutomation(value: unknown): GameState["automation"] {
  const fields = object(value, "automation");
  checkFields(fields, "automation.", ["ratioKeeper", "ratios", "buildersHand", "steward", "bakersTimer", "bakeShelf"]);
  const ratios = object(fields.ratios, "automation.ratios");
  checkFields(ratios, "automation.ratios.", WORKER_JOBS);
  const result = newAutomation();
  for (const key of ["ratioKeeper", "buildersHand", "steward", "bakersTimer"] as const) {
    if (typeof fields[key] !== "boolean") throw new TypeError(`automation.${key} must be a boolean`);
    result[key] = fields[key];
  }
  for (const job of WORKER_JOBS) {
    const ratio = counter(ratios[job], `automation.ratios.${job}`);
    if (ratio > AUTOMATION_RATIO_MAX) throw new RangeError(`automation.ratios.${job} exceeds its maximum`);
    result.ratios[job] = ratio;
  }
  const shelf = counter(fields.bakeShelf, "automation.bakeShelf");
  if (shelf < BAKE_ELIGIBLE_SHELF || shelf > MAX_FRIDGE_SHELF) throw new RangeError("Invalid automation bake shelf");
  result.bakeShelf = shelf;
  return result;
}

function readMilestones(value: unknown): Milestones {
  const fields = object(value, "milestones");
  checkFields(fields, "milestones.", ["counts", "shots", "pages"]);
  const counts = object(fields.counts, "milestones.counts");
  const result = structuredClone({ counts, shots: fields.shots, pages: fields.pages }) as unknown as Milestones;
  assertMilestones(result);
  return result;
}

function readDaily(value: unknown): DailyFlour {
  const fields = object(value, "daily");
  checkFields(fields, "daily.", ["highestDay", "pendingDay", "activatedDay", "activatedKind"]);
  const nullable = (key: string) => fields[key] === null ? null : counter(fields[key], `daily.${key}`);
  const daily = { highestDay: nullable("highestDay"), pendingDay: nullable("pendingDay"), activatedDay: nullable("activatedDay"), activatedKind: nullable("activatedKind") };
  assertDailyFlour(daily);
  return daily;
}

function readState(root: Fields, originalVersion = SAVE_VERSION): GameState {
  checkFields(root, "", SAVE_FIELDS);
  const rng = object(root.rng, "rng");
  checkFields(rng, "rng.", ["state"]);
  const rngState = counter(rng.state, "rng.state");
  if (rngState > MAX_RNG_STATE) throw new RangeError("rng.state must fit in 32 bits");
  const resourceFields = object(root.resources, "resources");
  checkFields(resourceFields, "resources.", RESOURCE_NAMES);
  const resources = Object.fromEntries(RESOURCE_NAMES.map(name => [name, amount(resourceFields[name], `resources.${name}`)])) as GameState["resources"];
  const tallies = object(root.tallies, "tallies");
  checkFields(tallies, "tallies.", TALLY_FIELDS);
  const jobFields = object(root.jobs, "jobs");
  checkFields(jobFields, "jobs.", WORKER_JOBS);
  const jobs = emptyJobs();
  for (const job of WORKER_JOBS) jobs[job] = counter(jobFields[job], `jobs.${job}`);
  const buildingFields = object(root.buildings, "buildings");
  checkFields(buildingFields, "buildings.", BUILDING_NAMES);
  const buildings = emptyBuildings();
  for (const name of BUILDING_NAMES) buildings[name] = counter(buildingFields[name], `buildings.${name}`);

  const ticks = counter(root.ticks, "ticks");
  const parsedFridge = readFridge(root.fridge);
  const currentShelf = clearedShelf(parsedFridge);
  const bestShelf = counter(root.bestShelf, "bestShelf");

  const state: GameState = {
    daily: readDaily(root.daily),
    milestones: readMilestones(root.milestones),
    automation: readAutomation(root.automation),
    version: SAVE_VERSION,
    activeTrial: readTrial(root.activeTrial),
    trialClass: readTrial(root.trialClass),
    trialRecords: readTrialRecords(root.trialRecords, bestShelf),
    feast: readFeast(root.feast, currentShelf, ticks),
    minute: readMinute(root.minute, ticks, parsedFridge.shelf, bestShelf),
    saveCounter: counter(root.saveCounter, "saveCounter"),
    lastSeenMs: counter(root.lastSeenMs, "lastSeenMs"),
    flavor: amount(root.flavor, "flavor"),
    rng: { state: rngState },
    ticks,
    carryMicros: counter(root.carryMicros, "carryMicros"),
    resources,
    cells: amount(root.cells, "cells"),
    housing: amount(root.housing, "housing"),
    flourCap: amount(root.flourCap, "flourCap"),
    research: readResearch(root.research),
    jobs,
    guardTarget: counter(root.guardTarget, "guardTarget"),
    fridge: parsedFridge,
    bestShelf,
    permanent: readPermanent(root.permanent, currentShelf, bestShelf),
    buildings,
    hydration: amount(root.hydration, "hydration"),
    treatises: counter(root.treatises, "treatises"),
    peakFlour: amount(root.peakFlour, "peakFlour"),
    murmursEver: amount(root.murmursEver, "murmursEver"),
    revealed: readRevealed(root.revealed),
    feedTimes: counterList(root.feedTimes, "feedTimes"),
    tallies: {
      devotion: amount(tallies.devotion, "tallies.devotion"),
      thought: amount(tallies.thought, "tallies.thought"),
      valour: amount(tallies.valour, "tallies.valour"),
    },
    doctrine: readDoctrine(root.doctrine),
    devotionBursts: amount(root.devotionBursts, "devotionBursts"),
  };
  if (originalVersion < 9) {
    state.devotionBursts = state.tallies.devotion;
    settleDoctrine(state);
  }
  if ((state.doctrine !== null) !== (state.ticks >= DOCTRINE_FINISH_TICK)) throw new RangeError("Doctrine does not match batch time");
  assertPlayableState(state);
  const { fridge } = state;
  if (fridge.moldHp > moldStats(fridge.shelf, fridge.jar, state.permanent.festivalMode).hp && fridge.moldHp > encounterStats(state).hp) {
    throw new RangeError("fridge.moldHp exceeds the mold's starting HP");
  }
  if (state.bestShelf < clearedShelf(fridge)) throw new RangeError("bestShelf is behind the cleared shelf");
  if (fridge.foray) {
    const foray = fridge.foray;
    if (!hasResearch(state, FORAY_RESEARCH)) throw new RangeError("Foray requires Cartography research");
    if (fridge.restTicks > 0 || !fridge.squad) throw new RangeError("Foray requires a ready squad");
    if (foray.jar < 1 || foray.jar > FORAY_JARS || foray.shelf < 1 || foray.shelf > clearedShelf(fridge)) {
      throw new RangeError("Invalid Foray progress");
    }
    if (foray.moldHp <= 0 || foray.moldHp > moldStats(foray.shelf, foray.jar, state.permanent.festivalMode).hp) throw new RangeError("Invalid Foray mold HP");
  }
  if (fridge.monarchResult && fridge.monarchResult.index >= MONARCH_COUNT) throw new RangeError("Invalid Monarch result index");
  if (!hasResearch(state, FRIDGE_RESEARCH) && (fridge.squad || fridge.losses > 0 || fridge.shelf !== 1 || fridge.jar !== 1
      || fridge.moldHp !== MOLD_BASE_HP || fridge.bankedMother > 0 || GEAR_NAMES.some(gear => fridge.gear[gear] > 0))) {
    throw new RangeError("Fridge progress requires Acid Wall research");
  }
  if (state.hydration !== DEFAULT_HYDRATION && !hasResearch(state, "Hydration")) {
    throw new RangeError("hydration requires Hydration research");
  }
  if (state.treatises > 0 && !treatisesUnlocked(state)) throw new RangeError("Treatises require every research item");
  if (workerCount(state) > state.cells) throw new RangeError("Job assignments exceed cells");
  for (const job of WORKER_JOBS) {
    const required = JOB_REQUIREMENTS[job];
    if (jobs[job] > 0 && required && !hasResearch(state, required)) {
      throw new RangeError(`jobs.${job} requires ${required}`);
    }
  }
  const guardResearch = JOB_REQUIREMENTS.guard;
  if (state.guardTarget > 0 && guardResearch && !hasResearch(state, guardResearch)) {
    throw new RangeError(`guardTarget requires ${guardResearch}`);
  }
  return state;
}

function utf8Bytes(text: string): Uint8Array {
  if (text.length > SAVE_MAX_BYTES) throw new RangeError("Save exceeds the size limit");
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > SAVE_MAX_BYTES) throw new RangeError("Save exceeds the size limit");
  return bytes;
}

function failure(error: unknown): LoadResult {
  return { ok: false, problem: error instanceof Error ? error.message : "Invalid save" };
}

export function serialise(state: GameState): string {
  if (state.version !== SAVE_VERSION) throw new RangeError("Cannot write an unsupported save version");
  const text = JSON.stringify(readState(object(state, "Save")));
  utf8Bytes(text);
  return text;
}

export function deserialise(text: string): LoadResult {
  try {
    utf8Bytes(text);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text.trim());
    } catch {
      throw new SyntaxError("Save is not JSON");
    }
    let root = object(parsed, "Save");
    let version = readVersion(root);
    const originalVersion = version;
    while (version < SAVE_VERSION) {
      const migrate = MIGRATIONS.get(version);
      if (!migrate) throw new RangeError(`No migration from save version ${version}`);
      root = migrate(root);
      if (root.version !== version + 1) throw new RangeError(`Invalid migration from save version ${version}`);
      version += 1;
    }
    const state = readState(root, originalVersion);
    if (originalVersion < 6) updateReveal(state);
    if (originalVersion < 8) recordShelfMilestone(state, clearedShelf(state.fridge));
    return { ok: true, state };
  } catch (error) {
    return failure(error);
  }
}

export function exportText(state: GameState): string {
  const bytes = utf8Bytes(serialise(state));
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""));
}

export function importText(text: string): LoadResult {
  try {
    if (text.length > MAX_BASE64_LENGTH) throw new RangeError("Save exceeds the size limit");
    const trimmed = text.trim();
    if (trimmed.length === 0) throw new SyntaxError("Save is empty");
    if (/^[{["0-9-]|^(null|true|false)$/.test(trimmed)) return deserialise(text);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed)) throw new SyntaxError("Save must be JSON or base64 text");
    const binary = atob(trimmed);
    if (binary.length > SAVE_MAX_BYTES) throw new RangeError("Save exceeds the size limit");
    const bytes = Uint8Array.from(binary, byte => byte.charCodeAt(0));
    const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return deserialise(json);
  } catch (error) {
    return failure(error);
  }
}
