import { guardBuildingHpMultiplier } from "./buildings";
import { canAfford, costOf } from "./cost";
import {
  BAKE_ELIGIBLE_SHELF, CROCK_HP_FACTOR, FESTIVAL_MOLD_HP_FACTOR, FESTIVAL_MOTHER_FACTOR, FORAY_JARS, FORAY_LOOT_FACTOR, FORAY_PRICE_PER_SHELF, FORAY_RESEARCH,
  FORAY_STRAIN_FIRST_SHELF, FORAY_STRAIN_ODDS, FRIDGE_RESEARCH, GEAR_BASE_COST, GEAR_COST_FACTOR, GEAR_MULTIPLIER, GEAR_NAMES,
  GUARD_BASE_ATTACK, GUARD_BASE_HP, JAR_LOOT_BASE, JAR_LOOT_FACTOR, JARS_PER_SHELF, MAX_FRIDGE_SHELF, MIN_OVERRIDE_GUARDS,
  MOLD_ATTACK_FACTOR, MOLD_BASE_ATTACK, MOLD_BASE_HP, MOLD_HP_FACTOR, MOLD_JAR_HP_STEP,
  MONARCH_COUNT, MONARCH_GRUDGE_FACTOR, MONARCH_HP_FACTOR, MONARCH_SHELF_INTERVAL, MORALE_LOSSES, MORALE_STRENGTH_FACTOR, MOTHER_BASE, MOTHER_FACTOR, MOTHER_FIRST_SHELF,
  CAPTAIN_EPITHETS, PERCENT_SCALE, SQUAD_REST_TICKS, STEP_SECONDS, STRAIN_KEEPERS, VALOUR_PER_JAR, VALUE_CAP, WALL_LIMIT, type Gear,
} from "./data";
import { idleCells } from "./jobs";
import { doctrineFactor } from "./doctrine";
import { heritageBonus } from "./heritage";
import { hasResearch, researchMultiplier } from "./research";
import { recordShelfMilestone } from "./reveal";
import { makeRng, nextInt } from "./rng";
import { recordSplit } from "./splits";
import { assertPlayableState, type FridgeState, type GameState, type Squad } from "./state";
import { discoverStrain, strainFactor } from "./strains";
import { bakeryFactor, bakeryJobFactor, bakeryMotherFactor } from "./bakery";
import { TRIAL_REWARDS } from "./data";
import { recordVictoriousFight, updateMilestones } from "./milestones";

function moldAttack(shelf: number): number {
  return Math.min(VALUE_CAP, MOLD_BASE_ATTACK * MOLD_ATTACK_FACTOR ** (shelf - 1));
}

export function moldStats(shelf: number, jar: number, festival = false) {
  let kind: "Jar" | "Crock" | "Monarch" = "Jar";
  let multiplier = 1;
  if (jar === JARS_PER_SHELF) {
    const monarch = shelf % MONARCH_SHELF_INTERVAL === 0;
    kind = monarch ? "Monarch" : "Crock";
    multiplier = monarch ? MONARCH_HP_FACTOR : CROCK_HP_FACTOR;
  }
  const hpFactor = festival ? FESTIVAL_MOLD_HP_FACTOR : MOLD_HP_FACTOR;
  return {
    kind,
    hp: Math.min(VALUE_CAP, MOLD_BASE_HP * hpFactor ** (shelf - 1) * (1 + MOLD_JAR_HP_STEP * (jar - 1)) * multiplier),
    attack: moldAttack(shelf),
  };
}

export function clearedShelf(fridge: Pick<FridgeState, "moldHp" | "shelf">): number {
  return fridge.moldHp === 0 ? fridge.shelf : fridge.shelf - 1;
}

export function monarchIndex(fridge: Pick<FridgeState, "shelf" | "jar">): number | null {
  if (fridge.jar !== JARS_PER_SHELF || fridge.shelf % MONARCH_SHELF_INTERVAL !== 0) return null;
  return (fridge.shelf / MONARCH_SHELF_INTERVAL - 1) % MONARCH_COUNT;
}

