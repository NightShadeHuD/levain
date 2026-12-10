import { Window } from "happy-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { exportText, importText } from "../src/core/save";
import { newGame } from "../src/core/state";
import { discoverStrain } from "../src/core/strains";
import { activeClock } from "../src/ui/clock";
import { mountGame } from "../src/ui/view";

let browser: Window;

beforeEach(() => {
  browser = new Window({ url: "http://127.0.0.1/" });
  vi.stubGlobal("window", browser);
  vi.stubGlobal("document", browser.document);
  vi.stubGlobal("HTMLElement", browser.HTMLElement);
  vi.stubGlobal("HTMLCanvasElement", browser.HTMLCanvasElement);
  vi.stubGlobal("Event", browser.Event);
  vi.stubGlobal("KeyboardEvent", browser.KeyboardEvent);
  vi.stubGlobal("getComputedStyle", browser.getComputedStyle.bind(browser));
  vi.stubGlobal("matchMedia", browser.matchMedia.bind(browser));
  vi.stubGlobal("localStorage", browser.localStorage);
});

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await browser.close();
});

function root() {
  const main = document.createElement("main");
  document.body.append(main);
  return main;
}

function control(container: HTMLElement, name: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll("button")).find(item => item.textContent === name);
  if (!button) throw new Error(`Button not found: ${name}`);
  return button;
}

test("ui: every unlocked tab renders", () => {
  const app = root();
  const state = newGame(1);
  state.revealed = ["Jar", "Settings", "Work", "Build", "Murmurs", "Fridge", "Chronicle"];
  mountGame(app, { state, now: () => 1000 });
  const expected = ["Jar", "Work", "Build", "Murmurs", "Fridge", "Chronicle", "Settings"];
  expect(Array.from(app.querySelectorAll('[role="tab"]'), tab => tab.textContent)).toEqual(expected);
  for (const name of expected) {
    control(app, name).click();
    expect(control(app, name).getAttribute("aria-selected")).toBe("true");
    expect(app.querySelector("h2")?.textContent).toBe(name === "Jar" ? "The starter" : name);
    expect(app.querySelector('[role="tabpanel"]')?.getAttribute("aria-labelledby")).toBe(`tab-${name}`);
  }
  control(app, "Settings").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  expect(document.activeElement).toBe(control(app, "Jar"));
});

test("ui: can play the opening batch using browser controls", () => {
  const app = root();
  const state = newGame(2);
  const game = mountGame(app, { state, now: () => 1000 });
  expect(app.querySelector('#tab-Work')).toBeNull();
  for (let click = 0; click < 5; click += 1) control(app, "Feed the jar").click();
  expect(state.resources.flour).toBe(25);
  expect(app.textContent).toContain("The cells call you the Hand.");
  control(app, "Work").click();
  const input = app.querySelector<HTMLInputElement>("#job-ponderer")!;
  input.focus();
  input.value = "10";
  game.advance(0.1);
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe("10");
  control(app, "Assign Ponderer").click();
  expect(state.jobs.ponderer).toBe(10);
  game.advance(41);
  control(app, "Murmurs").click();
  control(app, "Diastase").click();
  control(app, "Fermentation").click();
  expect(state.research).toEqual(["Diastase", "Fermentation"]);
  control(app, "Build").click();
  expect(control(app, "Buy Bubble").disabled).toBe(true);
  state.resources.rise = 10;
  game.advance(0);
  control(app, "Buy Bubble").click();
  expect(state.buildings.Bubble).toBe(1);
  expect(state.housing).toBe(15);
});

