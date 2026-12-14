import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { feed } from "../src/core/actions";
import { recogniseArrangements } from "../src/core/bakery";
import { bake } from "../src/core/bake";
import { BAKERY_ARRANGEMENTS, CHRONICLE_PAGES, CRUMB_SHOTS, MILESTONE_COUNTERS, RESEARCH_NAMES, TRIAL_OPEN_SHELF, type MilestoneMetric, type Trial } from "../src/core/data";
import { encounterStats, runFridgeTick } from "../src/core/fridge";
import { runJobsTick } from "../src/core/jobs";
import { buyHeritage } from "../src/core/heritage";
import { buyResearch } from "../src/core/research";
import { discoverStrain } from "../src/core/strains";
import { awardTrial } from "../src/core/trials";
import { chroniclePageCount, crumbShotFactor, latestEarnedShot, newMilestones, recordSuccessfulBake, updateMilestones } from "../src/core/milestones";
import { deserialise, serialise } from "../src/core/save";
import { newGame, type GameState } from "../src/core/state";
import { step } from "../src/core/step";
import { SAVE_VERSION } from "../src/core/data";
import { newDailyFlour } from "../src/core/daily";

function setMetric(state: GameState, metric: MilestoneMetric, value: number): void {
  if (MILESTONE_COUNTERS.includes(metric as typeof MILESTONE_COUNTERS[number])) {
    state.milestones.counts[metric as typeof MILESTONE_COUNTERS[number]] = value;
    return;
  }
  switch (metric) {
    case "shelf": state.bestShelf = value; break;
    case "bakes": state.permanent.bakes = value; break;
    case "research": state.research = RESEARCH_NAMES.slice(0, value); break;
    case "cells": state.cells = value; state.housing = value; break;
    case "mother": state.permanent.mother = value; break;
    case "arrangements": state.permanent.arrangements = BAKERY_ARRANGEMENTS.slice(0, value); break;
    case "trials": state.permanent.trialsWon = (Object.keys(TRIAL_OPEN_SHELF) as Trial[]).slice(0, value); break;
    case "strains": state.permanent.discoveredStrain = value > 0; break;
    case "heritage": state.permanent.heritage.Vigor = value; break;
    case "flour": state.peakFlour = value; break;
    case "murmurs": state.murmursEver = value; break;
  }
}

test("crumb shots: each unlocks on its condition", () => {
  expect(CRUMB_SHOTS).toHaveLength(40);
  expect(CRUMB_SHOTS.filter(rule => rule.hidden)).toHaveLength(20);
  expect(new Set(CRUMB_SHOTS.map(rule => rule.id)).size).toBe(40);
  const first = newGame(23);
  first.milestones.counts.feeds = 49;
  updateMilestones(first);
  expect(first.revealed).not.toContain("Crumb Shots");
  expect(feed(first, 1000)).toBe(true);
  expect(first.revealed).toContain("Crumb Shots");
  const revealed = [...first.revealed];
  updateMilestones(first);
  expect(first.revealed).toEqual(revealed);
  for (const rule of CRUMB_SHOTS) {
    const state = newGame(23);
    setMetric(state, rule.metric, rule.at - 1);
    updateMilestones(state);
    expect(state.milestones.shots, rule.id).not.toContain(rule.id);
    setMetric(state, rule.metric, rule.at);
    updateMilestones(state);
    expect(state.milestones.shots, rule.id).toContain(rule.id);
    const earned = structuredClone(state.milestones);
    updateMilestones(state);
    expect(state.milestones).toEqual(earned);
  }
});

