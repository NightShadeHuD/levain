import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { feed, setHydration } from "../src/core/actions";
import { buy } from "../src/core/buildings";
import { RAISIN_RNG_SALT, SAVE_MAX_BYTES, SAVE_VERSION } from "../src/core/data";
import { encounterStats, moldStats } from "../src/core/fridge";
import { nextFloat } from "../src/core/rng";
import { updateReveal } from "../src/core/reveal";
import { deserialise, exportText, importText, serialise } from "../src/core/save";
import { newGame, newPermanentProgress } from "../src/core/state";
import { step } from "../src/core/step";
import { discoverStrain, moveStrain } from "../src/core/strains";

function expectedMinute(rngState: number) {
  return {
    raisin: { rng: { state: rngState }, remainingTicks: 0, carryMicros: 0, pending: false },
    boost: null, raisinsCaught: 0, splits: {}, bestSplits: {}, highRate: 0, highRateTick: 0, bestRate: 0,
  };
}

test("save: version 12 keeps Heritage and starts an empty strain inventory", () => {
  const v12 = readFileSync(new URL("./fixtures/save-v12.json", import.meta.url), "utf8");
  const migrated = deserialise(v12);
  const old = JSON.parse(v12);
  expect(migrated).toEqual({
    ok: true, state: { ...old, version: SAVE_VERSION, fridge: { ...old.fridge, foray: null, monarchResult: null },
      permanent: { ...newPermanentProgress(), ...old.permanent }, minute: expectedMinute(10 ^ RAISIN_RNG_SALT) },
  });
  if (!migrated.ok) throw new Error(migrated.problem);
  expect(deserialise(serialise(migrated.state))).toEqual(migrated);
});

test("save: strain inventories and grudge HP round trip and reject corrupt fields", () => {
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.fridge.shelf = 5;
  state.fridge.jar = 10;
  state.bestShelf = 4;
  state.permanent.monarchGrudges[0] = true;
  state.fridge.moldHp = encounterStats(state).hp;
  expect(state.fridge.moldHp).toBeGreaterThan(moldStats(5, 10).hp);
  const first = discoverStrain(state, 5)!.strain;
  const second = discoverStrain(state, 10)!.strain;
  state.permanent.heritage.Lineage = 1;
  expect(moveStrain(state, first.id, "keepsake")).toBe(true);
  expect(moveStrain(state, second.id, "active")).toBe(true);
  expect(deserialise(serialise(state))).toEqual({ ok: true, state });
  const corruptions = [
    [{ strainShelf: [first] }, /duplicate strain ID/],
    [{ nextStrainId: second.id }, /strain ID/],
    [{ activeStrains: [{ ...second, bonuses: second.bonuses.map(bonus => ({ ...bonus, percent: 26 })) }] }, /tier range/],
    [{ keepsakeStrains: [first, second] }, /slot count/],
    [{ monarchGrudges: [true] }, /Invalid Monarch grudges/],
  ] as const;
  for (const [change, problem] of corruptions) {
    expect(deserialise(JSON.stringify({ ...state, permanent: { ...state.permanent, ...change } })))
      .toMatchObject({ ok: false, problem: expect.stringMatching(problem) });
  }
});

test("save: round trip gives an identical state", () => {
  const state = newGame(203);
  state.saveCounter = 9;
  state.lastSeenMs = 7000;
  state.research.push("Diastase", "Fermentation", "Autolyse", "Symbiosis", "Acid Wall", "Hydration");
  expect(setHydration(state, 1.2)).toBe(true);
  state.jobs.miller = 3;
  state.jobs.enzymer = 1;
  state.guardTarget = 20;
  state.resources.tang = 5.25;
  state.resources.rise = 30;
  expect(buy(state, "Pantry")).toBe(true);
  step(state, 0.15);
  feed(state, 6000);
  nextFloat(state.rng);
  const json = serialise(state);
  const encoded = exportText(state);
  expect(deserialise(json)).toEqual({ ok: true, state });
  expect(importText(`  \n${encoded}\n `)).toEqual({ ok: true, state });
  expect(importText(`  \n${json}\n `)).toEqual({ ok: true, state });
  const restored = importText(encoded);
  if (!restored.ok) throw new Error(restored.problem);
  expect(restored.state).not.toBe(state);
  expect(nextFloat(restored.state.rng)).toBe(nextFloat(state.rng));
});