test("ui: Jar tracks the next goal and a raisin claim", () => {
  const app = root();
  const state = newGame(15);
  state.jobs.miller = 1;
  const game = mountGame(app, { state, now: () => 1000 });
  const goal = app.querySelector<HTMLOutputElement>("#jar-goal")!;
  expect(goal.textContent).toBe("0 of 25 flour to open Work");
  expect(goal.title).toBe("Work: 0 of 25 flour");
  expect(goal.getAttribute("aria-describedby")).toBe("jar-goal-exact");
  expect(app.querySelector("#jar-goal-exact")?.textContent).toBe("Work: 0 of 25 flour");
  goal.focus();
  expect(document.activeElement).toBe(goal);

  state.peakFlour = 25;
  state.murmursEver = 0.5;
  state.revealed.push("Work");
  state.minute.raisin.pending = true;
  state.minute.raisin.rng.state = 0;
  game.advance(0);
  expect(goal.textContent).toBe("Murmurs: 0.5 of 1 murmurs");
  expect(goal.title).toBe("Murmurs: 0.5 of 1 murmurs");

  const claim = control(app, "Claim raisin");
  expect(claim.hidden).toBe(false);
  claim.focus();
  claim.click();
  expect(state.minute.raisin.pending).toBe(false);
  expect(state.minute.raisinsCaught).toBe(1);
  expect(app.querySelector('[role="status"]')?.textContent).toBe("The raisin boosted Miller for 30 seconds.");
  expect(claim.hidden).toBe(true);
  expect(document.activeElement).toBe(control(app, "Feed the jar"));

  const blocked = newGame(16);
  blocked.minute.raisin.pending = true;
  const blockedApp = root();
  mountGame(blockedApp, { state: blocked, now: () => 1000 });
  control(blockedApp, "Claim raisin").click();
  expect(blocked.minute.raisin.pending).toBe(true);
  expect(control(blockedApp, "Claim raisin").hidden).toBe(false);
  expect(blockedApp.querySelector('[role="status"]')?.textContent)
    .toBe("No reward can help right now. Assign cells to a producing job, or unlock Acid Wall and set a guard target for gear.");
});

test("ui: Fridge names the latest split with exact, directional timing", () => {
  const app = root();
  const state = newGame(17);
  state.revealed.push("Fridge");
  state.ticks = 100;
  state.minute.splits[5] = 99;
  state.minute.bestSplits[5] = 100;
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Fridge").click();
  const split = app.querySelector<HTMLElement>(".batch-split")!;
  const splitReading = split.querySelector<HTMLOutputElement>(".reading")!;
  expect(splitReading.textContent).toBe("Shelf 5: 0:00.1 ahead of your best.");
  expect(split.classList.contains("split-ahead")).toBe(true);
  expect(splitReading.title).toBe("Current: 99 ticks (9.9 s). Best: 100 ticks (10 s).");
  expect(splitReading.getAttribute("aria-describedby")).toBe("fridge-split-exact");
  expect(app.querySelector("#fridge-split-exact")?.textContent).toBe("Current: 99 ticks (9.9 s). Best: 100 ticks (10 s).");
  expect(splitReading.textContent).toContain("ahead");
  splitReading.focus();
  expect(document.activeElement).toBe(splitReading);

  state.minute.splits[10] = 600;
  state.minute.bestSplits[10] = 599;
  state.ticks = 600;
  game.advance(0);
  expect(splitReading.textContent).toBe("Shelf 10: 0:00.1 behind your best.");
  expect(split.classList.contains("split-behind")).toBe(true);
  expect(splitReading.title).toBe("Current: 600 ticks (60 s). Best: 599 ticks (59.9 s).");
  expect(splitReading.textContent).toContain("behind");

  state.minute.splits[15] = 603;
  state.minute.bestSplits[15] = 600;
  state.ticks = 603;
  game.advance(0);
  expect(splitReading.textContent).toBe("Shelf 15: 0:00.3 behind your best.");
  expect(splitReading.title).toBe("Current: 603 ticks (60.3 s). Best: 600 ticks (60 s).");
});

test("ui: Bake shows exact current and best Mother rates only with a quote", () => {
  const app = root();
  const state = newGame(18);
  state.revealed.push("Bake");
  state.fridge.shelf = 11;
  state.fridge.bankedMother = 42;
  state.ticks = 600;
  state.minute.highRate = 42;
  state.minute.highRateTick = 600;
  state.minute.bestRate = 48;
  state.ticks = 3600;
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Bake").click();
  const advisor = app.querySelector<HTMLElement>(".bake-advisor")!;
  const advisorReading = advisor.querySelector<HTMLOutputElement>(".reading")!;
  expect(advisorReading.textContent).toBe("Current: 7 Mother/min · Best batch: 48 Mother/min. The dough has peaked.");
  expect(advisorReading.title).toBe("Current: 7 Mother/min. Best batch: 48 Mother/min. The dough has peaked.");
  expect(advisorReading.getAttribute("aria-describedby")).toBe("bake-advisor-exact");
  expect(app.querySelector("#bake-advisor-exact")?.textContent).toBe("Current: 7 Mother/min. Best batch: 48 Mother/min. The dough has peaked.");
  advisorReading.focus();
  expect(document.activeElement).toBe(advisorReading);

  state.fridge.shelf = 1;
  game.advance(0);
  expect(app.querySelector(".bake-advisor")).toBeNull();
});

