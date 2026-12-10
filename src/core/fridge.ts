import { guardBuildingHpMultiplier } from "./buildings";
import { canAfford, costOf } from "./cost";
import {
  BAKE_ELIGIBLE_SHELF, CROCK_HP_FACTOR, FRIDGE_RESEARCH, GEAR_BASE_COST, GEAR_COST_FACTOR, GEAR_MULTIPLIER, GEAR_NAMES,
  GUARD_BASE_ATTACK, GUARD_BASE_HP, JAR_LOOT_BASE, JAR_LOOT_FACTOR, JARS_PER_SHELF, MAX_FRIDGE_SHELF, MIN_OVERRIDE_GUARDS,
  MOLD_ATTACK_FACTOR, MOLD_BASE_ATTACK, MOLD_BASE_HP, MOLD_HP_FACTOR, MOLD_JAR_HP_STEP,
  MONARCH_COUNT, MONARCH_GRUDGE_FACTOR, MONARCH_HP_FACTOR, MONARCH_SHELF_INTERVAL, MORALE_LOSSES, MORALE_STRENGTH_FACTOR, MOTHER_BASE, MOTHER_FACTOR, MOTHER_FIRST_SHELF,
  SQUAD_REST_TICKS, STEP_SECONDS, VALOUR_PER_JAR, VALUE_CAP, type Gear,
} from "./data";
import { idleCells } from "./jobs";
import { doctrineFactor } from "./doctrine";
import { heritageBonus } from "./heritage";
import { hasResearch, researchMultiplier } from "./research";
import { recordShelfMilestone } from "./reveal";
import { assertPlayableState, type FridgeState, type GameState, type Squad } from "./state";
import { discoverStrain, strainFactor } from "./strains";

function moldAttack(shelf: number): number {
  return Math.min(VALUE_CAP, MOLD_BASE_ATTACK * MOLD_ATTACK_FACTOR ** (shelf - 1));
}

export function moldStats(shelf: number, jar: number) {
  let kind: "Jar" | "Crock" | "Monarch" = "Jar";
  let multiplier = 1;
  if (jar === JARS_PER_SHELF) {
    const monarch = shelf % MONARCH_SHELF_INTERVAL === 0;
    kind = monarch ? "Monarch" : "Crock";
    multiplier = monarch ? MONARCH_HP_FACTOR : CROCK_HP_FACTOR;
  }
  return {
    kind,
    hp: Math.min(VALUE_CAP, MOLD_BASE_HP * MOLD_HP_FACTOR ** (shelf - 1) * (1 + MOLD_JAR_HP_STEP * (jar - 1)) * multiplier),
    attack: moldAttack(shelf),
  };
}

export function clearedShelf(fridge: Pick<FridgeState, "moldHp" | "shelf">): number {
  return fridge.moldHp === 0 ? fridge.shelf : fridge.shelf - 1;
}

function monarchIndex(fridge: FridgeState): number | null {
  if (fridge.jar !== JARS_PER_SHELF || fridge.shelf % MONARCH_SHELF_INTERVAL !== 0) return null;
  return (fridge.shelf / MONARCH_SHELF_INTERVAL - 1) % MONARCH_COUNT;
}

export function encounterStats(state: GameState) {
  const { fridge } = state;
  const ordinary = moldStats(fridge.shelf, fridge.jar);
  const monarch = monarchIndex(fridge);
  const grudged = monarch !== null && state.permanent.monarchGrudges[monarch];
  return { ...ordinary, hp: grudged ? Math.min(VALUE_CAP, ordinary.hp * MONARCH_GRUDGE_FACTOR) : ordinary.hp };
}

export function mayBake(state: GameState): boolean {
  return clearedShelf(state.fridge) >= BAKE_ELIGIBLE_SHELF;
}