export function encounterStats(state: GameState) {
  const { fridge } = state;
  const ordinary = moldStats(fridge.shelf, fridge.jar, state.permanent.festivalMode);
  const monarch = monarchIndex(fridge);
  const grudged = monarch !== null && state.permanent.monarchGrudges[monarch];
  return { ...ordinary, hp: grudged ? Math.min(VALUE_CAP, ordinary.hp * MONARCH_GRUDGE_FACTOR) : ordinary.hp };
}

export function mayBake(state: GameState): boolean {
  return clearedShelf(state.fridge) >= BAKE_ELIGIBLE_SHELF;
}

export function crockMother(shelf: number, festival = false): number {
  if (shelf < MOTHER_FIRST_SHELF) return 0;
  const factor = festival ? FESTIVAL_MOTHER_FACTOR : 1;
  return Math.min(VALUE_CAP, Math.round(MOTHER_BASE * MOTHER_FACTOR ** (shelf - MOTHER_FIRST_SHELF)) * factor);
}

export function gearCost(state: GameState, gear: Gear): number | null {
  return costOf(GEAR_BASE_COST, GEAR_COST_FACTOR, state.fridge.gear[gear]);
}

export function buyGear(state: GameState, gear: Gear): boolean {
  assertPlayableState(state);
  if (!GEAR_NAMES.includes(gear) || !hasResearch(state, FRIDGE_RESEARCH)) return false;
  const price = gearCost(state, gear);
  if (price === null || !canAfford(state.resources.tang, price)) return false;
  state.resources.tang -= price;
  state.fridge.gear[gear] += 1;
  return true;
}

export function proposedSquad(state: GameState, gear = state.fridge.gear): Squad {
  const guards = state.guardTarget;
  if (guards === 0) return { guards, attack: 0, maxHp: 0, hp: 0 };
  const attack = Math.min(VALUE_CAP, guards * GUARD_BASE_ATTACK * researchMultiplier(state, "Scoring")
    * doctrineFactor(state, "guardAttack") * doctrineFactor(state, "jobs") * bakeryJobFactor(state)
    * (1 + heritageBonus(state, "Acidity")) * strainFactor(state, "guardAttack") * bakeryFactor(state, "guardAttack") * GEAR_MULTIPLIER ** gear["Acid Spears"]);
  const maxHp = Math.min(VALUE_CAP, guards * GUARD_BASE_HP * researchMultiplier(state, "Lamination")
    * guardBuildingHpMultiplier(state) * (1 + heritageBonus(state, "Crust")) * strainFactor(state, "guardHp") * bakeryFactor(state, "guardHp") * GEAR_MULTIPLIER ** gear["Crust Shields"]
    * (state.permanent.trialsWon.includes("Salt") ? TRIAL_REWARDS.guardHp : 1));
  return { guards, attack, maxHp, hp: maxHp };
}

export function moraleAllows(fridge: FridgeState, squad: Squad): boolean {
  const last = fridge.lastLoss;
  if (!last || fridge.losses < MORALE_LOSSES) return true;
  return (squad.attack / last.attack) * (squad.maxHp / last.maxHp) >= MORALE_STRENGTH_FACTOR;
}

function candidate(state: GameState): Squad | null {
  const { fridge, guardTarget: guards } = state;
  if (fridge.squad || fridge.restTicks > 0 || fridge.moldHp === 0 || guards === 0 || guards > idleCells(state)) return null;
  if (!hasResearch(state, FRIDGE_RESEARCH)) return null;
  return proposedSquad(state);
}

function recruit(state: GameState): void {
  const squad = candidate(state);
  if (squad && moraleAllows(state.fridge, squad)) state.fridge.squad = squad;
}