test("ui: save transfer keeps progress on error and opens valid text", () => {
  const app = root();
  const initial = newGame(1);
  const other = newGame(7);
  const storedAppearance = vi.fn();
  mountGame(app, { state: initial, now: () => 1000, saveAppearance: storedAppearance });
  control(app, "Settings").click();
  const field = app.querySelector("textarea")!;
  field.value = "broken";
  control(app, "Import save").click();
  expect(app.querySelector('[role="status"]')?.textContent).toContain("Save could not be opened");
  control(app, "Export save").click();
  expect(importText(field.value)).toEqual({ ok: true, state: initial });
  field.value = exportText(other);
  control(app, "Import save").click();
  expect(app.querySelector('[role="status"]')?.textContent).toBe("Save opened.");
  control(app, "Export save").click();
  expect(importText(field.value)).toEqual({ ok: true, state: other });
  const appearance = app.querySelector("select")!;
  appearance.value = "dark";
  appearance.dispatchEvent(new Event("change"));
  expect(app.dataset.theme).toBe("dark");
  expect(storedAppearance).toHaveBeenCalledWith("dark");
});

test("ui: the active clock leaves hidden and long gaps for the away rules", () => {
  let time = 0;
  let hidden = false;
  const advance = vi.fn();
  const clock = activeClock(() => time, () => hidden, advance);
  time = 100;
  clock.tick();
  hidden = true;
  time = 200;
  clock.tick();
  hidden = false;
  time = 60200;
  clock.tick();
  time = 60500;
  clock.reset();
  time = 60600;
  clock.tick();
  expect(advance.mock.calls).toEqual([[0.1], [0.1]]);
});

test("away: only a visible long clock tick asks for a return", () => {
  let time = 0;
  let hidden = false;
  const active = vi.fn();
  const resume = vi.fn();
  const clock = activeClock(() => time, () => hidden, active, resume);
  time = 59_999;
  clock.tick();
  expect(active.mock.calls).toEqual([[59.999]]);
  expect(resume).not.toHaveBeenCalled();
  time += 60_000;
  clock.tick();
  expect(resume).toHaveBeenCalledTimes(1);
  hidden = true;
  time += 60_000;
  clock.tick();
  expect(resume).toHaveBeenCalledTimes(1);
  expect(active).toHaveBeenCalledTimes(1);
});

test("ui: the jar draws from theme roles and falls back without a canvas", () => {
  const brush = { fillStyle: "", imageSmoothingEnabled: true, fillRect: vi.fn() };
  const context = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(brush as unknown as CanvasRenderingContext2D);
  const app = root();
  mountGame(app, { state: newGame(1), now: () => 1000 });
  const canvas = app.querySelector("canvas")!;
  expect([canvas.width, canvas.height, canvas.getAttribute("aria-hidden")]).toEqual([192, 256, "true"]);
  expect(brush.imageSmoothingEnabled).toBe(false);
  expect(brush.fillRect).toHaveBeenCalledWith(0, 0, 192, 256);
  context.mockReturnValue(null);
  const fallback = root();
  mountGame(fallback, { state: newGame(2), now: () => 1000 });
  expect(fallback.querySelector("canvas")?.hidden).toBe(true);
  expect(fallback.textContent).toContain("The jar picture is unavailable");
  expect(control(fallback, "Feed the jar").disabled).toBe(false);
});

test("ui: the browser entry point mounts the starter game", async () => {
  vi.useFakeTimers();
  vi.resetModules();
  const app = root();
  app.id = "app";
  await import("../src/main");
  expect(app.dataset.theme).toBe("system");
  expect(app.querySelector("h1")?.textContent).toBe("Levain");
  control(app, "Feed the jar").click();
  expect(app.querySelector('[role="status"]')?.textContent).toBe("Added 5 flour.");
});

test("ui: the browser restores appearance and supplies real Feed time", async () => {
  vi.useFakeTimers();
  vi.resetModules();
  vi.spyOn(performance, "now").mockReturnValue(321);
  localStorage.setItem("levain.appearance", "dark");
  const app = root();
  app.id = "app";
  await import("../src/main");
  expect(app.dataset.theme).toBe("dark");
  control(app, "Feed the jar").click();
  control(app, "Settings").click();
  control(app, "Export save").click();
  const saved = importText(app.querySelector("textarea")!.value);
  if (!saved.ok) throw new Error(saved.problem);
  expect(saved.state.feedTimes).toEqual([Math.floor(performance.timeOrigin + 321)]);
});