export function crockMother(shelf: number): number {
  if (shelf < MOTHER_FIRST_SHELF) return 0;
  return Math.min(VALUE_CAP, Math.round(MOTHER_BASE * MOTHER_FACTOR ** (shelf - MOTHER_FIRST_SHELF)));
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
    * doctrineFactor(state, "guardAttack") * doctrineFactor(state, "jobs")
    * (1 + heritageBonus(state, "Acidity")) * strainFactor(state, "guardAttack") * GEAR_MULTIPLIER ** gear["Acid Spears"]);
  const maxHp = Math.min(VALUE_CAP, guards * GUARD_BASE_HP * researchMultiplier(state, "Lamination")
    * guardBuildingHpMultiplier(state) * (1 + heritageBonus(state, "Crust")) * strainFactor(state, "guardHp") * GEAR_MULTIPLIER ** gear["Crust Shields"]);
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

function clearJar(state: GameState, squad: Squad): void {
  const { fridge, resources } = state;
  const loot = Math.min(VALUE_CAP, JAR_LOOT_BASE * JAR_LOOT_FACTOR ** (fridge.shelf - 1));
  resources.flour = Math.min(state.flourCap, resources.flour + loot);
  resources.rise = Math.min(VALUE_CAP, resources.rise + loot);
  resources.tang = Math.min(VALUE_CAP, resources.tang + loot);
  state.tallies.valour = Math.min(VALUE_CAP, state.tallies.valour + VALOUR_PER_JAR);
  fridge.losses = 0;
  fridge.lastLoss = null;
  fridge.overrideUsed = false;
  if (fridge.jar === JARS_PER_SHELF) {
    const monarch = monarchIndex(fridge);
    if (monarch !== null) {
      const drop = discoverStrain(state, fridge.shelf, state.permanent.monarchGrudges[monarch] === true);
      if (drop) state.permanent.lastStrainDrop = { name: drop.strain.name, spores: drop.spores };
      state.permanent.monarchGrudges[monarch] = false;
    }
    const mother = crockMother(fridge.shelf) * researchMultiplier(state, "Oven Spring");
    fridge.bankedMother = Math.min(VALUE_CAP, fridge.bankedMother + mother * (1 + heritageBonus(state, "Sharing")) * strainFactor(state, "mother"));
    recordShelfMilestone(state, fridge.shelf);
    if (fridge.shelf === MAX_FRIDGE_SHELF) {
      fridge.squad = null;
      return;
    }
    fridge.shelf += 1;
    fridge.jar = 1;
  } else {
    fridge.jar += 1;
  }
  fridge.moldHp = encounterStats(state).hp;
  if (squad.guards !== state.guardTarget) fridge.squad = null;
}

export function runFridgeTick(state: GameState, away = false): void {
  const { fridge } = state;
  if (fridge.moldHp === 0) return;
  if (fridge.restTicks > 0) fridge.restTicks -= 1;
  if (!fridge.squad) recruit(state);
  const squad = fridge.squad;
  if (!squad) return;
  const nextMoldHp = Math.max(0, fridge.moldHp - squad.attack * STEP_SECONDS);
  if (nextMoldHp === 0) {
    fridge.moldHp = nextMoldHp;
    clearJar(state, squad);
    return;
  }
  const nextSquadHp = Math.max(0, squad.hp - moldAttack(fridge.shelf) * STEP_SECONDS);
  if (away && nextSquadHp === 0) return;
  fridge.moldHp = nextMoldHp;
  squad.hp = nextSquadHp;
  if (squad.hp > 0) return;
  state.cells -= Math.floor(squad.guards / 2);
  fridge.squad = null;
  fridge.restTicks = SQUAD_REST_TICKS;
  fridge.losses = Math.min(MORALE_LOSSES, fridge.losses + 1);
  fridge.lastLoss = { attack: squad.attack, maxHp: squad.maxHp };
  const monarch = monarchIndex(fridge);
  if (monarch !== null && !state.permanent.monarchGrudges[monarch]) {
    const before = moldStats(fridge.shelf, fridge.jar).hp;
    state.permanent.monarchGrudges[monarch] = true;
    fridge.moldHp = Math.min(VALUE_CAP, fridge.moldHp + (encounterStats(state).hp - before));
  }
}
