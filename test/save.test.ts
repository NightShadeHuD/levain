import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { feed, setHydration } from "../src/core/actions";
import { buy } from "../src/core/buildings";
import { SAVE_MAX_BYTES, SAVE_VERSION } from "../src/core/data";
import { nextFloat } from "../src/core/rng";
import { updateReveal } from "../src/core/reveal";
import { deserialise, exportText, importText, serialise } from "../src/core/save";
import { newGame } from "../src/core/state";
import { step } from "../src/core/step";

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
  for (let time = 30000; time < 30007; time += 1) feed(expected, time);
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
  expect(deserialise('{"version":0}')).toEqual({ ok: false, problem: "version must be positive" });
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