test("save: a Foray round trips and requires Cartography", () => {
  const state = newGame(34);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Scoring", "Cartography");
  state.guardTarget = 2;
  state.bestShelf = 1;
  state.fridge.shelf = 2;
  state.fridge.squad = { guards: 2, attack: 2, maxHp: 20, hp: 15 };
  state.fridge.foray = { shelf: 1, jar: 2, moldHp: moldStats(1, 2).hp - 1 };
  state.fridge.monarchResult = { index: 0, outcome: "won" };
  expect(deserialise(serialise(state))).toEqual({ ok: true, state });
  const invalid = structuredClone(state);
  invalid.research = invalid.research.filter(name => name !== "Cartography");
  expect(deserialise(JSON.stringify(invalid))).toMatchObject({ ok: false, problem: "Foray requires Cartography research" });
});

test("save: a bad import changes nothing and names the problem", () => {
  const active = newGame(8);
  const before = structuredClone(active);
  const json = serialise(active);
  const cases = [
    ["", /empty/], ["this is not a save", /JSON or base64/], ["{broken", /not JSON/],
    [json.replace('"flour":0,', ""), /Missing field resources\.flour/],
    ...["-1", '"NaN"', "1e999", "2e300", "-0"].map(value => [json.replace('"flour":0', `"flour":${value}`), /resources\.flour/] as const),
  ] as const;
  for (const [text, problem] of cases) {
    expect(importText(text)).toMatchObject({ ok: false, problem: expect.stringMatching(problem) });
    expect(active).toEqual(before);
  }
});

test("save: every old version migrates", () => {
  const fixture = readFileSync(new URL("./fixtures/save-v1.json", import.meta.url), "utf8");
  const expected = newGame(1);
  step(expected, 30);
  expected.minute = expectedMinute(1 ^ RAISIN_RNG_SALT);
  for (let time = 30000; time < 30007; time += 1) feed(expected, time);
  expected.devotionBursts = 7;
  expect(deserialise(fixture)).toEqual({ ok: true, state: expected });
  const v2 = readFileSync(new URL("./fixtures/save-v2.json", import.meta.url), "utf8");
  const priorJobs = newGame(2);
  priorJobs.saveCounter = 4;
  priorJobs.lastSeenMs = 25000;
  priorJobs.ticks = 250;
  priorJobs.carryMicros = 50000;
  priorJobs.resources.flour = 20;
  priorJobs.peakFlour = 20;
  priorJobs.jobs.miller = 2;
  priorJobs.jobs.ponderer = 1;
  expect(deserialise(v2)).toEqual({ ok: true, state: priorJobs });
  const v3 = readFileSync(new URL("./fixtures/save-v3.json", import.meta.url), "utf8");
  const priorBuildings = newGame(3);
  priorBuildings.research.push("Diastase", "Fermentation");
  priorBuildings.resources.rise = 30;
  expect(buy(priorBuildings, "Pantry")).toBe(true);
  updateReveal(priorBuildings);
  expect(deserialise(v3)).toEqual({ ok: true, state: priorBuildings });
  const v4 = readFileSync(new URL("./fixtures/save-v4.json", import.meta.url), "utf8");
  const priorHydration = newGame(4);
  priorHydration.research.push("Diastase", "Fermentation", "Hydration");
  expect(setHydration(priorHydration, 0.8)).toBe(true);
  updateReveal(priorHydration);
  expect(deserialise(v4)).toEqual({ ok: true, state: priorHydration });
  const v5 = readFileSync(new URL("./fixtures/save-v5.json", import.meta.url), "utf8");
  const priorReveal = newGame(5);
  priorReveal.research.push("Diastase", "Fermentation");
  priorReveal.resources.flour = 25;
  priorReveal.resources.murmurs = 1;
  priorReveal.peakFlour = 25;
  priorReveal.murmursEver = 1;
  priorReveal.revealed.push("Work", "Murmurs", "Build");
  expect(deserialise(v5)).toEqual({ ok: true, state: priorReveal });
  const v6 = readFileSync(new URL("./fixtures/save-v6.json", import.meta.url), "utf8");
  const priorSquad = newGame(6);
  priorSquad.saveCounter = 4;
  priorSquad.lastSeenMs = 1234000;
  priorSquad.ticks = 123;
  priorSquad.carryMicros = 20000;
  priorSquad.resources.flour = 25;
  priorSquad.resources.murmurs = 1;
  priorSquad.peakFlour = 25;
  priorSquad.murmursEver = 1;
  priorSquad.revealed.push("Work", "Murmurs", "Build", "Fridge");
  priorSquad.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  priorSquad.jobs.miller = 2;
  priorSquad.guardTarget = 6;
  expect(deserialise(v6)).toEqual({ ok: true, state: priorSquad });
  expect(deserialise('{"version":0}')).toEqual({ ok: false, problem: "version must be positive" });
});