test("save: the browser autosaves and shows when a backup is due", async () => {
  vi.useFakeTimers();
  vi.resetModules();
  const now = 1_800_000_000_000;
  vi.setSystemTime(now - 30_000);
  const backupTime = now - 7 * 24 * 60 * 60 * 1000;
  localStorage.setItem("levain.lastExport", String(backupTime));
  const request = vi.fn(async (_name, _options, run) => run({ name: "levain.writer", mode: "exclusive" }));
  Object.defineProperty(browser.navigator, "locks", { value: { request } });
  vi.stubGlobal("BroadcastChannel", class { addEventListener() {} });
  const app = root();
  app.id = "app";
  await import("../src/main");
  expect(app.dataset.access).toBe("writer");
  control(app, "Feed the jar").click();
  await vi.advanceTimersByTimeAsync(29_999);
  expect(localStorage.getItem("levain.save")).toBeNull();
  await vi.advanceTimersByTimeAsync(1);
  expect(JSON.parse(localStorage.getItem("levain.save")!)).toMatchObject({
    saveCounter: 1, lastSeenMs: now, resources: { flour: 5 },
  });
  control(app, "Settings").click();
  expect(app.textContent).toContain(`Last export: ${new Date(backupTime).toLocaleDateString()}. Export a backup this week.`);
  control(app, "Export save").click();
  expect(localStorage.getItem("levain.lastExport")).toBe(String(now));
  expect(app.textContent).not.toContain("Export a backup this week.");
  window.dispatchEvent(new Event("pagehide"));
  expect(JSON.parse(localStorage.getItem("levain.save")!).saveCounter).toBe(2);
});

test("away: a hidden writer credits a return once across reload", async () => {
  vi.useFakeTimers();
  vi.resetModules();
  const start = 1_800_000_000_000;
  vi.setSystemTime(start);
  let hidden = false;
  Object.defineProperty(browser.document, "hidden", { get: () => hidden });
  const request = vi.fn(async (_name, _options, run) => run({ name: "levain.writer", mode: "exclusive" }));
  Object.defineProperty(browser.navigator, "locks", { value: { request } });
  vi.stubGlobal("BroadcastChannel", class { addEventListener() {} });
  const app = root();
  app.id = "app";
  await import("../src/main");
  expect(app.dataset.access).toBe("writer");
  hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(60_000);
  const snapshot = () => JSON.parse(localStorage.getItem("levain.save")!);
  expect(snapshot()).toMatchObject({ lastSeenMs: start, ticks: 0, flavor: 0 });
  hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  expect(snapshot()).toMatchObject({ lastSeenMs: start + 60_000, ticks: 300, flavor: 1 });
  vi.setSystemTime(start + 30_000);
  window.dispatchEvent(new Event("pagehide"));
  expect(snapshot()).toMatchObject({ lastSeenMs: start + 60_000, ticks: 300, flavor: 1 });
  vi.resetModules();
  vi.setSystemTime(start + 60_000);
  await import("../src/main");
  expect(app.dataset.access).toBe("writer");
  control(app, "Settings").click();
  control(app, "Export save").click();
  expect(importText(app.querySelector("textarea")!.value)).toMatchObject({
    ok: true, state: { lastSeenMs: start + 60_000, ticks: 300, flavor: 1 },
  });
});

test("scene: no canvas, the game still runs", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const app = root();
  const state = newGame(2);
  const game = mountGame(app, { state, now: () => 1000 });
  expect(app.querySelector("canvas")?.hidden).toBe(true);
  expect(app.textContent).toContain("The jar picture is unavailable");
  control(app, "Feed the jar").click();
  game.advance(0.1);
  expect(state.ticks).toBe(1);
  expect(state.resources.flour).toBe(5);
});

test("save: a read-only tab never steps the game", () => {
  const app = root();
  const state = newGame(1);
  const game = mountGame(app, { state, now: () => 1000, manageProgress: true });
  game.setAccess("reader");
  expect(app.textContent).toContain("This tab is read-only");
  expect(control(app, "Play here").hidden).toBe(false);
  control(app, "Feed the jar").click();
  game.advance(10);
  expect(state.ticks).toBe(0);
  expect(state.resources.flour).toBe(0);
  control(app, "Settings").click();
  control(app, "Export save").click();
  expect(importText(app.querySelector("textarea")!.value)).toEqual({ ok: true, state });
  game.setAccess("writer");
  control(app, "Jar").click();
  control(app, "Feed the jar").click();
  game.advance(0.1);
  expect(state.resources.flour).toBe(5);
  expect(state.ticks).toBe(1);
});