function forcedSquad(state: GameState): Squad | null {
  const squad = candidate(state);
  if (!squad || state.fridge.overrideUsed || squad.guards < MIN_OVERRIDE_GUARDS || moraleAllows(state.fridge, squad)) return null;
  return squad;
}

export function mayOverrideMorale(state: GameState): boolean {
  return forcedSquad(state) !== null;
}

export function overrideMorale(state: GameState): boolean {
  assertPlayableState(state);
  const squad = forcedSquad(state);
  if (!squad) return false;
  const { fridge } = state;
  fridge.overrideUsed = true;
  fridge.squad = squad;
  return true;
}

export function forayCost(state: GameState, shelf: number): number | null {
  if (!Number.isSafeInteger(shelf) || shelf < 1 || shelf > clearedShelf(state.fridge)) return null;
  return shelf * FORAY_PRICE_PER_SHELF;
}

function foraySquad(state: GameState): Squad | null {
  const { fridge, guardTarget } = state;
  if (fridge.foray || fridge.restTicks > 0 || !hasResearch(state, FORAY_RESEARCH)) return null;
  if (fridge.squad) return fridge.squad;
  if (guardTarget === 0 || guardTarget > idleCells(state)) return null;
  return proposedSquad(state);
}

export function mayStartForay(state: GameState, shelf: number): boolean {
  return canAfford(state.resources.crackers, forayCost(state, shelf)) && foraySquad(state) !== null;
}

export function startForay(state: GameState, shelf: number): boolean {
  assertPlayableState(state);
  const cost = forayCost(state, shelf);
  if (cost === null || !canAfford(state.resources.crackers, cost)) return false;
  const squad = foraySquad(state);
  if (!squad) return false;
  state.resources.crackers -= cost;
  state.fridge.squad = squad;
  state.fridge.foray = { shelf, jar: 1, moldHp: moldStats(shelf, 1, state.permanent.festivalMode).hp };
  return true;
}

function payJar(state: GameState, shelf: number, factor: number): void {
  const { resources } = state;
  const loot = Math.min(VALUE_CAP, JAR_LOOT_BASE * JAR_LOOT_FACTOR ** (shelf - 1) * factor);
  resources.flour = Math.min(state.flourCap, resources.flour + loot);
  resources.rise = Math.min(VALUE_CAP, resources.rise + loot);
  resources.tang = Math.min(VALUE_CAP, resources.tang + loot);
  state.tallies.valour = Math.min(VALUE_CAP, state.tallies.valour + VALOUR_PER_JAR);
}

function recordStrainDrop(state: GameState, shelf: number, grudge = false): void {
  const drop = discoverStrain(state, shelf, grudge);
  if (drop) state.permanent.lastStrainDrop = { name: drop.strain.name, spores: drop.spores };
}

function recordCaptain(state: GameState, monarchIndex: number): void {
  const { wall, bakes: batch } = state.permanent;
  const shelf = state.fridge.shelf;
  const displayRng = makeRng(state.rng.state ^ batch ^ shelf);
  const keeper = STRAIN_KEEPERS[nextInt(displayRng, 0, STRAIN_KEEPERS.length - 1)]!;
  const epithet = CAPTAIN_EPITHETS[nextInt(displayRng, 0, CAPTAIN_EPITHETS.length - 1)]!;
  const name = `Captain ${keeper.slice(keeper.lastIndexOf(" ") + 1)} ${epithet}`;
  wall.push({ name, shelf, batch, monarchIndex });
  if (wall.length > WALL_LIMIT) wall.shift();
}

function clearForayJar(state: GameState): void {
  const { fridge } = state;
  const foray = fridge.foray!;
  recordVictoriousFight(state, foray.shelf, false, false);
  payJar(state, foray.shelf, FORAY_LOOT_FACTOR);
  if (foray.jar < FORAY_JARS) {
    foray.jar += 1;
    foray.moldHp = moldStats(foray.shelf, foray.jar, state.permanent.festivalMode).hp;
    return;
  }
  if (foray.shelf >= FORAY_STRAIN_FIRST_SHELF && nextInt(state.rng, 1, PERCENT_SCALE) <= FORAY_STRAIN_ODDS) {
    recordStrainDrop(state, foray.shelf);
  }
  fridge.foray = null;
  fridge.squad = null;
}

