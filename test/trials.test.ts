import { expect, test } from "vitest";
import { feed } from "../src/core/actions";
import { bake } from "../src/core/bake";
import { buy, buyMax } from "../src/core/buildings";
import { NEGLECT_MEMORY, STEP_SECONDS, TRIAL_LOAVES, TRIAL_NAMES, TRIAL_TARGET_SHELF, type Trial } from "../src/core/data";
import { proposedSquad } from "../src/core/fridge";
import { assign, runJobsTick } from "../src/core/jobs";
import { observeTime } from "../src/core/away";
import { deserialise, serialise } from "../src/core/save";
import { latestSplit, recordSplit } from "../src/core/splits";
import { newGame, type GameState } from "../src/core/state";
import { step } from "../src/core/step";
import { activeStrainLimit, discoverStrain, moveStrain } from "../src/core/strains";
import { abandonTrial, awardTrial, stewardUnlocked } from "../src/core/trials";

function ready(): GameState {
  const state = newGame(21);
  state.bestShelf = 40;
  state.fridge.shelf = 11;
  state.fridge.bankedMother = 30;
  return state;
}

function trialState(trial: Trial): GameState {
  const state = ready();
  if (trial === "Neglect") {
    state.permanent.heritage.Memory = 4;
    state.research.push(...NEGLECT_MEMORY);
  }
  return bake(state, trial === "Neglect" ? NEGLECT_MEMORY : [], trial)!.next;
}

test("trials: each rule applies", () => {
  const rye = trialState("Rye");
  rye.research.push("Gluten Weaving", "Open Crumb");
  rye.resources.rise = rye.resources.tang = 1e10;
  expect(buy(rye, "Gluten Hall")).toBe(false);
  expect(buyMax(rye, "Crumb Cathedral")).toBe(0);
  const unrestricted = structuredClone(rye);
  unrestricted.activeTrial = null;
  expect(buy(unrestricted, "Gluten Hall")).toBe(true);
  expect(buy(unrestricted, "Crumb Cathedral")).toBe(true);

  const salt = trialState("Salt");
  salt.housing = 100;
  salt.resources.sugar = 100;
  const plain = structuredClone(salt);
  plain.activeTrial = null;
  runJobsTick(salt);
  runJobsTick(plain);
  expect(salt.cells - 10).toBeCloseTo((plain.cells - 10) * 0.4, 12);

  const hot = trialState("Hot Kitchen");
  hot.resources.tang = 100;
  step(hot, 0.1);
  expect(hot.ticks).toBe(2);
  expect(hot.resources.tang).toBeCloseTo(100 * 0.98 ** 0.2, 12);

  const whole = trialState("Whole Grain");
  expect(feed(whole, 1000)).toBe(true);
  expect(whole.milestones.shots).toEqual(["quick-bake", "first-bake", "first-mother"]);
  expect(whole.resources.flour).toBe(15 * 1.03);
  whole.jobs.miller = 1;
  const wholePlain = structuredClone(whole);
  wholePlain.activeTrial = null;
  runJobsTick(whole);
  runJobsTick(wholePlain);
  expect(whole.resources.flour - 15 * 1.03).toBeCloseTo((wholePlain.resources.flour - 15 * 1.03) * 3, 12);
  whole.jobs.miller = wholePlain.jobs.miller = 0;
  whole.jobs.enzymer = wholePlain.jobs.enzymer = 1;
  runJobsTick(whole);
  runJobsTick(wholePlain);
  expect(whole.resources.sugar).toBeCloseTo(wholePlain.resources.sugar * 0.33, 12);

  const neglect = trialState("Neglect");
  expect(feed(neglect, 1000)).toBe(false);
  expect(assign(neglect, "ponderer", 1)).toBe(false);
  neglect.jobs.ponderer = 1;
  runJobsTick(neglect);
  expect(neglect.resources.murmurs).toBe(0);
  expect(neglect.jobs.ponderer).toBe(0);

  const contamination = trialState("Contamination");
  contamination.fridge.shelf = 6;
  contamination.jobs.miller = 2;
  contamination.guardTarget = 1;
  step(contamination, STEP_SECONDS);
  expect(contamination.cells).toBeCloseTo(10 - 8 * 5 * 0.01 * STEP_SECONDS / 60, 12);
});

test("trials: a win gives its reward once", () => {
  for (const trial of TRIAL_NAMES) {
    const state = trialState(trial);
    state.buildings.Bubble = 2;
    state.housing = 20;
    state.fridge.shelf = TRIAL_TARGET_SHELF[trial];
    expect(awardTrial(state)).toBe(false);
    state.fridge.shelf += 1;
    expect(awardTrial(state)).toBe(true);
    const won = structuredClone(state);
    expect(awardTrial(state)).toBe(false);
    expect(state).toEqual(won);
    expect(state.activeTrial).toBe(trial);
    expect(state.permanent.trialsWon).toEqual([trial]);
    expect(state.housing).toBe(trial === "Rye" ? 24 : 20);
    const result = bake(state)!;
    expect(result.loaf.kind).toBe(TRIAL_LOAVES[trial]);
    expect(result.next.permanent.trialsWon).toEqual([trial]);
    expect(deserialise(serialise(result.next))).toEqual({ ok: true, state: result.next });
  }
});