test("fridge: the Bake tab shows its goal until the batch can bake", () => {
  const app = root();
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.guardTarget = 10;
  Object.assign(state.fridge, { shelf: 5, jar: 10, moldHp: 0.1 });
  const game = mountGame(app, { state, now: () => 1000 });
  expect(app.querySelector("#tab-Bake")).toBeNull();
  game.advance(0.1);
  control(app, "Fridge").click();
  expect(app.textContent).toContain("4 Mother banked for the next bake.");
  control(app, "Bake").click();
  const panel = app.querySelector('[role="tabpanel"]')!;
  expect(panel.textContent).toBe("BakeClear shelf 10 to bake this batch.");
  Object.assign(state.fridge, { shelf: 10, jar: 10, moldHp: 0.1 });
  game.advance(0.1);
  expect(panel.textContent).toContain("This batch is ready to bake.");
  expect(panel.textContent).toContain("10 Mother banked for the next bake.");
  Object.assign(state.fridge, { shelf: 25, jar: 10, moldHp: 0.1 });
  game.advance(0.1);
  control(app, "Trials").click();
  expect(panel.textContent).toContain("Available trials: Rye, Salt, Hot Kitchen, Whole Grain.");
});

test("doctrine: the Jar previews beliefs before the Chronicle records them", () => {
  const app = root();
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Writing in Foam");
  state.tallies.thought = 10;
  state.resources.murmurs = 108;
  state.revealed.push("Murmurs");
  state.ticks = 5_999;
  const game = mountGame(app, { state, now: () => 1000 });
  expect(app.textContent).not.toContain("The cells lean toward");
  game.advance(0.1);
  expect(app.textContent).toContain("The cells lean toward Glass Philosophy.");
  expect(app.textContent).toContain("Research cost −10%");
  game.advance(300);
  expect(app.textContent).toContain("The cells chose Glass Philosophy.");
  control(app, "Chronicle").click();
  expect(app.textContent).toContain("The cells chose Glass Philosophy.");
  control(app, "Murmurs").click();
  expect(control(app, "Symbiosis").disabled).toBe(false);
  control(app, "Symbiosis").click();
  expect(state.resources.murmurs).toBe(0);
});

test("fridge: guard assignment and gear work in the Fridge", () => {
  const app = root();
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.revealed.push("Fridge");
  state.resources.tang = 20;
  state.jobs.miller = 5;
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Fridge").click();
  const input = app.querySelector<HTMLInputElement>("#job-guard")!;
  input.value = "6";
  control(app, "Assign Guard target").click();
  expect(app.textContent).toContain("5 idle cells available for a guard target of 6.");
  expect(app.querySelector('progress[aria-label="Mold HP"]')?.getAttribute("aria-valuetext")).toBe("600 / 600 HP");
  expect(app.textContent).toContain("20 Tang");
  expect(app.textContent).toContain("Attack per second 6 → 6.6");
  control(app, "Buy Acid Spears").click();
  expect(state.resources.tang).toBe(0);
  expect(state.fridge.gear["Acid Spears"]).toBe(1);
  expect(control(app, "Buy Acid Spears").disabled).toBe(true);
  input.value = "5";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  game.advance(0.1);
  expect(app.querySelector('progress[aria-label="Squad HP"]')?.getAttribute("aria-valuetext")).toBe("48 / 50 HP");
  expect(app.textContent).toContain("5 guards fighting at 5.5 attack per second.");
});