test("chronicle: pages unlock at their milestones", () => {
  expect(CHRONICLE_PAGES).toHaveLength(30);
  expect(new Set(CHRONICLE_PAGES.map(rule => rule.id)).size).toBe(30);
  for (const rule of CHRONICLE_PAGES) {
    const state = newGame(24);
    setMetric(state, rule.metric, rule.at - 1);
    updateMilestones(state);
    expect(state.milestones.pages, rule.id).not.toContain(rule.id);
    setMetric(state, rule.metric, rule.at);
    updateMilestones(state);
    expect(state.milestones.pages, rule.id).toContain(rule.id);
    const earned = structuredClone(state.milestones);
    updateMilestones(state);
    expect(state.milestones).toEqual(earned);
    expect(chroniclePageCount(state)).toBe(earned.pages.length);
  }
});

test("milestones: progression shots follow owner events and leave legacy history alone", () => {
  const legacy = newGame(31);
  legacy.bestShelf = 20;
  legacy.research = [...RESEARCH_NAMES];
  legacy.permanent.bakes = 20;
  legacy.permanent.heritage.Vigor = 10;
  legacy.permanent.mother = 1000;
  expect(feed(legacy, 1000)).toBe(true);
  step(legacy, 0.1);
  expect(legacy.milestones.shots).toEqual([]);
  expect(legacy.milestones.pages).toContain("the-twentieth");

  const research = newGame(32);
  research.resources.murmurs = 10;
  expect(buyResearch(research, "Diastase")).toBe(true);
  expect(research.milestones.shots).toEqual(["first-research"]);
  const heritage = newGame(33);
  heritage.permanent.mother = 5;
  expect(buyHeritage(heritage, "Vigor")).toBe(true);
  expect(heritage.milestones.shots).toEqual(["first-heritage"]);
  const strains = newGame(34);
  expect(discoverStrain(strains, 5)).not.toBeNull();
  expect(strains.milestones.shots).toEqual(["first-strain"]);
  const bakery = newGame(35);
  bakery.permanent.bakes = 6;
  bakery.permanent.bakeryWindow = Array.from({ length: 6 }, (_, slot) => ({ slot,
    loaf: { id: slot + 1, kind: "Boule", size: 10, motherClaimed: 0 } }));
  expect(recogniseArrangements(bakery)).toEqual(["The Bread Line"]);
  expect(bakery.milestones.shots).toEqual(["first-arrangement"]);
  const trial = newGame(36);
  trial.activeTrial = "Rye";
  trial.trialClass = "Rye";
  trial.fridge.shelf = TRIAL_OPEN_SHELF.Rye + 1;
  expect(awardTrial(trial)).toBe(true);
  expect(trial.milestones.shots).toEqual(["first-trial"]);
});

function winningState(shelf: number, jar = 10): GameState {
  const state = newGame(25);
  state.research = ["Fermentation", "Acid Wall"];
  state.fridge.shelf = shelf;
  state.fridge.jar = jar;
  state.bestShelf = shelf - 1;
  state.fridge.moldHp = 0.01;
  state.guardTarget = 1;
  state.fridge.squad = { guards: 1, attack: 100, hp: 100, maxHp: 100 };
  return state;
}