test("trials: clearing the target awards automatically and retains the rule", () => {
  for (const trial of TRIAL_NAMES) {
    const state = trialState(trial);
    state.research = [...NEGLECT_MEMORY];
    state.fridge.shelf = TRIAL_TARGET_SHELF[trial];
    state.fridge.jar = 10;
    state.fridge.moldHp = 0.1;
    state.fridge.squad = { guards: 1, attack: 1e9, hp: 1e9, maxHp: 1e9 };
    step(state, STEP_SECONDS);
    expect(state.fridge.shelf).toBe(TRIAL_TARGET_SHELF[trial] + 1);
    expect(state.permanent.trialsWon).toEqual([trial]);
    expect(state.activeTrial).toBe(trial);
    abandonTrial(state);
    expect(state.permanent.trialsWon).toEqual([trial]);
  }
});

test("trials: rewards affect future Bubbles, morale HP, job output, slots and Steward", () => {
  const state = newGame(7);
  state.permanent.trialsWon = [...TRIAL_NAMES];
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.resources.rise = 100;
  expect(buy(state, "Bubble")).toBe(true);
  expect(state.housing).toBe(17);
  state.guardTarget = 1;
  expect(proposedSquad(state).maxHp).toBe(15);
  expect(stewardUnlocked(state)).toBe(true);
  expect(activeStrainLimit(0, true)).toBe(3);
  expect(activeStrainLimit(10, true)).toBe(4);
  state.bestShelf = 5;
  for (let index = 0; index < 3; index += 1) {
    const strain = discoverStrain(state, 5)!.strain;
    expect(moveStrain(state, strain.id, "active")).toBe(true);
  }
  expect(deserialise(serialise(state))).toEqual({ ok: true, state });
  const withoutSlot = structuredClone(state);
  withoutSlot.permanent.trialsWon = [];
  expect(deserialise(JSON.stringify(withoutSlot)).ok).toBe(false);

  const output = newGame(9);
  output.jobs.enzymer = 1;
  output.resources.flour = 100;
  const rewarded = structuredClone(output);
  rewarded.permanent.trialsWon = ["Whole Grain"];
  runJobsTick(output);
  runJobsTick(rewarded);
  expect(rewarded.resources.sugar).toBeCloseTo(output.resources.sugar * 1.5, 12);
  output.jobs.enzymer = rewarded.jobs.enzymer = 0;
  output.jobs.sourer = rewarded.jobs.sourer = 1;
  output.resources.sugar = rewarded.resources.sugar = 100;
  rewarded.permanent.trialsWon.push("Hot Kitchen");
  runJobsTick(output);
  runJobsTick(rewarded);
  expect(rewarded.resources.tang).toBeCloseTo(output.resources.tang * 2, 12);
});

test("trials: start at a bake, abandon keeps the batch", () => {
  const locked = ready();
  locked.bestShelf = 14;
  expect(bake(locked, [], "Rye")).toBeNull();
  locked.bestShelf = 15;
  locked.fridge.shelf = 1;
  expect(bake(locked, [], "Rye")).toBeNull();
  locked.fridge.shelf = 11;
  const started = bake(locked, [], "Rye")!;
  expect(started.loaf.kind).toBe("Boule");
  expect(started.next.activeTrial).toBe("Rye");
  expect(started.next.fridge.shelf).toBe(1);
  const state = trialState("Salt");
  state.fridge.shelf = 21;
  state.resources.sugar = 100;
  const before = structuredClone(state);
  expect(abandonTrial(state)).toBe(true);
  expect(state).toEqual({ ...before, activeTrial: null });
  expect(awardTrial(state)).toBe(false);
  expect(state.permanent.trialsWon).toEqual([]);
  expect(abandonTrial(state)).toBe(false);
  expect(bake(state)!.loaf.kind).toBe("Boule");

  const neglect = ready();
  neglect.permanent.heritage.Memory = 4;
  neglect.research.push(...NEGLECT_MEMORY);
  for (const missing of NEGLECT_MEMORY) expect(bake(neglect, NEGLECT_MEMORY.filter(name => name !== missing), "Neglect")).toBeNull();
  expect(bake(neglect, NEGLECT_MEMORY, "Neglect")!.next.research).toEqual([...NEGLECT_MEMORY]);
});