test("fridge: send a Foray and read the named Monarch grudge", () => {
  const app = root();
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Scoring", "Cartography");
  state.revealed.push("Fridge");
  state.guardTarget = 4;
  state.resources.crackers = 30;
  state.bestShelf = 4;
  Object.assign(state.fridge, { shelf: 5, jar: 10, moldHp: 0.1 });
  state.permanent.monarchGrudges[0] = true;
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Fridge").click();
  expect(app.querySelector("h3")?.textContent).toContain("Baron Penicillin the Patient");
  expect(app.textContent).toContain("Monarchs holding grudges · Baron Penicillin the Patient");
  const target = app.querySelector<HTMLInputElement>('input[type="number"][max="4"]')!;
  target.value = "3";
  target.dispatchEvent(new Event("input"));
  expect(app.querySelector('[title="30 Crackers"]')?.textContent).toBe("30 Crackers");
  const send = control(app, "Send a foray");
  const options = send.closest("div")!;
  expect(options.hidden).toBe(false);
  send.click();
  expect(app.querySelector("h3")?.textContent).toBe("Foray to shelf 3 · Jar 1 of 5");
  expect(options.hidden).toBe(true);
  expect(state.resources.crackers).toBe(0);
  for (let jar = 1; jar <= 5; jar += 1) {
    state.fridge.foray!.moldHp = 0.1;
    game.advance(0.1);
  }
  game.advance(0.1);
  expect(app.textContent).toContain("I thought I had a little more time.");
  expect(state.permanent.monarchGrudges[0]).toBe(false);
  expect(options.hidden).toBe(false);
});

test("strains: a full shelf drop is announced in the Fridge", () => {
  const app = root();
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.revealed.push("Fridge");
  state.guardTarget = 5;
  for (let index = 0; index < 20; index += 1) discoverStrain(state, 5);
  Object.assign(state.fridge, { shelf: 5, jar: 10, moldHp: 0.1 });
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Fridge").click();
  game.advance(0.1);
  expect(state.permanent.spores).toBeGreaterThan(0);
  expect(app.textContent).toContain("because the strain shelf was full.");
});

test("fridge: a forced march appears only when the squad can use it", () => {
  const app = root();
  const state = newGame(1);
  state.research.push("Acid Wall");
  state.revealed.push("Fridge");
  state.guardTarget = 2;
  Object.assign(state.fridge, { losses: 3, lastLoss: { attack: 3, maxHp: 30 }, restTicks: 1 });
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Fridge").click();
  const march = control(app, "Order one march");
  expect(march.hidden).toBe(true);
  game.advance(0.1);
  expect(march.hidden).toBe(false);
  march.click();
  expect(state.fridge.squad?.guards).toBe(2);
  expect(state.fridge.overrideUsed).toBe(true);
  expect(march.hidden).toBe(true);
  game.advance(11);
  expect(march.hidden).toBe(true);
  expect(state.fridge.squad).toBeNull();
});

test("away: the return card lists everything", () => {
  const app = root();
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.lastSeenMs = 100_000;
  state.guardTarget = 5;
  Object.assign(state.fridge, { jar: 10, moldHp: 0.1 });
  const game = mountGame(app, { state, now: () => 1000 });
  expect(app.querySelector('[aria-labelledby="away-title"]')).toBeNull();
  game.observe(220_000);
  const card = app.querySelector('[aria-labelledby="away-title"]')!;
  expect(card.querySelector("h2")?.textContent).toBe("Back from the fridge");
  const labels = Array.from(card.querySelectorAll("dt, dd"), node => node.textContent);
  expect(labels).toEqual(["Time counted", "2m", "Flavor made", "2", "Flour", "5", "Rise", "5", "Tang", "5", "Shelves cleared", "1", "Guards lost", "0"]);
  control(app, "Fridge").click();
  expect(card.isConnected).toBe(true);
  control(app, "Dismiss summary").click();
  expect(card.isConnected).toBe(false);
  expect(document.activeElement).toBe(control(app, "Fridge"));
  game.observe(220_001);
  expect(card.isConnected).toBe(false);
});