test("crumb shots: event snapshots preserve the five design examples", () => {
  const cold = winningState(10);
  runFridgeTick(cold);
  cold.buildings["Warm Spot"] = 1;
  updateMilestones(cold);
  expect(cold.milestones.counts.noWarm).toBe(1);
  expect(cold.milestones.shots).toContain("cold-tenth");
  expect(cold.milestones).toEqual({
    counts: { feeds: 0, wins: 1, noWarm: 1, fastBake: 0, stiffWin: 0, grudgeWin: 0 },
    shots: ["first-victory", "cold-tenth", "first-strain", "first-shelf", "fifth-shelf", "tenth-shelf", "first-research"],
    pages: ["first-guard", "first-shelf", "the-fifth", "first-ponderer", "a-stranger", "the-tenth"],
  });
  const warm = winningState(10);
  warm.buildings["Warm Spot"] = 1;
  runFridgeTick(warm);
  warm.buildings["Warm Spot"] = 0;
  updateMilestones(warm);
  expect(warm.milestones.counts.noWarm).toBe(0);
  expect(warm.milestones.shots).not.toContain("cold-tenth");
  for (const [shelf, jar] of [[9, 10], [10, 9], [11, 10]] as const) {
    const other = winningState(shelf, jar);
    runFridgeTick(other);
    expect(other.milestones.counts.noWarm).toBe(0);
  }
  for (const hydration of [0.5, 0.6]) {
    const stiff = winningState(1, 1);
    stiff.hydration = hydration;
    runFridgeTick(stiff);
    stiff.hydration = hydration === 0.5 ? 1 : 0.5;
    updateMilestones(stiff);
    expect(stiff.milestones.counts.stiffWin).toBe(hydration === 0.5 ? 1 : 0);
  }
  for (const grudge of [false, true]) {
    const monarch = winningState(5);
    monarch.permanent.monarchGrudges[0] = grudge;
    runFridgeTick(monarch);
    expect(monarch.permanent.monarchGrudges[0]).toBe(false);
    expect(monarch.milestones.counts.grudgeWin).toBe(grudge ? 1 : 0);
    expect(monarch.milestones.shots.includes("old-grudge")).toBe(grudge);
  }
  for (const [ticks, carry, earned] of [[5999, 99999, true], [6000, 0, true], [6000, 1, false], [6001, 0, false]] as const) {
    const ready = winningState(11, 1);
    ready.fridge.squad = null;
    ready.ticks = ticks;
    ready.carryMicros = carry;
    const before = structuredClone(ready);
    const next = bake(ready)!.next;
    expect(ready).toEqual(before);
    expect(next.milestones.counts.fastBake).toBe(earned ? 1 : 0);
    expect(next.milestones.shots.includes("quick-bake")).toBe(earned);
  }
  const feeder = newGame(26);
  feeder.milestones.counts.feeds = 999;
  updateMilestones(feeder);
  expect(feeder.milestones.shots).not.toContain("thousand-feeds");
  expect(feed(feeder, 1000)).toBe(true);
  expect(feeder.milestones.counts.feeds).toBe(1000);
  expect(feeder.milestones.shots).toContain("thousand-feeds");
  feeder.resources.flour = feeder.flourCap;
  expect(feed(feeder, 1100)).toBe(false);
  expect(feeder.milestones.counts.feeds).toBe(1000);
  const failedBake = newGame(29);
  expect(bake(failedBake)).toBeNull();
  expect(failedBake.milestones).toEqual(newMilestones());
  const loser = winningState(5);
  loser.fridge.moldHp = encounterStats(loser).hp;
  loser.fridge.squad = { guards: 1, attack: 0.01, hp: 0.01, maxHp: 1 };
  loser.hydration = 0.5;
  runFridgeTick(loser);
  expect(loser.permanent.monarchGrudges[0]).toBe(true);
  expect(loser.milestones).toEqual(newMilestones());
});

test("milestones: flour sources add within shots and multiply Feed and millers", () => {
  const state = newGame(27);
  state.milestones.shots = ["cold-tenth", "quick-bake"];
  state.permanent.heritage.Appetite = 1;
  expect(crumbShotFactor(state)).toBe(1.02);
  expect(latestEarnedShot(state)).toBe("quick-bake");
  const plain = structuredClone(state);
  plain.milestones.shots = [];
  const millers = structuredClone(state);
  const plainMillers = structuredClone(plain);
  feed(state, 1000);
  feed(plain, 1000);
  expect(state.resources.flour).toBe(plain.resources.flour * 1.02);
  millers.jobs.miller = plainMillers.jobs.miller = 1;
  runJobsTick(millers);
  runJobsTick(plainMillers);
  expect(millers.resources.flour).toBe(plainMillers.resources.flour * 1.02);
});

