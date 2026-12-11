import { expect, test } from "vitest";
import { bake, quoteBake } from "../src/core/bake";
import { mayStartFeast, startFeast } from "../src/core/culture";
import { deserialise, serialise } from "../src/core/save";
import { newGame } from "../src/core/state";
import { observeDailyFlour, claimDailyFlour } from "../src/core/daily";

function ready() {
  const state = newGame(19);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  Object.assign(state.fridge, { shelf: 11, bankedMother: 30 });
  state.bestShelf = 10;
  state.revealed.push("Fridge", "Bake");
  return state;
}

test("bake: preserves pending and activated daily flour", () => {
  const state = ready();
  observeDailyFlour(state, 10);
  const next = bake(state)!.next;
  expect(next.daily).toEqual(state.daily);
  expect(next.daily).not.toBe(state.daily);
  observeDailyFlour(state, 11);
  claimDailyFlour(state, 11);
  const activeNext = bake(state)!.next;
  expect(activeNext.daily).toEqual({ highestDay: 11, pendingDay: null, activatedDay: 11, activatedKind: 10 });
});

test("bake: resets an active Feast and a new batch can earn its own", () => {
  const state = ready();
  state.bestShelf = 20;
  state.fridge.shelf = 21;
  expect(startFeast(state)).toBe(true);
  const next = bake(state)!.next;
  expect(state.feast).toEqual({ used: true, remainingTicks: 600 });
  expect(next.feast).toEqual({ used: false, remainingTicks: 0 });
  expect(mayStartFeast(next)).toBe(false);
  next.fridge.shelf = 21;
  expect(startFeast(next)).toBe(true);
  expect(next.feast).toEqual({ used: true, remainingTicks: 600 });
});

test("bake: needs shelf 10 cleared", () => {
  const state = ready();
  state.bestShelf = 20;
  state.fridge.shelf = 10;
  state.fridge.jar = 10;
  const before = structuredClone(state);
  expect(quoteBake(state)).toBeNull();
  expect(bake(state)).toBeNull();
  expect(state).toEqual(before);
  state.fridge.shelf = 11;
  state.fridge.jar = 1;
  expect(quoteBake(state)).toEqual({ id: 1, kind: "Boule", size: 10, motherClaimed: 30 });
  expect(bake(state)?.next.permanent.bakes).toBe(1);
});

test("bake: keeps the permanent and resets the rest", () => {
  const state = ready();
  state.permanent = {
    ...state.permanent,
    mother: 91, bakes: 2, bakedDoctrines: ["The Acid Creed"],
    loaves: [{ id: 2, kind: "Boule", size: 14, motherClaimed: 52 }],
  };
  state.bestShelf = 20;
  state.revealed.push("Work", "Murmurs", "Build", "Trials", "Chronicle", "Strains", "Crumb Shots");
  state.saveCounter = 12;
  state.lastSeenMs = 60_000;
  state.feedTimes = [59_999];
  state.rng.state = 778;
  state.ticks = 10_000;
  state.carryMicros = 10_000;
  state.flavor = 100;
  state.tallies = { devotion: 30, thought: 15, valour: 25 };
  state.devotionBursts = 9;
  state.doctrine = "Glass Philosophy";
  state.resources = { flour: 400, sugar: 10, rise: 20, tang: 50, murmurs: 30, crackers: 8 };
  state.cells = 15;
  state.housing = 17;
  state.flourCap = 900;
  state.peakFlour = 500;
  state.murmursEver = 200;
  state.jobs.ponderer = 3;
  state.guardTarget = 5;
  state.buildings.Bubble = 4;
  state.hydration = 0.7;
  state.treatises = 2;
  state.fridge.gear["Crust Shields"] = 2;
  state.fridge.squad = { guards: 5, attack: 5, maxHp: 60, hp: 17 };
  state.minute.raisin.pending = true;
  state.minute.raisin.rng.state = 123456;
  const before = structuredClone(state);
  const result = bake(state)!;
  expect(state).toEqual(before);
  const { next, loaf } = result;
  expect(loaf).toEqual({ id: 3, kind: "Boule", size: 10, motherClaimed: 33 });
  expect(next).toEqual({
    ...newGame(778), saveCounter: 12, lastSeenMs: 60_000, feedTimes: [59_999], bestShelf: 20,
    milestones: {
      counts: { feeds: 0, wins: 0, noWarm: 0, fastBake: 0, stiffWin: 0, grudgeWin: 0 },
      shots: ["first-bake", "first-mother"],
      pages: ["first-shelf", "the-fifth", "the-tenth", "the-twentieth", "first-ponderer", "first-oven", "mother"],
    },
    minute: { ...before.minute, splits: {}, bestSplits: {}, highRate: 0, highRateTick: 0, bestRate: 1.98 },
    trialRecords: { Main: { splits: {}, rate: 1.98 } },
    revealed: ["Jar", "Settings", "Trials", "Strains", "Chronicle", "Crumb Shots", "Heritage", "Bakery"],
    permanent: { ...before.permanent, mother: 124, bakes: 3, loaves: [before.permanent.loaves[0], loaf], bakedDoctrines: ["The Acid Creed", "Glass Philosophy"] },
  });
  expect(next.minute.raisin).toMatchObject({ pending: true, remainingTicks: 0, rng: { state: 123456 } });
  expect(deserialise(serialise(next))).toEqual({ ok: true, state: next });
  expect(bake(next)).toBeNull();
  expect(next.permanent.loaves[0]).not.toBe(state.permanent.loaves[0]);
});

test("bake: resets an unclaimed raisin timer without changing its stream or count", () => {
  const state = ready();
  state.minute.raisin = { rng: { state: 54 }, remainingTicks: 12, carryMicros: 99_000, pending: false };
  state.minute.raisinsCaught = 7;
  const next = bake(state)!.next;
  expect(next.minute.raisin).toEqual({ rng: { state: 54 }, remainingTicks: 0, carryMicros: 0, pending: false });
  expect(next.minute.raisinsCaught).toBe(7);
});

test("bake: claimed Mother includes the Flavor bonus", () => {
  const state = ready();
  expect(quoteBake(state)?.motherClaimed).toBe(30);
  state.flavor = 250;
  expect(quoteBake(state)?.motherClaimed).toBe(37.5);
  state.flavor = 10_000;
  expect(bake(state)?.loaf.motherClaimed).toBe(60);
  state.fridge.bankedMother = 1e300;
  state.permanent.mother = 1e300;
  expect(bake(state)?.loaf.motherClaimed).toBe(1e300);
  expect(bake(state)?.next.permanent.mother).toBe(1e300);
});

test("bake: a full rack sells the oldest smallest loaf and refunds its claim", () => {
  const state = ready();
  state.bestShelf = 14;
  state.permanent.bakes = 300;
  state.permanent.loaves = Array.from({ length: 300 }, (_, index) => ({
    id: index + 1, kind: "Boule", size: index > 1 ? 14 : 10, motherClaimed: 40,
  }));
  const { next, sale } = bake(state)!;
  expect(sale).toEqual({ loaf: state.permanent.loaves[0], refund: 4 });
  expect(next.permanent.mother).toBe(34);
  expect(next.permanent.loaves).toHaveLength(300);
  expect(next.permanent.loaves.at(0)?.id).toBe(2);
  expect(next.permanent.loaves.at(-1)?.id).toBe(301);
  state.permanent.loaves[0]!.size = 14;
  state.permanent.loaves[1]!.size = 14;
  const smallest = bake(state)!;
  expect(smallest.sale?.loaf.id).toBe(301);
  expect(smallest.next.permanent.loaves.at(-1)?.id).toBe(300);
});