test("bake: confirmation creates one loaf and returns to the Jar", () => {
  const app = root();
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.revealed.push("Bake");
  state.bestShelf = 10;
  state.flavor = 250;
  Object.assign(state.fridge, { shelf: 11, bankedMother: 30 });
  const commitBake = vi.fn<(next: typeof state) => boolean>().mockReturnValueOnce(false).mockImplementation(next => {
    game.accept(next);
    return true;
  });
  const game = mountGame(app, { state, now: () => 1000, commitBake });
  control(app, "Bake").click();
  expect(app.textContent).toContain("A size 10 Boule and 37.5 Mother.");
  expect(control(app, "Confirm bake").hidden).toBe(true);
  control(app, "Bake this batch").click();
  expect(control(app, "Bake this batch").hidden).toBe(true);
  expect(control(app, "Confirm bake").hidden).toBe(false);
  expect(document.activeElement).toBe(control(app, "Confirm bake"));
  control(app, "Keep playing").click();
  expect(control(app, "Bake this batch").hidden).toBe(false);
  expect(control(app, "Confirm bake").hidden).toBe(true);
  expect(game.snapshot()).toBe(state);
  expect(commitBake).not.toHaveBeenCalled();
  control(app, "Bake this batch").click();
  const confirm = control(app, "Confirm bake");
  confirm.click();
  expect(game.snapshot()).toBe(state);
  expect(app.textContent).toContain("The bake could not be saved.");
  confirm.click();
  expect(control(app, "Jar").getAttribute("aria-selected")).toBe("true");
  expect(game.snapshot().permanent).toMatchObject({ mother: 37.5, bakes: 1, loaves: [{ id: 1, kind: "Boule", size: 10 }] });
  confirm.click();
  expect(commitBake).toHaveBeenCalledTimes(2);
  control(app, "Bakery").click();
  expect(app.textContent).toContain("Latest on the rack: size 10 Boule.");
});