test("save: an active fight resumes with the same damage and guard count", () => {
  const state = newGame(3);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.guardTarget = 6;
  state.resources.tang = 10;
  step(state, 14);
  expect(state.fridge.losses).toBe(1);
  expect(state.fridge.squad).toEqual({ guards: 6, attack: 6, maxHp: 60, hp: 38 });
  expect(state.fridge.moldHp).toBeCloseTo(575.4, 10);
  const loaded = deserialise(serialise(state));
  expect(loaded).toEqual({ ok: true, state });
  if (!loaded.ok) throw new Error(loaded.problem);
  step(state, 2.02);
  step(loaded.state, 0.57);
  step(loaded.state, 1.45);
  expect(loaded.state).toEqual(state);
  expect(state.fridge.squad).toBeNull();
  expect(state.fridge.restTicks).toBe(99);
  expect(state.cells).toBe(4);
});

test("save: invalid combat state is refused", () => {
  const state = newGame(3);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  const { fridge } = state;
  const cases = [
    [{ shelf: 2001 }, /fridge shelf/],
    [{ jar: 0 }, /fridge jar/],
    [{ moldHp: 601 }, /starting HP/],
    [{ moldHp: 0 }, /final cleared mold/],
    [{ squad: { guards: 11, attack: 11, maxHp: 110, hp: 110 } }, /assignments exceed cells/],
    [{ squad: { guards: 1, attack: 1, maxHp: 10, hp: 11 } }, /active squad HP/],
    [{ squad: { guards: 1, attack: 1, maxHp: 10, hp: 10, extra: 0 } }, /Unknown field fridge.squad.extra/],
    [{ gear: { "Acid Spears": 0.5, "Crust Shields": 0 } }, /safe integer/],
    [{ losses: 3, lastLoss: null }, /squad morale/],
    [{ overrideUsed: "true" }, /must be a boolean/],
  ] as const;
  for (const [badFields, problem] of cases) {
    expect(deserialise(JSON.stringify({ ...state, fridge: { ...fridge, ...badFields } })))
      .toMatchObject({ ok: false, problem: expect.stringMatching(problem) });
  }
  const noResearch = { ...state, research: [], fridge: { ...fridge, moldHp: 599 } };
  expect(deserialise(JSON.stringify(noResearch))).toMatchObject({ ok: false, problem: "Fridge progress requires Acid Wall research" });
});