function clearJar(state: GameState, squad: Squad): void {
  const { fridge } = state;
  const monarchBefore = monarchIndex(fridge);
  recordVictoriousFight(state, fridge.shelf, fridge.jar === JARS_PER_SHELF, monarchBefore !== null && state.permanent.monarchGrudges[monarchBefore] === true);
  payJar(state, fridge.shelf, 1);
  fridge.losses = 0;
  fridge.lastLoss = null;
  fridge.overrideUsed = false;
  if (fridge.jar === JARS_PER_SHELF) {
    const monarch = monarchIndex(fridge);
    if (monarch !== null) {
      recordStrainDrop(state, fridge.shelf, state.permanent.monarchGrudges[monarch] === true);
      recordCaptain(state, monarch);
      state.permanent.monarchGrudges[monarch] = false;
      fridge.monarchResult = { index: monarch, outcome: "fell" };
    }
    const mother = crockMother(fridge.shelf, state.permanent.festivalMode) * researchMultiplier(state, "Oven Spring");
    fridge.bankedMother = Math.min(VALUE_CAP, fridge.bankedMother + mother * (1 + heritageBonus(state, "Sharing")) * strainFactor(state, "mother") * bakeryMotherFactor(state));
    recordShelfMilestone(state, fridge.shelf);
    updateMilestones(state, ["shelf"]);
    if (fridge.shelf === MAX_FRIDGE_SHELF) {
      fridge.squad = null;
      return;
    }
    fridge.shelf += 1;
    fridge.jar = 1;
    recordSplit(state, fridge.shelf);
  } else {
    fridge.jar += 1;
  }
  fridge.moldHp = encounterStats(state).hp;
  if (squad.guards !== state.guardTarget) fridge.squad = null;
}

export function runFridgeTick(state: GameState, away = false): void {
  const { fridge } = state;
  const target = fridge.foray ?? fridge;
  if (target.moldHp === 0) return;
  if (fridge.restTicks > 0) fridge.restTicks -= 1;
  if (!fridge.squad) recruit(state);
  const squad = fridge.squad;
  if (!squad) return;
  const nextMoldHp = Math.max(0, target.moldHp - squad.attack * STEP_SECONDS);
  if (nextMoldHp === 0) {
    target.moldHp = nextMoldHp;
    if (fridge.foray) clearForayJar(state);
    else clearJar(state, squad);
    return;
  }
  const nextSquadHp = Math.max(0, squad.hp - moldAttack(target.shelf) * STEP_SECONDS);
  if (away && nextSquadHp === 0) return;
  target.moldHp = nextMoldHp;
  squad.hp = nextSquadHp;
  if (squad.hp > 0) return;
  state.cells -= Math.floor(squad.guards / 2);
  fridge.squad = null;
  if (fridge.foray) {
    fridge.foray = null;
    return;
  }
  fridge.restTicks = SQUAD_REST_TICKS;
  fridge.losses = Math.min(MORALE_LOSSES, fridge.losses + 1);
  fridge.lastLoss = { attack: squad.attack, maxHp: squad.maxHp };
  const monarch = monarchIndex(fridge);
  if (monarch !== null) fridge.monarchResult = { index: monarch, outcome: "won" };
  if (monarch !== null && !state.permanent.monarchGrudges[monarch]) {
    const before = moldStats(fridge.shelf, fridge.jar, state.permanent.festivalMode).hp;
    state.permanent.monarchGrudges[monarch] = true;
    fridge.moldHp = Math.min(VALUE_CAP, fridge.moldHp + (encounterStats(state).hp - before));
  }
}