function risingGame(saveSucceeds: boolean) {
  const app = root();
  const state = newGame(1);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.revealed.push("Fridge");
  state.revealed.push("Bake");
  state.bestShelf = 10;
  state.flavor = 250;
  Object.assign(state.fridge, { shelf: 11, bankedMother: 30 });
  const brush = { fillStyle: "", imageSmoothingEnabled: true, fillRect: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(brush as unknown as CanvasRenderingContext2D);
  vi.spyOn(performance, "now").mockReturnValue(1000);
  const commitBake = vi.fn((next: typeof state) => {
    if (saveSucceeds) game.accept(next);
    return saveSucceeds;
  });
  const game = mountGame(app, { state, now: () => 1000, commitBake, sceneMode: () => ({ hidden: false, reduced: false }) });
  control(app, "Bake").click();
  return { app, state, brush, game, commitBake, skip: control(app, "Skip the Great Rising") };
}

test("scene: a committed bake can be skipped with the keyboard while the batch clock runs", () => {
  const { app, brush, game, commitBake, skip } = risingGame(true);
  expect(skip.hidden).toBe(true);
  control(app, "Bake this batch").click();
  expect(skip.hidden).toBe(true);
  control(app, "Confirm bake").click();
  expect(commitBake).toHaveBeenCalledTimes(1);
  expect(skip.hidden).toBe(false);
  expect(skip.type).toBe("button");
  expect(skip.tabIndex).toBe(0);
  expect(document.activeElement).toBe(skip);
  brush.fillRect.mockClear();
  game.sceneFrame(1000);
  expect(brush.fillRect).toHaveBeenCalledWith(22, 59, 105, 128);
  const before = game.snapshot().ticks;
  game.advance(1);
  expect(game.snapshot().ticks).toBe(before + 10);
  const baked = exportText(game.snapshot());
  // A browser activation of a native focused button dispatches click with detail 0 for keyboard input.
  vi.stubGlobal("MouseEvent", browser.MouseEvent);
  skip.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
  expect(skip.hidden).toBe(true);
  expect(document.activeElement).toBe(control(app, "Jar"));
  brush.fillRect.mockClear();
  game.sceneFrame(1100);
  expect(brush.fillRect).toHaveBeenCalledWith(54, 71, 84, 13);
  expect(brush.fillRect).not.toHaveBeenCalledWith(22, 59, 105, 128);
  expect(exportText(game.snapshot())).toBe(baked);
  expect(commitBake).toHaveBeenCalledTimes(1);
});

test("scene: a failed bake save leaves the oven dark and the batch intact", () => {
  const { app, state, brush, game, commitBake, skip } = risingGame(false);
  const before = exportText(state);
  control(app, "Bake this batch").click();
  control(app, "Confirm bake").click();
  expect(commitBake).toHaveBeenCalledTimes(1);
  expect(skip.hidden).toBe(true);
  expect(app.textContent).toContain("The bake could not be saved.");
  brush.fillRect.mockClear();
  game.sceneFrame(1000);
  expect(brush.fillRect).toHaveBeenCalledWith(54, 71, 84, 13);
  expect(brush.fillRect).not.toHaveBeenCalledWith(22, 59, 105, 128);
  expect(exportText(game.snapshot())).toBe(before);
});

test("scene: the Fridge tab changes the canvas and shows the speaking Monarch beside it", () => {
  const app = root();
  const state = newGame(1);
  state.revealed.push("Fridge");
  Object.assign(state.fridge, { shelf: 5, jar: 10, moldHp: 9 });
  const brush = { fillStyle: "", imageSmoothingEnabled: true, fillRect: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(brush as unknown as CanvasRenderingContext2D);
  const game = mountGame(app, { state, now: () => 1000 });
  const quote = app.querySelector<HTMLElement>(".scene blockquote")!;
  expect(quote.hidden).toBe(true);
  control(app, "Fridge").click();
  expect(quote.hidden).toBe(false);
  expect(quote.textContent).toContain("Baron Penicillin the Patient · “");
  expect(app.querySelector('progress[aria-label="Mold HP"]')?.getAttribute("aria-valuetext")).toMatch(/^9 \/ /);
  brush.fillRect.mockClear();
  game.sceneFrame(100);
  expect(brush.fillRect).toHaveBeenCalledWith(8, 11, 176, 226);
  control(app, "Jar").click();
  expect(quote.hidden).toBe(true);
  brush.fillRect.mockClear();
  game.sceneFrame(200);
  expect(brush.fillRect).toHaveBeenCalledWith(54, 71, 84, 13);
  expect(brush.fillRect).not.toHaveBeenCalledWith(8, 11, 176, 226);
});

test("scene: without a canvas the Fridge still presents the Monarch's dialogue", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const app = root();
  const state = newGame(1);
  state.revealed.push("Fridge");
  Object.assign(state.fridge, { shelf: 5, jar: 10, moldHp: 9 });
  mountGame(app, { state, now: () => 1000 });
  control(app, "Fridge").click();
  const dialogue = app.querySelector<HTMLElement>("[role=tabpanel] blockquote")!;
  expect(dialogue.hidden).toBe(false);
  expect(dialogue.textContent).toContain("Baron Penicillin the Patient · “");
  expect(app.querySelector('progress[aria-label="Mold HP"]')?.getAttribute("aria-valuetext")).toMatch(/^9 \/ /);
});

test("heritage: the page quotes the exact price before spending Mother", () => {
  const app = root();
  const state = newGame(1);
  state.revealed.push("Heritage");
  state.permanent.bakes = 1;
  state.permanent.mother = 6.75;
  state.permanent.heritage.Insight = 1;
  mountGame(app, { state, now: () => 1000 });
  control(app, "Heritage").click();
  const insight = control(app, "Buy Insight");
  const quote = app.querySelector(`#${insight.getAttribute("aria-describedby")}`);
  expect(quote?.textContent).toBe("6.75 Mother");
  expect(insight.parentElement?.textContent).toContain("Murmurs output +50% → +100%");
  expect(insight.disabled).toBe(false);
  expect(control(app, "Buy Thrift").disabled).toBe(true);
  expect(control(app, "Buy Thrift").parentElement?.textContent).toContain("Opens after 2 bakes.");
  insight.click();
  expect(state.permanent.mother).toBe(0);
  expect(state.permanent.heritage.Insight).toBe(2);
  expect(insight.disabled).toBe(true);
});

test("bake: the page keeps only the research checked in Memory", () => {
  const app = root();
  const state = newGame(1);
  state.revealed.push("Bake");
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.bestShelf = 10;
  state.fridge.shelf = 11;
  state.permanent.bakes = 1;
  state.permanent.heritage.Memory = 2;
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Bake").click();
  const options = Array.from(app.querySelectorAll<HTMLLabelElement>(".memory-option"));
  expect(options.map(option => option.textContent)).toEqual(["Diastase", "Fermentation", "Symbiosis", "Acid Wall"]);
  const [diastase, fermentation, symbiosis] = options.map(option => option.querySelector("input")!);
  expect(fermentation?.disabled).toBe(true);
  expect(app.textContent).toContain("Requires Diastase.");
  diastase?.click();
  expect(fermentation?.disabled).toBe(false);
  fermentation?.click();
  expect(diastase?.disabled).toBe(true);
  expect(symbiosis?.disabled).toBe(true);
  expect(app.textContent).toContain("2 of 2 selected for the next batch.");
  expect(app.textContent).toContain("Memory is full.");
  control(app, "Bake this batch").click();
  control(app, "Confirm bake").click();
  expect(game.snapshot().research).toEqual(["Diastase", "Fermentation"]);
  expect(game.snapshot().permanent.heritage.Memory).toBe(2);
  expect(app.querySelector("#tab-Fridge")).toBeNull();
});