test("save: version 7 recovers cleared shelf milestones and base Mother", () => {
  const v7 = readFileSync(new URL("./fixtures/save-v7.json", import.meta.url), "utf8");
  const loaded = deserialise(v7);
  if (!loaded.ok) throw new Error(loaded.problem);
  expect(loaded.state.bestShelf).toBe(7);
  expect(loaded.state.fridge.bankedMother).toBe(13);
  expect(loaded.state.fridge.squad).toEqual({ attack: 226.27, maxHp: 2057, hp: 1650, guards: 170 });
  expect(loaded.state.revealed).toContain("Bake");
  expect(loaded.state.revealed).not.toContain("Trials");
  expect(deserialise(serialise(loaded.state))).toEqual(loaded);
  const corrupt = JSON.parse(v7);
  corrupt.fridge.shelf = Number.MAX_SAFE_INTEGER;
  expect(deserialise(JSON.stringify(corrupt))).toEqual({ ok: false, problem: "Invalid fridge shelf" });
});

test("save: version 8 restores a mature batch doctrine", () => {
  const v8 = readFileSync(new URL("./fixtures/save-v8.json", import.meta.url), "utf8");
  const loaded = deserialise(v8);
  if (!loaded.ok) throw new Error(loaded.problem);
  expect(loaded.state.devotionBursts).toBe(15);
  expect(loaded.state.doctrine).toBe("The Hand Provides");
  loaded.state.tallies.thought = 30;
  expect(deserialise(serialise(loaded.state))).toEqual(loaded);
  expect(deserialise(JSON.stringify({ ...loaded.state, doctrine: null }))).toEqual({ ok: false, problem: "Doctrine does not match batch time" });
});

test("save: version 9 keeps its clock and starts with no Flavor", () => {
  const v9 = readFileSync(new URL("./fixtures/save-v9.json", import.meta.url), "utf8");
  const migrated = deserialise(v9);
  if (!migrated.ok) throw new Error(migrated.problem);
  const old = JSON.parse(v9);
  expect(migrated.state).toEqual({ ...old, version: SAVE_VERSION, flavor: 0,
    fridge: { ...old.fridge, foray: null, monarchResult: null }, permanent: newPermanentProgress(),
    minute: expectedMinute(9 ^ RAISIN_RNG_SALT) });
  expect(deserialise(serialise(migrated.state))).toEqual(migrated);
});

test("save: version 10 keeps a bake-ready batch and starts an empty rack", () => {
  const v10 = readFileSync(new URL("./fixtures/save-v10.json", import.meta.url), "utf8");
  const migrated = deserialise(v10);
  if (!migrated.ok) throw new Error(migrated.problem);
  const old = JSON.parse(v10);
  expect(migrated.state).toEqual({ ...old, version: SAVE_VERSION, fridge: { ...old.fridge, foray: null, monarchResult: null },
    permanent: { ...newPermanentProgress(), hasReturnedFromAway: true }, minute: expectedMinute(10 ^ RAISIN_RNG_SALT) });
  expect(deserialise(serialise(migrated.state))).toEqual(migrated);
});

test("save: invalid lasting bake progress is refused", () => {
  const state = newGame(1);
  const loaf = { id: 1, kind: "Boule", size: 10, motherClaimed: 30 };
  const permanent = { ...newPermanentProgress(), mother: 100, bakes: 2, loaves: [loaf], bakedDoctrines: [] };
  const cases = [
    [{ ...permanent, loaves: [loaf, loaf] }, /loaf ID order/],
    [{ ...permanent, loaves: [{ ...loaf, kind: "Baguette" }] }, /Unknown loaf kind/],
    [{ ...permanent, loaves: [{ ...loaf, size: 9 }] }, /Invalid loaf size/],
    [{ ...permanent, bakedDoctrines: ["The Acid Creed", "The Acid Creed"] }, /Invalid baked doctrines/],
  ] as const;
  for (const [invalid, problem] of cases) {
    expect(deserialise(JSON.stringify({ ...state, permanent: invalid })))
      .toMatchObject({ ok: false, problem: expect.stringMatching(problem) });
  }
});