test("trials: Hot Kitchen doubles fixed ticks deterministically and leaves visible raisins on real time", () => {
  const hot = trialState("Hot Kitchen");
  hot.jobs.miller = 1;
  hot.resources.tang = 100;
  hot.minute.raisin.remainingTicks = 100;
  hot.minute.raisin.carryMicros = 20000;
  const chunks = structuredClone(hot);
  const plain = structuredClone(hot);
  plain.activeTrial = null;
  step(hot, 1.05);
  step(chunks, 0.35);
  step(chunks, 0.7);
  step(plain, 1.05);
  expect(hot).toEqual(chunks);
  expect(hot.ticks).toBe(21);
  expect(hot.resources.flour).toBeCloseTo(plain.resources.flour * 2.1, 12);
  expect(hot.minute.raisin).toEqual(plain.minute.raisin);
  expect(hot.minute.raisin.carryMicros).toBe(70000);
  expect(hot.resources.tang).toBeCloseTo(100 * 0.98 ** 2.1, 11);
});

test("trials: away doubles Hot Kitchen half-speed simulation and never loses contaminated cells", () => {
  const hot = trialState("Hot Kitchen");
  hot.lastSeenMs = 1000;
  hot.jobs.miller = 1;
  hot.resources.tang = 100;
  const half = structuredClone(hot);
  half.activeTrial = null;
  observeTime(hot, 61000);
  observeTime(half, 61000);
  expect(hot.ticks).toBe(600);
  expect(half.ticks).toBe(300);
  expect(hot.resources.flour).toBeCloseTo(half.resources.flour * 2, 12);
  expect(hot.resources.tang).toBe(100);
  const contaminated = trialState("Contamination");
  contaminated.lastSeenMs = 1000;
  contaminated.fridge.shelf = 6;
  observeTime(contaminated, 61000);
  expect(contaminated.cells).toBe(10);
  const protectedJar = trialState("Contamination");
  protectedJar.fridge.shelf = 6;
  protectedJar.fridge.squad = { guards: 1, attack: 1, hp: 100, maxHp: 100 };
  step(protectedJar, 0.1);
  expect(protectedJar.cells).toBe(10);
});

test("trials: splits compare the same whole batch class after abandonment", () => {
  const state = ready();
  state.ticks = 1000;
  state.minute.bestSplits = { 5: 90 };
  state.minute.bestRate = 100;
  const salt = bake(state, [], "Salt")!.next;
  expect(salt.minute.bestSplits).toEqual({});
  expect(salt.minute.bestRate).toBe(0);
  salt.ticks = 100;
  recordSplit(salt, 5);
  salt.ticks += 1;
  expect(latestSplit(salt)!.difference).toBeNull();
  abandonTrial(salt);
  salt.fridge.shelf = 11;
  salt.fridge.bankedMother = 30;
  const main = bake(salt)!.next;
  expect(main.minute.bestSplits).toEqual({ 5: 90 });
  expect(main.minute.bestRate).toBe(100);
  main.fridge.shelf = 11;
  main.fridge.bankedMother = 30;
  const saltAgain = bake(main, [], "Salt")!.next;
  expect(saltAgain.minute.bestSplits).toEqual({ 5: 101 });
  saltAgain.ticks = 200;
  saltAgain.fridge.shelf = 5;
  saltAgain.research.push(...NEGLECT_MEMORY);
  recordSplit(saltAgain, 5);
  saltAgain.ticks += 1;
  expect(latestSplit(saltAgain)!.difference).toBe(100);
  expect(deserialise(serialise(saltAgain))).toEqual({ ok: true, state: saltAgain });
});

test("trials: strict version 18 refuses corrupt wins, classes and records", () => {
  const state = newGame(4);
  for (const trialsWon of [["Rye", "Rye"], ["Imaginary"], [null], "Rye"]) {
    expect(deserialise(JSON.stringify({ ...state, permanent: { ...state.permanent, trialsWon } })).ok).toBe(false);
  }
  for (const change of [
    { activeTrial: "Salt", trialClass: "Rye" },
    { trialClass: "Imaginary" },
    { trialRecords: { Other: { splits: {}, rate: 0 } } },
    { trialRecords: { Rye: { splits: {}, rate: -1 } } },
    { trialRecords: { Rye: { splits: { 6: 1 }, rate: 0 } } },
    { trialRecords: { Rye: { splits: {}, rate: 0, extra: true } } },
  ]) expect(deserialise(JSON.stringify({ ...state, ...change })).ok).toBe(false);
});

test("trials: Hot Kitchen does not drain Tang while away at equal ticks", () => {
  const hot = trialState("Hot Kitchen");
  hot.lastSeenMs = 1000;
  hot.research.push("Diastase", "Fermentation", "Symbiosis");
  hot.resources.sugar = 100;
  assign(hot, "sourer", 1);
  const normal = structuredClone(hot);
  normal.activeTrial = null;

  observeTime(hot, 61_000);
  observeTime(normal, 121_000);
  expect(hot.ticks).toBe(600);
  expect(normal.ticks).toBe(600);
  expect(hot.resources.tang).toBeCloseTo(normal.resources.tang, 12);
  expect(hot.resources.tang).toBeCloseTo(12, 10);
});