test("milestones: fixed ticks partition identically and baking retains detached progress", () => {
  const one = newGame(28);
  one.jobs.miller = 1;
  one.milestones.counts.feeds = 49;
  feed(one, 1000);
  const split = structuredClone(one);
  step(one, 10, "away");
  for (let i = 0; i < 100; i += 1) step(split, 0.1, "away");
  expect(split).toEqual(one);
  one.fridge.shelf = 11;
  one.fridge.moldHp = encounterStats(one).hp;
  one.bestShelf = 10;
  const baked = bake(one)!.next;
  expect(baked.milestones.counts.feeds).toBe(50);
  expect(baked.milestones.shots).toContain("fifty-feeds");
  baked.milestones.pages.push("the-back-wall");
  expect(one.milestones.pages).not.toContain("the-back-wall");
  for (const key of MILESTONE_COUNTERS) one.milestones.counts[key] = Number.MAX_SAFE_INTEGER;
  recordSuccessfulBake(one);
  one.resources.flour = 0;
  feed(one, 2000);
  expect(one.milestones.counts.feeds).toBe(Number.MAX_SAFE_INTEGER);
  expect(one.milestones.counts.fastBake).toBe(Number.MAX_SAFE_INTEGER);
  const saturatedFight = winningState(10);
  for (const key of ["wins", "noWarm", "stiffWin", "grudgeWin"] as const) saturatedFight.milestones.counts[key] = Number.MAX_SAFE_INTEGER;
  saturatedFight.hydration = 0.5;
  runFridgeTick(saturatedFight);
  expect(saturatedFight.milestones.counts).toEqual({ feeds: 0, wins: Number.MAX_SAFE_INTEGER, noWarm: Number.MAX_SAFE_INTEGER,
    fastBake: 0, stiffWin: Number.MAX_SAFE_INTEGER, grudgeWin: Number.MAX_SAFE_INTEGER });
});

test("save: actual v19 migrates proven feeds only and v20 rejects corrupt milestones", () => {
  // serialise(newGame(19)) at 7dd528f, evaluated with Node type stripping and an isolated VM loader.
  const raw = readFileSync(new URL("./fixtures/save-v19.json", import.meta.url), "utf8");
  const old = JSON.parse(raw);
  expect(old.version).toBe(19);
  expect(deserialise(raw)).toEqual({ ok: true, state: { ...old, version: SAVE_VERSION, milestones: newMilestones(), daily: newDailyFlour(), permanent: { ...old.permanent, festivalStarted: false, festivalMode: false } } });
  old.tallies.devotion = 999;
  const loaded = deserialise(JSON.stringify(old));
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error(loaded.problem);
  expect(loaded.state.milestones.counts).toEqual({ feeds: 999, wins: 0, noWarm: 0, fastBake: 0, stiffWin: 0, grudgeWin: 0 });
  expect(loaded.state.milestones.shots).toEqual([]);
  updateMilestones(loaded.state);
  expect(deserialise(serialise(loaded.state))).toEqual({ ok: true, state: loaded.state });
  for (const invalid of [
    { ...newMilestones(), extra: 0 },
    { ...newMilestones(), counts: { ...newMilestones().counts, feeds: -1 } },
    { ...newMilestones(), counts: { ...newMilestones().counts, feeds: 0.5 } },
    { ...newMilestones(), counts: { ...newMilestones().counts, wins: Number.MAX_SAFE_INTEGER + 1 } },
    { ...newMilestones(), counts: {} },
    { ...newMilestones(), shots: ["unknown"] },
    { ...newMilestones(), shots: ["quick-bake", "quick-bake"] },
    { ...newMilestones(), pages: ["the-hand", "the-hand"] },
    { ...newMilestones(), pages: ["unknown"] },
  ]) expect(deserialise(JSON.stringify({ ...loaded.state, milestones: invalid })).ok).toBe(false);
  expect(deserialise(JSON.stringify({ ...old, milestones: newMilestones() }))).toEqual({ ok: false, problem: "Unknown field milestones" });
});