test("save: version 11 adds Heritage without changing the loaf or Mother", () => {
  const v11 = readFileSync(new URL("./fixtures/save-v11.json", import.meta.url), "utf8");
  const migrated = deserialise(v11);
  if (!migrated.ok) throw new Error(migrated.problem);
  const previous = JSON.parse(v11);
  expect(migrated.state).toEqual({ ...previous, version: SAVE_VERSION, fridge: { ...previous.fridge, foray: null, monarchResult: null },
    permanent: { ...newPermanentProgress(), ...previous.permanent, hasReturnedFromAway: true },
    minute: expectedMinute(10 ^ RAISIN_RNG_SALT) });
  migrated.state.permanent.heritage.Memory = 2;
  expect(deserialise(serialise(migrated.state))).toEqual(migrated);
  migrated.state.permanent.heritage.Memory = 11;
  expect(deserialise(JSON.stringify(migrated.state))).toEqual({ ok: false, problem: "Memory exceeds its level limit" });
});

test("save: a newer version is refused", () => {
  const active = newGame(8);
  const newer = { ...active, version: SAVE_VERSION + 1, futureField: true };
  const before = structuredClone(active);
  expect(importText(JSON.stringify(newer))).toEqual({
    ok: false,
    problem: `Made by a newer version of Levain (${SAVE_VERSION + 1}); this is version ${SAVE_VERSION}`,
  });
  expect(active).toEqual(before);
});

test("save: version 14 adds the isolated minute stream", () => {
  const v14 = readFileSync(new URL("./fixtures/save-v14.json", import.meta.url), "utf8");
  const old = JSON.parse(v14);
  expect(deserialise(v14)).toEqual({
    ok: true, state: { ...old, version: SAVE_VERSION, minute: expectedMinute(10 ^ RAISIN_RNG_SALT) },
  });
});

test("save: minute timers and fifth-shelf splits reject invalid fields", () => {
  const state = newGame(4);
  const invalid = [
    [{ ...state.minute, raisin: { ...state.minute.raisin, pending: true, remainingTicks: 1 } }, /Invalid raisin timer/],
    [{ ...state.minute, raisin: { ...state.minute.raisin, carryMicros: 100_000 } }, /Invalid raisin timer/],
    [{ ...state.minute, boost: { job: "miller", ticks: 301 } }, /Invalid raisin job boost/],
    [{ ...state.minute, splits: { 4: 1 } }, /Invalid split shelf/],
    [{ ...state.minute, highRateTick: 1 }, /Invalid bake peak time/],
  ] as const;
  for (const [minute, problem] of invalid) {
    expect(deserialise(JSON.stringify({ ...state, minute })))
      .toMatchObject({ ok: false, problem: expect.stringMatching(problem) });
  }
});

test("save: split records stay within their frontier and order", () => {
  const state = newGame(15);
  state.ticks = 10;
  state.fridge.shelf = 6;
  state.bestShelf = 5;
  const bad = [
    [{ splits: { 10: 1 } }, /Invalid split shelf/],
    [{ bestSplits: { 10: 1 } }, /Invalid split shelf/],
  ] as const;
  for (const [change, problem] of bad) {
    expect(deserialise(JSON.stringify({ ...state, minute: { ...state.minute, ...change } })))
      .toMatchObject({ ok: false, problem: expect.stringMatching(problem) });
  }
  const ordered = structuredClone(state);
  ordered.fridge.shelf = 11;
  ordered.bestShelf = 10;
  expect(deserialise(JSON.stringify({ ...ordered,
    minute: { ...ordered.minute, splits: { 5: 4, 10: 3 } } })))
    .toMatchObject({ ok: false, problem: expect.stringMatching(/ordered by shelf/) });
  expect(deserialise(JSON.stringify({ ...ordered,
    minute: { ...ordered.minute, splits: { 5: 4, 10: 4 } } })))
    .toMatchObject({ ok: false, problem: expect.stringMatching(/ordered by shelf/) });
  state.bestShelf = 20;
  state.fridge.shelf = 1;
  state.minute.bestSplits = { 5: 100, 20: 2_000 };
  expect(deserialise(serialise(state))).toEqual({ ok: true, state });
});

test("save: invalid types and inconsistent fields are refused", () => {
  const original = newGame(8);
  const cases = [
    [[], /object/], [null, /object/], [{}, /version/],
    [{ ...original, version: 1.5 }, /version/],
    [{ ...original, saveCounter: 2 ** 53 }, /saveCounter/],
    [{ ...original, lastSeenMs: -1 }, /lastSeenMs/],
    [{ ...original, rng: { state: 2 ** 32 } }, /rng\.state/],
    [{ ...original, carryMicros: 100000 }, /carry/],
    [{ ...original, cells: 11 }, /cells exceed housing/],
    [{ ...original, resources: { ...original.resources, sugar: 501 } }, /flourCap/],
    [{ ...original, feedTimes: [100, 99] }, /Feed timestamps/],
    [{ ...original, research: ["Diastase", "Diastase"] }, /Duplicate research name/],
    [{ ...original, revealed: [...original.revealed, "Jar"] }, /duplicate tab/],
    [{ ...original, unexpectedRoot: true }, /Unknown field unexpectedRoot/],
    [{ ...original, feedTimes: [100, 1100] }, /less than one second/],
    [{ ...original, jobs: { ...original.jobs, ponderer: 11 } }, /assignments exceed cells/],
    [{ ...original, jobs: { ...original.jobs, sourer: 1 } }, /jobs\.sourer requires Symbiosis/],
    [{ ...original, guardTarget: 1 }, /guardTarget requires Acid Wall/],
    [{ ...original, hydration: 0.73 }, /Invalid hydration setting/],
    [{ ...original, hydration: 1.2 }, /hydration requires Hydration research/],
    [{ ...original, treatises: 1 }, /Treatises require every research item/],
    [{ ...original, revealed: ["Jar", "Other"] }, /unknown tab/],
    [{ ...original, research: ["Autolyse", "Autolyse"] }, /Duplicate research name/],
    [{ ...original, research: ["Autolyse"] }, /Autolyse requires Fermentation/],
    [{ ...original, unexpected: true }, /Unknown field unexpected/],
  ] as const;
  for (const [value, problem] of cases) {
    expect(deserialise(JSON.stringify(value))).toMatchObject({ ok: false, problem: expect.stringMatching(problem) });
  }
  expect(() => serialise({ ...original, cells: Infinity })).toThrow(/cells/);
});

test("save: import checks byte and UTF-8 bounds before replacing state", () => {
  expect(importText(" ".repeat(SAVE_MAX_BYTES * 2))).toMatchObject({ ok: false, problem: expect.stringMatching(/size limit/) });
  expect(importText(btoa("A".repeat(SAVE_MAX_BYTES + 1)))).toMatchObject({ ok: false, problem: expect.stringMatching(/size limit/) });
  expect(deserialise(`"${"é".repeat(SAVE_MAX_BYTES / 2)}"`)).toMatchObject({ ok: false, problem: expect.stringMatching(/size limit/) });
  expect(importText(btoa("\xc3\x28"))).toMatchObject({ ok: false, problem: expect.stringMatching(/utf-8/i) });
  const json = JSON.stringify({ ...newGame(4), research: ["Épeautre"] });
  const encoded = btoa(Array.from(new TextEncoder().encode(json), byte => String.fromCharCode(byte)).join(""));
  expect(importText(encoded)).toEqual({ ok: false, problem: 'Unknown research name: "Épeautre"' });
});
