import { Window } from "happy-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { exportText, importText, deserialise } from "../src/core/save";
import { newGame } from "../src/core/state";
import { discoverStrain } from "../src/core/strains";
import { step } from "../src/core/step";
import { activeClock } from "../src/ui/clock";
import { createProgress, SAVE_KEY } from "../src/ui/progress";
import { mountGame } from "../src/ui/view";
import { readGuideHidden } from "../src/main";
import { CELL_THOUGHT_BASE, CELL_THOUGHT_CATALOG, cellThoughtLines, crumbShotText, chroniclePageText, resourceSources, strainBonusLabels, text, trialRewards, trialRules } from "../src/ui/text";
import { BAKERY_ARRANGEMENTS, CRUMB_SHOTS, CHRONICLE_PAGES, DOCTRINE_FINISH_TICK, DOCTRINE_PREVIEW_TICK, LOAF_KINDS, RESEARCH_NAMES, TABS, TRIAL_NAMES, TRIAL_OPEN_SHELF, TRIAL_TARGET_SHELF } from "../src/core/data";
import { updateMilestones } from "../src/core/milestones";
import { paintedCells } from "../src/ui/scene";
import { UTC_DAY_MS } from "../src/core/data";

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

test("ui: daily flour waits for visible play and a deliberate UTC claim", () => {
  const state = newGame(1);
  let now = 10 * UTC_DAY_MS + UTC_DAY_MS - 1;
  let hidden = false;
  const container = root();
  const game = mountGame(container, { state, now: () => now, sceneMode: () => ({ hidden, reduced: true }) });
  expect(state.daily.highestDay).toBeNull();
  game.advance(0.1);
  expect(state.daily).toEqual({ highestDay: 10, pendingDay: 10, activatedDay: null, activatedKind: null });
  expect(container.textContent).toContain("Teff: +15% sugar, +15% tang");
  expect(container.textContent).toContain("This sack waits until you use it.");
  now += 1;
  game.advance(0.1);
  expect(state.daily.pendingDay).toBe(10);
  expect(state.daily.highestDay).toBe(11);
  control(container, "Use daily flour").click();
  expect(state.daily).toEqual({ highestDay: 11, pendingDay: null, activatedDay: 11, activatedKind: 10 });
  expect(container.textContent).toContain("Teff: +15% sugar, +15% tang. Active until the end of this UTC day.");
  expect(control(container, "Use daily flour").hidden).toBe(true);
  now = 12 * UTC_DAY_MS;
  hidden = true;
  game.advance(0.1);
  expect(state.daily.highestDay).toBe(11);
  hidden = false;
  game.setAccess("reader");
  game.advance(0.1);
  expect(state.daily.highestDay).toBe(11);
  game.setAccess("writer");
  game.advance(0.1);
  expect(state.daily.pendingDay).toBe(12);
  hidden = true;
  control(container, "Use daily flour").click();
  expect(state.daily.pendingDay).toBe(12);
  hidden = false;
  now = 11 * UTC_DAY_MS;
  control(container, "Use daily flour").click();
  expect(state.daily.pendingDay).toBe(12);
  expect(state.daily.activatedDay).toBe(11);
});

test("ui: daily flour arrives on the browser observation path after away returns", () => {
  const state = newGame(1);
  let now = 12 * UTC_DAY_MS;
  const game = mountGame(root(), { state, now: () => now });
  game.observe(now, false);
  expect(state.daily.highestDay).toBeNull();
  now += UTC_DAY_MS;
  game.observe(now);
  expect(state.daily.highestDay).toBeNull();
  now += 100;
  game.observe(now);
  expect(state.daily).toEqual({ highestDay: 13, pendingDay: 13, activatedDay: null, activatedKind: null });
  now += 100;
  game.observe(now, false);
  expect(state.daily.pendingDay).toBe(13);
});

test("ui: milestone text covers exactly forty shots and thirty Chronicle pages", () => {
  expect(Object.keys(crumbShotText).sort()).toEqual(CRUMB_SHOTS.map(rule => rule.id).sort());
  expect(Object.keys(chroniclePageText).sort()).toEqual(CHRONICLE_PAGES.map(rule => rule.id).sort());
  expect(Object.values(crumbShotText)).toHaveLength(40);
  expect(new Set(Object.values(crumbShotText).map(([title]) => title)).size).toBe(40);
  expect(new Set(Object.values(crumbShotText).map(([, description]) => description)).size).toBe(40);
  expect(new Set(Object.values(chroniclePageText)).size).toBe(30);
  expect(CRUMB_SHOTS.filter(rule => rule.hidden)).toHaveLength(20);
});

test("ui: first Crumb Shot announces an accessible album link and hidden shots stay secret", () => {
  const app = root();
  const state = newGame(1);
  const game = mountGame(app, { state, now: () => 1000 });
  expect(app.querySelector<HTMLElement>(".shot-award")!.hidden).toBe(true);
  state.milestones.counts.feeds = 50;
  updateMilestones(state);
  game.advance(0);
  expect(app.querySelector('.shot-award [role="status"]')?.textContent).toBe("Crumb Shot earned: A familiar shadow.");
  const link = app.querySelector<HTMLAnchorElement>(".shot-award a")!;
  expect(link.textContent).toBe("View Crumb Shots");
  expect(link.getAttribute("href")).toBe("#earned-crumb-shots");
  link.click();
  expect(document.activeElement?.id).toBe("earned-crumb-shots");
  expect(state.revealed).not.toContain("Chronicle");
  expect(app.querySelector(".earned-shots")?.textContent).toBe("A familiar shadow: Feed the jar 50 times.");
  for (const rule of CRUMB_SHOTS.filter(rule => rule.hidden)) {
    expect(app.textContent).not.toContain(crumbShotText[rule.id][0]);
    expect(app.textContent).not.toContain(crumbShotText[rule.id][1]);
  }
  state.milestones.shots.push("cold-tenth");
  game.advance(0);
  expect(app.querySelector(".earned-shots")?.textContent).toContain("Bring a scarf: Clear shelf 10 without owning a Warm Spot.");
  state.revealed.push("Chronicle");
  game.advance(0);
  control(app, "Chronicle").click();
  expect(app.querySelector(".chronicle-pages")?.textContent).toBe(chroniclePageText["the-hand"] + chroniclePageText["daily-bread"]);
  expect(app.textContent).toContain("2 of 30 pages opened.");
});

test("ui: earned Chronicle pages feed both cell thought paths without changing RNG", () => {
  const brush = { fillStyle: "", imageSmoothingEnabled: true, fillRect: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(brush as unknown as CanvasRenderingContext2D);
  const state = newGame(48);
  state.cells = 1;
  state.milestones.pages = CHRONICLE_PAGES.map(rule => rule.id);
  const app = root();
  const game = mountGame(app, { state, now: () => 1000 });
  const rng = state.rng.state;
  control(app, "Hear a cell").click();
  const earnedThought = app.querySelector(".cell-thought")!.textContent;
  expect(earnedThought).toContain("I can hold the ladder when you are ready.");
  const canvas = app.querySelector("canvas")!;
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 192, height: 256 }) as DOMRect;
  game.sceneFrame(1000);
  const cell = paintedCells(state, 0, false)[0]!;
  canvas.dispatchEvent(new browser.MouseEvent("click", { clientX: cell.x, clientY: cell.y }) as unknown as Event);
  expect(app.querySelector(".cell-thought")!.textContent).toBe(earnedThought);
  expect(state.rng.state).toBe(rng);
  state.milestones.pages = [];
  control(app, "Hear an idle").click();
  expect(app.querySelector(".cell-thought")!.textContent).not.toBe(earnedThought);
});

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

test("ui: automation controls show unlocked helpers and validate ratios and bake target", () => {
  const app = root();
  const state = newGame(912);
  state.permanent.bakes = 20;
  state.bestShelf = 25;
  state.permanent.trialsWon.push("Neglect");
  state.revealed.push("Settings");
  mountGame(app, { state, now: () => 1000 });
  control(app, "Settings").click();
  const toggles = Array.from(app.querySelectorAll<HTMLInputElement>('.automation-settings input[type="checkbox"]'));
  expect(toggles).toHaveLength(4);
  expect(toggles.every(input => !input.disabled)).toBe(true);
  const helperKeys = ["ratioKeeper", "buildersHand", "steward", "bakersTimer"] as const;
  toggles.forEach((input, index) => { input.click(); expect(state.automation[helperKeys[index]!]).toBe(true); });
  expect(app.textContent).toContain("Target worker ratios (parts per total)");
  const millerRatio = app.querySelector<HTMLInputElement>('input[aria-label="Miller target ratio"]')!;
  millerRatio.value = "1000001";
  millerRatio.dispatchEvent(new Event("change", { bubbles: true }));
  expect(millerRatio.value).toBe("0");
  const target = app.querySelector<HTMLInputElement>('input[aria-label="Bake automatically at shelf"]')!;
  target.value = "9";
  target.dispatchEvent(new Event("change", { bubbles: true }));
  expect(target.value).toBe("15");
  const readOnlyState = newGame(913);
  readOnlyState.permanent.bakes = 20;
  readOnlyState.fridge.shelf = 11;
  readOnlyState.automation.bakersTimer = true;
  const readOnly = mountGame(root(), { state: readOnlyState, now: () => 1000 });
  readOnly.setAccess("reader");
  readOnly.advance(1);
  expect(readOnly.snapshot().permanent.bakes).toBe(20);
});

test("ui: baker timer commits only after positive visible active progress and stops after a failed batch save", () => {
  const app = root();
  const state = newGame(914);
  state.permanent.bakes = 20;
  state.fridge.shelf = 11;
  state.automation.bakersTimer = true;
  state.automation.bakeShelf = 10;
  state.revealed.push("Settings");
  const commitBake = vi.fn<(next: typeof state) => boolean>().mockReturnValueOnce(false).mockReturnValue(true);
  let hidden = false;
  const game = mountGame(app, { state, now: () => 1000, commitBake, sceneMode: () => ({ hidden, reduced: true }) });
  control(app, "Settings").click();
  game.advance(0);
  expect(commitBake).not.toHaveBeenCalled();
  hidden = true;
  game.advance(0.1);
  expect(commitBake).not.toHaveBeenCalled();
  hidden = false;
  game.advance(0.1);
  expect(commitBake).toHaveBeenCalledTimes(1);
  expect(commitBake.mock.calls[0]?.[0].permanent.bakes).toBe(21);
  expect(game.snapshot().permanent.bakes).toBe(20);
  game.advance(0.1);
  expect(commitBake).toHaveBeenCalledTimes(1);
  expect(game.snapshot().permanent.bakes).toBe(20);
  const readerState = newGame(915);
  readerState.permanent.bakes = 20;
  readerState.fridge.shelf = 11;
  readerState.automation.bakersTimer = true;
  readerState.automation.bakeShelf = 10;
  const readerCommit = vi.fn(() => true);
  const reader = mountGame(root(), { state: readerState, now: () => 1000, commitBake: readerCommit });
  reader.setAccess("reader");
  reader.advance(1);
  expect(readerCommit).not.toHaveBeenCalled();
  expect(readerState.permanent.bakes).toBe(20);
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

test("ui: bake can select the next Trial and abandon it without resetting the batch", () => {
  const app = root();
  const state = newGame(43);
  state.revealed.push("Bake", "Trials");
  state.bestShelf = 30;
  state.fridge.shelf = 11;
  const commitBake = vi.fn<(next: typeof state) => boolean>().mockReturnValue(true);
  mountGame(app, { state, now: () => 1000, commitBake });
  control(app, "Bake").click();
  const choice = app.querySelector<HTMLSelectElement>('select[aria-label="Next batch"]')!;
  const neglect = Array.from(choice.options).find(option => option.value === "Neglect")!;
  expect(neglect.disabled).toBe(true);
  expect(neglect.textContent).toContain("requires Diastase, Fermentation, Symbiosis, Acid Wall in Memory");
  choice.value = "Rye";
  choice.dispatchEvent(new Event("change", { bubbles: true }));
  expect(app.textContent).toContain("Rye: reach shelf 15 to win.");
  control(app, "Bake this batch").click();
  control(app, "Confirm bake").click();
  expect(commitBake).toHaveBeenCalledTimes(1);
  expect(commitBake.mock.calls[0]?.[0].activeTrial).toBe("Rye");

  state.activeTrial = "Rye";
  state.trialClass = "Rye";
  const shelf = state.fridge.shelf;
  control(app, "Trials").click();
  expect(app.textContent).toContain("Trials won: None yet. Rewards are permanent and each is awarded once.");
  expect(app.textContent).toContain("Rye: clear shelf 15 to win. Current shelf: 10. The Trial stays active until you bake or abandon it.");
  control(app, "Abandon Trial").click();
  expect(app.textContent).toContain("the Trial win is not earned");
  control(app, "Abandon this Trial? The batch stays and the Trial win is not earned.").click();
  expect(state.activeTrial).toBeNull();
  expect(state.fridge.shelf).toBe(shelf);
  expect(state.trialClass).toBe("Rye");
  expect(state.permanent.trialsWon).not.toContain("Rye");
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

test("ui: Jar Feast action and Fridge Wall show the saved state", () => {
  const app = root();
  const state = newGame(44);
  state.revealed.push("Fridge", "Chronicle");
  state.fridge.shelf = 20;
  state.fridge.jar = 1;
  state.fridge.moldHp = 0;
  state.feast = { used: true, remainingTicks: 37 };
  state.permanent.wall = [{ name: "Captain Mirela the Sour", shelf: 20, batch: 0, monarchIndex: 2 }];
  mountGame(app, { state, now: () => 1000 });
  expect(control(app, "Jar")).toBeTruthy();
  expect(app.textContent).toContain("The Feast is underway · 4 seconds left.");
  control(app, "Chronicle").click();
  expect(app.textContent).toContain("Captain Mirela the Sour, who felled Lord Rhizopus of the Bread Bin on shelf 20, batch 1");
  control(app, "Jar").click();
  expect(app.textContent).toContain("The Feast is underway");
});

test("ui: painted cell pointer selection and keyboard action share a thought without changing RNG", () => {
  const brush = { fillStyle: "", imageSmoothingEnabled: true, fillRect: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(brush as unknown as CanvasRenderingContext2D);
  const app = root();
  const state = newGame(47);
  state.cells = 10;
  state.jobs.miller = 10;
  const seed = state.rng.state;
  const game = mountGame(app, { state, now: () => 1000, sceneMode: () => ({ hidden: false, reduced: true }), manageProgress: true });
  game.setAccess("writer");
  const hear = control(app, "Hear a cell");
  hear.click();
  expect(app.querySelector(".cell-thought")?.textContent).toContain(":");
  const canvas = app.querySelector("canvas")!;
  canvas.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 192, bottom: 256,
    width: 192, height: 256, toJSON: () => ({}) });
  app.querySelector(".cell-thought")!.textContent = "";
  canvas.dispatchEvent(new browser.MouseEvent("click", { clientX: 58, clientY: 161, bubbles: true }) as unknown as Event);
  const selected = app.querySelector(".cell-thought")?.textContent;
  expect(selected).toContain(":");
  expect(state.rng.state).toBe(seed);
  control(app, "Hear a Miller").click();
  expect(app.querySelector(".cell-thought")?.textContent).toBe(selected);
  expect(state.rng.state).toBe(seed);
  expect(game.hasCanvas).toBe(true);
});

test("ui: cell selection survives Jar rebuilds with one canvas listener", () => {
  const brush = { fillStyle: "", imageSmoothingEnabled: true, fillRect: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(brush as unknown as CanvasRenderingContext2D);
  const listeners = vi.spyOn(HTMLCanvasElement.prototype, "addEventListener");
  const app = root();
  const state = newGame(48);
  state.cells = 1;
  state.revealed.push("Chronicle");
  const game = mountGame(app, { state, now: () => 1000 });
  const canvas = app.querySelector("canvas")!;
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 192, height: 256 }) as DOMRect;
  for (let visit = 0; visit < 3; visit += 1) {
    control(app, "Chronicle").click();
    control(app, "Jar").click();
    game.sceneFrame(1000 + visit * 100);
    const cell = paintedCells(state, 0, false)[0]!;
    canvas.dispatchEvent(new browser.MouseEvent("click", { clientX: cell.x, clientY: cell.y }) as unknown as Event);
    expect(app.querySelector(".cell-thought")?.textContent).toContain(":");
    expect(document.activeElement).toBe(control(app, "Hear an idle"));
  }
  expect(listeners.mock.calls.filter((args, index) => args[0] === "click"
    && listeners.mock.contexts[index] === canvas)).toHaveLength(1);
});

test("ui: animated cell clicks use the last painted frame between draws", () => {
  const brush = { fillStyle: "", imageSmoothingEnabled: true, fillRect: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(brush as unknown as CanvasRenderingContext2D);
  const app = root();
  const state = newGame(48);
  state.cells = 1;
  const game = mountGame(app, { state, now: () => 1000, sceneMode: () => ({ hidden: false, reduced: false }) });
  const canvas = app.querySelector("canvas")!;
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 192, height: 256 }) as DOMRect;
  game.sceneFrame(1200);
  expect(game.sceneFrame(1201)).toBeUndefined();
  const cell = paintedCells(state, 1200, true)[0]!;
  canvas.dispatchEvent(new browser.MouseEvent("click", { clientX: cell.x + 3, clientY: cell.y + 3 }) as unknown as Event);
  expect(app.querySelector(".cell-thought")?.textContent).toContain(":");
  expect(document.activeElement).toBe(control(app, "Hear an idle"));
});

test("ui: Feast is hidden before shelf 20 and starts only once per batch", () => {
  const app = root();
  const state = newGame(49);
  state.revealed.push("Fridge");
  state.fridge.shelf = 20;
  state.fridge.moldHp = 0;
  const game = mountGame(app, { state, now: () => 1000 });
  expect(app.querySelector("button.primary")?.textContent).toBe("Feed the jar");
  state.fridge.shelf = 21;
  state.fridge.moldHp = 1;
  const feast = control(app, "Hold a Feast");
  expect(feast.classList.contains("primary")).toBe(true);
  expect(feast.hidden).toBe(false);
  feast.click();
  expect(state.feast).toEqual({ used: true, remainingTicks: 600 });
  expect(feast.disabled).toBe(true);
  expect(app.textContent).toContain("The Feast is underway · 60 seconds left.");
});

test("ui: cell thoughts have 120 distinct job lines and unlock one per Chronicle page", () => {
  const jobs = Object.keys(CELL_THOUGHT_BASE);
  const all = [...Object.values(CELL_THOUGHT_BASE).flat(), ...Object.values(CELL_THOUGHT_CATALOG).flat()];
  expect(all).toHaveLength(120);
  expect(new Set(all).size).toBe(120);
  expect(jobs.map(job => cellThoughtLines(job).length)).toEqual([2, 2, 2, 2, 2, 2]);
  for (let pages = 0; pages <= 108; pages += 1) {
    expect(jobs.reduce((count, job) => count + cellThoughtLines(job, pages).length, 0)).toBe(12 + pages);
    for (const job of jobs) expect(cellThoughtLines(job, pages).every(line =>
      [...CELL_THOUGHT_BASE[job]!, ...CELL_THOUGHT_CATALOG[job]!].includes(line))).toBe(true);
  }
  expect(jobs.reduce((count, job) => count + cellThoughtLines(job, 500).length, 0)).toBe(120);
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

test("bakery: keyboard controls move, return, and confirm an exact sale", () => {
  const app = root();
  const state = newGame(1);
  state.revealed.push("Bakery");
  state.permanent.loaves.push({ id: 17, kind: "Boule", size: 10, motherClaimed: 37.5 });
  state.permanent.bakeryWindow.push({ slot: 0, loaf: { id: 18, kind: "Miche", size: 4, motherClaimed: 12 } });
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Bakery").click();
  expect(app.textContent).toContain("1 loaf on the rack.");
  const loaf = control(app, "Loaf 17: size 10 Boule");
  loaf.focus();
  loaf.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  loaf.click();
  expect(control(app, "Return selected loaf to rack").disabled).toBe(true);
  expect(control(app, "Empty window cell 7").disabled).toBe(true);
  control(app, "Place selected loaf").click();
  expect(state.permanent.bakeryWindow).toEqual([
    { slot: 0, loaf: { id: 18, kind: "Miche", size: 4, motherClaimed: 12 } },
    { slot: 1, loaf: { id: 17, kind: "Boule", size: 10, motherClaimed: 37.5 } },
  ]);
  const occupied = control(app, "Window cell 2: Boule, size 10");
  occupied.focus();
  occupied.click();
  control(app, "Return selected loaf to rack").click();
  expect(state.permanent.loaves.map(item => item.id)).toEqual([17]);
  control(app, "Loaf 17: size 10 Boule").click();
  const sale = Array.from(app.querySelectorAll("p")).find(item => item.textContent?.startsWith("Sell size 10 Boule for"))!;
  expect(sale.textContent).toBe("Sell size 10 Boule for 3.75 Mother");
  sale.focus();
  control(app, "Confirm sale").click();
  expect(state.permanent.mother).toBe(3.75);
  expect(state.permanent.loaves).toEqual([]);
  expect(game.snapshot().permanent.mother).toBe(3.75);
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

test("ui: all thirteen unlocked tabs render without unavailable placeholders", () => {
  const app = root();
  const state = newGame(1);
  state.revealed = [...TABS];
  mountGame(app, { state, now: () => 1000 });
  const tabs = Array.from(app.querySelectorAll('[role="tab"]'), tab => tab.textContent);
  expect(tabs).toEqual([...TABS]);
  for (const name of TABS) {
    control(app, name).click();
    expect(control(app, name).getAttribute("aria-selected")).toBe("true");
    expect(app.querySelector("h2")?.textContent).toBe(name === "Jar" ? "The starter" : name);
    expect(app.textContent).not.toContain(text.panelUnavailable);
  }
});

test("ui: Strains panel moves, scraps and rerolls with exact spore costs", () => {
  const app = root();
  const state = newGame(1);
  state.revealed.push("Strains");
  state.permanent.heritage.Lineage = 1;
  state.permanent.spores = 30;
  const first = discoverStrain(state, 5)!;
  const second = discoverStrain(state, 5)!;
  const third = discoverStrain(state, 5)!;
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Strains").click();

  expect(app.textContent).toContain("30 spores available.");
  expect(app.textContent).toContain("Active: 0 / 2 · Keepsakes: 0 / 1 · Shelf: 3 / 20");
  expect(app.querySelectorAll(".strain-list")).toHaveLength(3);

  const firstCard = Array.from(app.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(first.strain.name))!;
  expect(firstCard.textContent).toContain(first.strain.tier);
  const firstBonus = first.strain.bonuses[0]!;
  const initialRerollLabel = `Reroll +${firstBonus.percent}% ${strainBonusLabels[firstBonus.kind]} (10 spores)`;
  const rerollButton = control(firstCard, initialRerollLabel);
  expect(rerollButton.disabled).toBe(false);
  rerollButton.click();

  expect(state.permanent.spores).toBe(20);
  expect(first.strain.rerolls).toBe(1);
  const rerolledCard = Array.from(app.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(first.strain.name))!;
  const updatedBonus = first.strain.bonuses[0]!;
  const secondReroll = control(rerolledCard, `Reroll +${updatedBonus.percent}% ${strainBonusLabels[updatedBonus.kind]} (20 spores)`);
  expect(secondReroll.disabled).toBe(false);
  secondReroll.click();
  expect(state.permanent.spores).toBe(0);
  expect(first.strain.rerolls).toBe(2);
  const exhaustedCard = Array.from(app.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(first.strain.name))!;
  const thirdBonus = first.strain.bonuses[0]!;
  expect(control(exhaustedCard, `Reroll +${thirdBonus.percent}% ${strainBonusLabels[thirdBonus.kind]} (40 spores)`).disabled).toBe(true);

  control(exhaustedCard, "Activate").click();
  expect(state.permanent.activeStrains.map(strain => strain.id)).toEqual([first.strain.id]);
  const secondCard = Array.from(app.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(second.strain.name))!;
  control(secondCard, "Activate").click();
  expect(state.permanent.activeStrains.map(strain => strain.id)).toEqual([first.strain.id, second.strain.id]);

  const thirdCard = Array.from(app.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(third.strain.name))!;
  expect(control(thirdCard, "Activate").disabled).toBe(true);
  control(thirdCard, "Keep").click();
  expect(state.permanent.keepsakeStrains.map(strain => strain.id)).toEqual([third.strain.id]);
  expect(app.textContent).toContain("Active: 2 / 2 · Keepsakes: 1 / 1 · Shelf: 0 / 20");

  const keptCard = Array.from(app.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(third.strain.name))!;
  const scrapBtn = control(keptCard, `Scrap (+${first.strain.tier === third.strain.tier ? "" : ""}${third.strain.tier === "Common" ? "1 spore" : `${["Common", "Hearty", "Robust", "Ancient", "Legendary"].indexOf(third.strain.tier) + 1} spores`})`);
  scrapBtn.click();
  expect(state.permanent.keepsakeStrains).toEqual([]);
  expect(state.permanent.spores).toBe(["Common", "Hearty", "Robust", "Ancient", "Legendary"].indexOf(third.strain.tier) + 1);

  game.setAccess("reader");
  const activeCard = Array.from(app.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(first.strain.name))!;
  expect(control(activeCard, "Shelf").disabled).toBe(true);
});

test("ui: Crumb Shots album shows all forty frames and masks hidden shots", () => {
  const app = root();
  const state = newGame(1);
  state.revealed.push("Crumb Shots");
  state.milestones.shots.push("fifty-feeds");
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Crumb Shots").click();

  expect(app.textContent).toContain("1 of 40 earned · +1% flour");
  const frames = Array.from(app.querySelectorAll<HTMLElement>(".crumb-album figure.crumb-photo"));
  expect(frames).toHaveLength(40);
  expect(frames.filter(frame => frame.dataset.state === "earned")).toHaveLength(1);
  expect(frames.filter(frame => frame.dataset.state === "unearned")).toHaveLength(19);
  expect(frames.filter(frame => frame.dataset.state === "hidden")).toHaveLength(20);

  const earnedFrame = frames.find(frame => frame.dataset.state === "earned")!;
  expect(earnedFrame.textContent).toContain("A familiar shadow");
  expect(earnedFrame.textContent).toContain("Feed the jar 50 times.");
  expect(earnedFrame.textContent).toContain("Earned");

  const visibleUnearned = frames.find(frame => frame.textContent?.includes("A hundred hellos"))!;
  expect(visibleUnearned.dataset.state).toBe("unearned");
  expect(visibleUnearned.textContent).toContain("Not yet earned");

  for (const rule of CRUMB_SHOTS.filter(item => item.hidden)) {
    expect(app.textContent).not.toContain(crumbShotText[rule.id][0]);
    expect(app.textContent).not.toContain(crumbShotText[rule.id][1]);
  }

  state.milestones.shots.push("cold-tenth");
  game.advance(0);
  expect(app.textContent).toContain("2 of 40 earned · +2% flour");
  expect(app.textContent).toContain("Bring a scarf");
  expect(app.textContent).toContain("Clear shelf 10 without owning a Warm Spot.");
});

test("ui: Settings persists number style and requires confirmation before hard reset", async () => {
  const app = root();
  const state = newGame(1);
  state.resources.flour = 1_500_000;
  state.permanent.bakes = 3;
  state.revealed.push("Settings");
  const saveNumberStyle = vi.fn();
  const resetProgress = vi.fn(async (fresh: typeof state) => {
    game.accept(fresh);
    return true;
  });
  const game = mountGame(app, {
    state,
    now: () => 1000,
    numberStyle: "suffix",
    saveNumberStyle,
    nextSeed: () => 42,
    resetProgress,
  });

  expect(app.textContent).toContain("1.50M");
  control(app, "Settings").click();
  const selects = app.querySelectorAll("select");
  const numberSelect = selects[1]!;
  expect(numberSelect.value).toBe("suffix");
  numberSelect.value = "scientific";
  numberSelect.dispatchEvent(new Event("change", { bubbles: true }));
  expect(saveNumberStyle).toHaveBeenCalledWith("scientific");
  control(app, "Jar").click();
  expect(app.textContent).toContain("1.50e6");

  control(app, "Settings").click();
  const resetStart = control(app, "Reset save");
  const resetConfirm = control(app, "Confirm hard reset");
  const resetCancel = control(app, "Cancel reset");
  expect(resetConfirm.hidden).toBe(true);
  expect(resetCancel.hidden).toBe(true);

  resetStart.click();
  expect(resetProgress).not.toHaveBeenCalled();
  expect(game.snapshot().permanent.bakes).toBe(3);
  expect(app.querySelector('[role="status"]')?.textContent).toContain(text.hardResetWarning);
  expect(resetConfirm.hidden).toBe(false);
  expect(resetCancel.hidden).toBe(false);

  resetCancel.click();
  expect(resetConfirm.hidden).toBe(true);
  expect(resetStart.hidden).toBe(false);
  expect(game.snapshot().permanent.bakes).toBe(3);

  resetStart.click();
  resetConfirm.click();
  await Promise.resolve();
  await Promise.resolve();
  expect(resetProgress).toHaveBeenCalledTimes(1);
  expect(resetProgress.mock.calls[0]?.[0].permanent.bakes).toBe(0);
  expect(resetProgress.mock.calls[0]?.[0].resources.flour).toBe(0);
  expect(game.snapshot().permanent.bakes).toBe(0);
  expect(control(app, "Jar").getAttribute("aria-selected")).toBe("true");
  expect(app.querySelector('[role="status"]')?.textContent).toBe(text.hardResetDone);

  const localApp = root();
  const localState = newGame(2);
  localState.permanent.bakes = 5;
  const localGame = mountGame(localApp, { state: localState, now: () => 1000, nextSeed: () => 99 });
  control(localApp, "Settings").click();
  control(localApp, "Reset save").click();
  control(localApp, "Confirm hard reset").click();
  expect(localGame.snapshot().permanent.bakes).toBe(0);
  expect(control(localApp, "Jar").getAttribute("aria-selected")).toBe("true");
});

test("ui: Trials panel lists rules and permanent rewards for every trial", () => {
  const app = root();
  const state = newGame(1);
  state.revealed.push("Trials");
  mountGame(app, { state, now: () => 1000 });
  control(app, "Trials").click();
  for (const trial of TRIAL_NAMES) {
    expect(app.textContent).toContain(trial);
    expect(app.textContent).toContain(`opens at best shelf ${TRIAL_OPEN_SHELF[trial]}`);
    expect(app.textContent).toContain(`clear shelf ${TRIAL_TARGET_SHELF[trial]} to win`);
    expect(app.textContent).toContain(trialRules[trial]);
    expect(app.textContent).toContain(trialRewards[trial]);
  }
});

test("ui: browser restores number style and hard reset persists a fresh jar", async () => {
  vi.useFakeTimers();
  vi.resetModules();
  localStorage.setItem("levain.numberStyle", "scientific");
  const request = vi.fn(async (_name, _options, run) => run({ name: "levain.writer", mode: "exclusive" }));
  Object.defineProperty(browser.navigator, "locks", { value: { request } });
  vi.stubGlobal("BroadcastChannel", class { addEventListener() {} });
  const app = root();
  app.id = "app";
  await import("../src/main");
  await Promise.resolve();
  expect(app.dataset.access).toBe("writer");

  control(app, "Feed the jar").click();
  control(app, "Settings").click();
  const numberSelect = app.querySelectorAll("select")[1]!;
  expect(numberSelect.value).toBe("scientific");
  numberSelect.value = "suffix";
  numberSelect.dispatchEvent(new Event("change", { bubbles: true }));
  expect(localStorage.getItem("levain.numberStyle")).toBe("suffix");

  control(app, "Reset save").click();
  control(app, "Confirm hard reset").click();
  await Promise.resolve();
  await Promise.resolve();
  expect(control(app, "Jar").getAttribute("aria-selected")).toBe("true");
  expect(JSON.parse(localStorage.getItem("levain.save")!).resources.flour).toBe(0);
});

test("ui: multi-tick advance awards cell and murmur Crumb Shots mid-step", () => {
  const cellState = newGame(1);
  cellState.cells = 99;
  cellState.housing = 200;
  cellState.resources.sugar = 500;
  const cellGame = mountGame(root(), { state: cellState, now: () => 1000 });
  cellGame.advance(5);
  expect(cellState.cells).toBeGreaterThanOrEqual(100);
  expect(cellState.milestones.shots).toContain("hundred-cells");

  const murmurState = newGame(2);
  murmurState.cells = 10;
  murmurState.housing = 10;
  murmurState.jobs.ponderer = 10;
  murmurState.murmursEver = 999;
  murmurState.resources.murmurs = 999;
  const murmurGame = mountGame(root(), { state: murmurState, now: () => 1000 });
  murmurGame.advance(2);
  expect(murmurState.murmursEver).toBeGreaterThanOrEqual(1000);
  expect(murmurState.milestones.shots).toContain("thousand-murmurs");
});

test("ui: Harvest Festival shows the final Chronicle page, credits and new Monarch lines", () => {
  const app = root();
  const state = newGame(26);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Writing in Foam");
  state.revealed.push("Fridge", "Chronicle");
  state.guardTarget = 5;
  state.permanent.festivalStarted = true;
  state.permanent.festivalMode = true;
  state.milestones.pages.push("harvest-festival");
  Object.assign(state.fridge, { shelf: 5, jar: 10, moldHp: 0.1 });

  const game = mountGame(app, { state, now: () => 1000 });
  const card = app.querySelector('[aria-labelledby="festival-title"]')!;
  expect(card).not.toBeNull();
  expect(card.textContent).toContain(text.festivalTitle);
  expect(card.textContent).toContain(text.festivalStory);
  expect(card.textContent).toContain(chroniclePageText["harvest-festival"]);
  expect(card.textContent).toContain(text.festivalCredits);

  control(app, text.festivalContinue).click();
  expect(card.isConnected).toBe(false);

  control(app, "Fridge").click();
  expect(app.textContent).toContain(text.festivalLocation);
  expect(app.textContent).toContain(text.festivalMonarchs[0]!.arrival);
  expect(app.textContent).not.toContain(text.monarchs[0]!.arrival);

  game.advance(0.1);
  expect(app.textContent).toContain(text.festivalMonarchs[0]!.fell);

  control(app, text.festivalModeToggle(true)).click();
  expect(state.permanent.festivalMode).toBe(false);
  expect(app.textContent).toContain(text.monarchs[0]!.fell);
  expect(app.textContent).not.toContain(text.festivalMonarchs[0]!.fell);
});

function accessibleName(app: HTMLElement, element: HTMLElement): string {
  const aria = element.getAttribute("aria-label")?.trim();
  if (aria) return aria;
  const labelledBy = element.getAttribute("aria-labelledby")?.trim();
  if (labelledBy) {
    const labelText = labelledBy.split(/\s+/).map(id => app.querySelector(`#${id}`)?.textContent?.trim() ?? "").join(" ").trim();
    if (labelText) return labelText;
  }
  if (element.id) {
    const explicit = app.querySelector(`label[for="${element.id}"]`)?.textContent?.trim();
    if (explicit) return explicit;
  }
  const wrapping = element.closest("label");
  if (wrapping) {
    const directText = Array.from(wrapping.childNodes)
      .filter(node => node.nodeType === 3 || (node instanceof HTMLElement && !node.matches("input, select, textarea, output")))
      .map(node => node.textContent?.trim() ?? "")
      .join(" ")
      .trim();
    if (directText) return directText;
  }
  return element.textContent?.trim() ?? "";
}

test("ui: every control is labelled and reachable", () => {
  const app = root();
  const state = newGame(27);
  state.revealed = [...TABS];
  state.research = [...RESEARCH_NAMES];
  state.bestShelf = 30;
  state.flavor = 250;
  state.activeTrial = "Rye";
  state.minute.raisin.pending = true;
  state.permanent.bakes = 20;
  state.permanent.mother = 100;
  state.permanent.spores = 50;
  state.permanent.festivalStarted = true;
  state.permanent.heritage.Lineage = 1;
  state.permanent.loaves.push({ id: 1, kind: "Boule", size: 10, motherClaimed: 20 });
  state.permanent.bakeryWindow.push({ slot: 0, loaf: { id: 2, kind: "Miche", size: 8, motherClaimed: 15 } });
  Object.assign(state.fridge, { shelf: 21, jar: 5, bankedMother: 30, losses: 3, lastLoss: { attack: 3, maxHp: 30 } });
  const firstStrain = discoverStrain(state, 5)!;
  const secondStrain = discoverStrain(state, 5)!;
  mountGame(app, { state, now: () => 1000 });

  for (const name of TABS) {
    control(app, name).click();
    const visibleControls = Array.from(app.querySelectorAll<HTMLElement>("button, input, select, textarea, a"))
      .filter(node => !node.closest("[hidden]"));
    for (const node of visibleControls) {
      expect(accessibleName(app, node), `missing label on <${node.tagName.toLowerCase()}> in ${name}`).not.toBe("");
      if (node.getAttribute("role") === "tab") {
        expect(node.tabIndex).toBe(node.getAttribute("aria-selected") === "true" ? 0 : -1);
      } else {
        expect(node.tabIndex, `unreachable <${node.tagName.toLowerCase()}> in ${name}`).toBeGreaterThanOrEqual(0);
      }
    }
  }

  control(app, "Jar").focus();
  control(app, "Jar").dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
  expect(document.activeElement).toBe(control(app, "Settings"));
  expect(control(app, "Settings").getAttribute("aria-selected")).toBe("true");

  control(app, "Settings").dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
  expect(document.activeElement).toBe(control(app, "Jar"));
  expect(control(app, "Jar").getAttribute("aria-selected")).toBe("true");

  control(app, "Strains").click();
  const panel = app.querySelector<HTMLElement>('[role="tabpanel"]')!;
  const strainCards = Array.from(panel.querySelectorAll<HTMLElement>(".strain-list .item"));
  expect(strainCards).toHaveLength(2);
  for (const card of strainCards) {
    for (const btn of Array.from(card.querySelectorAll("button"))) {
      const aria = btn.getAttribute("aria-label") ?? "";
      expect(aria).toMatch(new RegExp(`${firstStrain.strain.name}|${secondStrain.strain.name}`));
    }
  }

  const firstCard = strainCards.find(card => card.textContent?.includes(firstStrain.strain.name))!;
  const rerollBtn = firstCard.querySelector<HTMLButtonElement>("button")!;
  rerollBtn.focus();
  rerollBtn.click();
  expect(panel.contains(document.activeElement)).toBe(true);

  const updatedFirstCard = Array.from(panel.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(firstStrain.strain.name))!;
  const activateBtn = control(updatedFirstCard, text.strainActivate);
  activateBtn.focus();
  activateBtn.click();
  expect(panel.contains(document.activeElement)).toBe(true);

  const activeFirstCard = Array.from(panel.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(firstStrain.strain.name))!;
  const scrapBtn = Array.from(activeFirstCard.querySelectorAll<HTMLButtonElement>("button"))
    .find(btn => btn.textContent?.startsWith("Scrap"))!;
  scrapBtn.focus();
  scrapBtn.click();
  expect(panel.contains(document.activeElement)).toBe(true);
  expect(document.activeElement).not.toBe(document.body);
});

test("ui: numeric summaries expose keyboard-focusable exact value and source tooltips", () => {
  const app = root();
  const state = newGame(28);
  state.revealed = ["Jar", "Fridge", "Bake", "Heritage", "Strains", "Bakery", "Crumb Shots"];
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.bestShelf = 11;
  state.flavor = 250;
  Object.assign(state.fridge, { shelf: 11, bankedMother: 1234.5 });
  state.permanent.mother = 1234.5;
  state.permanent.spores = 1_500_000;
  state.permanent.loaves.push(
    { id: 1, kind: "Boule", size: 10, motherClaimed: 20 },
    { id: 2, kind: "Miche", size: 12, motherClaimed: 25 },
  );
  state.milestones.shots.push("fifty-feeds", "cold-tenth");
  mountGame(app, { state, now: () => 1000 });

  function checkSummary(tab: typeof TABS[number], expectedReading: string, expectedExact: string, expectedSource: string) {
    control(app, tab).click();
    const panel = app.querySelector<HTMLElement>('[role="tabpanel"]')!;
    const reading = Array.from(panel.querySelectorAll<HTMLOutputElement>(".reading-wrap output.reading"))
      .find(node => node.textContent?.includes(expectedReading));
    expect(reading, `missing .reading-wrap output.reading in ${tab}`).toBeDefined();
    expect(reading!.tabIndex).toBe(0);
    reading!.focus();
    expect(document.activeElement).toBe(reading);
    const tipId = reading!.getAttribute("aria-describedby");
    expect(tipId).toBeTruthy();
    const tip = panel.querySelector<HTMLElement>(`#${tipId!}`);
    expect(tip).not.toBeNull();
    expect(tip!.classList.contains("exact")).toBe(true);
    expect(tip!.textContent).toContain(expectedExact);
    expect(tip!.textContent).toContain(expectedSource);
  }

  checkSummary("Fridge", "1,234 Mother banked", "1234.5", text.bankedMotherSource);
  checkSummary("Bake", "1,234 Mother banked", "1234.5", text.bankedMotherSource);
  checkSummary("Heritage", "1,234 Mother available.", "1234.5", text.motherSource);
  checkSummary("Strains", "1.50M spores available.", "1500000", text.sporesSource);
  checkSummary("Bakery", "2 loaves on the rack.", "2", text.rackSource);
  checkSummary("Crumb Shots", "2 of 40 earned · +2% flour", "2 of 40", text.shotBonus);

  const hudItems = Array.from(app.querySelectorAll<HTMLElement>(".hud-bar .hud-item"));
  expect(hudItems.length).toBe(8);
  for (const item of hudItems) {
    expect(item.tabIndex).toBe(0);
    const tipId = item.getAttribute("aria-describedby");
    expect(tipId).toBeTruthy();
    const tip = app.querySelector<HTMLElement>(`#${tipId!}`);
    expect(tip).not.toBeNull();
    expect(tip!.classList.contains("exact")).toBe(true);
    expect(item.title).toBe(tip!.textContent);
  }
  expect(app.querySelector("#hud-exact-mother")?.textContent).toContain("1234.5 Mother");
  expect(app.querySelector("#hud-exact-mother")?.textContent).toContain(text.motherSource);
  expect(app.querySelector("#hud-exact-flavor")?.textContent).toContain("250 Flavor");
  expect(app.querySelector("#hud-exact-flavor")?.textContent).toContain(text.flavorSource);
  expect(app.querySelector("#hud-exact-shelf")?.textContent).toContain("Shelf 11, jar 1 of 10");
  expect(app.querySelector("#hud-exact-shelf")?.textContent).toContain(text.shelfSource);
});

test("ui: worker assignment supports instant buttons and keeps typed input across ticks", () => {
  const app = root();
  const state = newGame(29);
  state.revealed.push("Work");
  state.cells = 10;
  state.housing = 10;
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Work").click();
  expect(app.textContent).toContain(text.housingFull);

  const plus = app.querySelector<HTMLButtonElement>('button[aria-label="Add 1 Ponderer"]')!;
  const minus = app.querySelector<HTMLButtonElement>('button[aria-label="Remove 1 Ponderer"]')!;
  const maxBtn = app.querySelector<HTMLButtonElement>('button[aria-label="Assign max Ponderer"]')!;
  plus.click();
  expect(state.jobs.ponderer).toBe(1);
  minus.click();
  expect(state.jobs.ponderer).toBe(0);
  maxBtn.click();
  expect(state.jobs.ponderer).toBe(10);
  expect(app.textContent).toContain("10 assigned · +1 Murmurs/s");

  const input = app.querySelector<HTMLInputElement>("#job-ponderer")!;
  input.value = "0";
  control(app, "Assign Ponderer").click();
  expect(state.jobs.ponderer).toBe(0);

  input.focus();
  input.value = "3";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.blur();
  expect(document.activeElement).not.toBe(input);
  game.advance(0.5);
  expect(input.value).toBe("3");
  control(app, "Assign Ponderer").click();
  expect(state.jobs.ponderer).toBe(3);
  expect(app.textContent).toContain("3 assigned · +0.3 Murmurs/s");
  expect(app.querySelector(".hud-bar")?.textContent).toContain("(+0.3/s)");
  const millerPlus = app.querySelector<HTMLButtonElement>('button[aria-label="Add 1 Miller"]')!;
  millerPlus.click();
  expect(state.jobs.miller).toBe(1);
  expect(app.textContent).toContain("1 assigned · +0.4 Flour/s");
  expect(app.querySelector(".hud-bar")?.textContent).toContain("(+0.4/s)");
});

test("ui: persistent HUD and dismissible guide track opening progress across tabs", () => {
  const app = root();
  const state = newGame(30);
  const game = mountGame(app, { state, now: () => 1000 });
  const hud = app.querySelector<HTMLElement>(".hud-bar")!;
  const guide = app.querySelector<HTMLElement>(".guide-card")!;
  expect(hud.hidden).toBe(false);
  expect(guide.hidden).toBe(false);
  expect(guide.textContent).toContain(text.guidePremise);
  expect(guide.textContent).toContain(text.guideSteps.feed);
  const caption = app.querySelector<HTMLElement>(".scene-caption")!;
  expect(caption.textContent).toBe("Your sourdough jar · 10 / 10 cells · 0 / 500 Flour");
  expect(caption.tabIndex).toBe(0);
  const captionTipId = caption.getAttribute("aria-describedby");
  expect(captionTipId).toBe("scene-caption-exact");
  const captionTip = app.querySelector<HTMLElement>(`#${captionTipId!}`)!;
  expect(captionTip.classList.contains("exact")).toBe(true);
  expect(caption.title).toBe(captionTip.textContent);
  expect(captionTip.textContent).toContain("10 / 10 cells");
  expect(captionTip.textContent).toContain("0 / 500 Flour");
  expect(captionTip.textContent).toContain(text.cellsSource);
  expect(captionTip.textContent).toContain(resourceSources.flour);

  for (let i = 0; i < 5; i += 1) control(app, "Feed the jar").click();
  expect(app.querySelector('.panel [role="status"]')?.textContent).toBe("Added 5 flour.");
  expect(guide.textContent).toContain(text.guideSteps.ponderers);

  control(app, "Work").click();
  expect(app.querySelector('.panel [role="status"]')?.textContent).toBe("");
  expect(hud.textContent).toContain("Flour:");

  app.querySelector<HTMLButtonElement>('button[aria-label="Assign max Ponderer"]')!.click();
  game.advance(10.1);
  expect(control(app, "Murmurs").dataset.ready).toBe("true");
  expect(guide.textContent).toContain(text.guideSteps.diastase);
  control(app, "Murmurs").click();
  control(app, "Diastase").click();
  expect(guide.textContent).toContain(text.guideSteps.fermentation);
  const completed = app.querySelector<HTMLDetailsElement>("details.completed-research")!;
  expect(completed.querySelector("summary")?.textContent).toBe("Completed research (1)");
  expect(completed.textContent).toContain("Diastase");

  control(app, text.hideGuide).click();
  expect(guide.hidden).toBe(true);
  control(app, text.showGuide).click();
  expect(guide.hidden).toBe(false);
});

test("ui: Bakery preserves focus across ticks and Neglect explains blocked Feed", () => {
  const app = root();
  const state = newGame(31);
  state.revealed.push("Bakery");
  state.activeTrial = "Neglect";
  state.trialClass = "Neglect";
  state.milestones.shots.push("fifty-feeds");
  state.permanent.loaves.push({ id: 17, kind: "Boule", size: 10, motherClaimed: 37.5 });
  state.permanent.bakeryWindow.push({ slot: 0, loaf: { id: 18, kind: "Miche", size: 4, motherClaimed: 12 } });
  const game = mountGame(app, { state, now: () => 1000 });

  expect(control(app, "Feed the jar").disabled).toBe(true);
  expect(app.textContent).toContain(text.neglectFeedDisabled);

  const award = app.querySelector<HTMLElement>(".shot-award")!;
  expect(award.hidden).toBe(false);
  control(award, text.dismissShot).click();
  expect(award.hidden).toBe(true);

  control(app, "Bakery").click();
  const arrangementItems = Array.from(app.querySelectorAll<HTMLLIElement>('[role="tabpanel"] ul li'))
    .map(item => item.textContent ?? "");
  expect(arrangementItems.some(line => line.includes("The Market Stall · not yet completed: "))).toBe(true);
  for (const line of arrangementItems) expect(line).not.toContain("—");
  const slotBtn = control(app, "Window cell 1: Miche, size 4");
  slotBtn.focus();
  expect(document.activeElement).toBe(slotBtn);
  game.advance(0.5);
  expect(document.activeElement).toBe(slotBtn);

  slotBtn.click();
  const updatedSlot = control(app, "Window cell 1: Miche, size 4");
  expect(updatedSlot.getAttribute("aria-pressed")).toBe("true");
  control(app, text.bakerySellStart).click();
  expect(control(app, text.bakeryCancelSale).hidden).toBe(false);
  control(app, text.bakeryCancelSale).click();
  expect(control(app, text.bakerySellStart).hidden).toBe(false);
});

test("ui: Bake keeps selections across research and Strains focus avoids Reroll", () => {
  const app = root();
  const state = newGame(32);
  state.revealed.push("Bake", "Trials", "Strains", "Heritage");
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.bestShelf = 30;
  state.fridge.shelf = 11;
  state.permanent.bakes = 1;
  state.permanent.heritage.Memory = 4;
  state.permanent.heritage.Lineage = 1;
  state.permanent.mother = 5000;
  state.permanent.heritage.Appetite = 20;
  state.permanent.spores = 50;
  const firstStrain = discoverStrain(state, 5)!;
  const secondStrain = discoverStrain(state, 5)!;
  const game = mountGame(app, { state, now: () => 1000 });

  control(app, "Trials").click();
  control(app, text.openBakeTab).click();
  expect(control(app, "Bake").getAttribute("aria-selected")).toBe("true");

  const checkboxes = Array.from(app.querySelectorAll<HTMLInputElement>(".memory-option input"));
  for (const box of checkboxes) box.click();
  const choice = app.querySelector<HTMLSelectElement>('select[aria-label="Next batch"]')!;
  choice.value = "Neglect";
  choice.dispatchEvent(new Event("change", { bubbles: true }));
  control(app, "Bake this batch").click();

  state.research.push("Hydration");
  game.advance(0.1);
  expect(choice.value).toBe("Neglect");
  expect(control(app, "Confirm bake").hidden).toBe(false);

  const acidWall = Array.from(app.querySelectorAll<HTMLLabelElement>(".memory-option"))
    .find(label => label.textContent === "Acid Wall")!.querySelector("input")!;
  acidWall.click();
  expect(choice.value).toBe("");
  expect(app.querySelector('.panel [role="status"]')?.textContent).toBe(text.neglectDeselected);

  control(app, "Strains").click();
  const firstCard = Array.from(app.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(firstStrain.strain.name))!;
  const activate = control(firstCard, text.strainActivate);
  activate.focus();
  activate.click();
  expect(secondStrain.strain.name).toBeTruthy();
  const activeElement = document.activeElement as HTMLElement | null;
  expect(activeElement?.dataset.focusKey ?? "").not.toContain(":reroll:");

  control(app, "Heritage").click();
  const appetite = control(app, "Buy Appetite");
  const quote = app.querySelector(`#${appetite.getAttribute("aria-describedby")}`);
  expect(quote?.textContent).toBe("2,022 Mother");

  state.permanent.bakes = 20;
  state.revealed.push("Settings");
  control(app, "Settings").click();
  const target = app.querySelector<HTMLInputElement>('input[aria-label="Bake automatically at shelf"]')!;
  target.focus();
  target.value = "25";
  target.dispatchEvent(new Event("input", { bubbles: true }));
  target.blur();
  game.advance(0.5);
  expect(target.value).toBe("25");
  target.value = "9";
  target.dispatchEvent(new Event("change", { bubbles: true }));
  expect(app.querySelector('.panel [role="status"]')?.textContent).toBe(text.invalidBakeShelf(10));
});

test("ui: 10-step Baker's guide, Feed/Hear/Crumb Shot clarifications, and compact grid layout", () => {
  const app = root();
  const state = newGame(33);
  const game = mountGame(app, { state, now: () => 1000 });

  const hud = app.querySelector<HTMLElement>(".hud-bar")!;
  const layout = app.querySelector<HTMLElement>(".game-layout")!;
  const scene = app.querySelector<HTMLElement>(".scene")!;
  const guide = app.querySelector<HTMLElement>(".guide-card")!;
  expect(hud.nextElementSibling).toBe(layout);
  expect(scene.contains(guide)).toBe(true);

  expect(guide.textContent).toContain("Step 1 of 10: Wake the jar");
  expect(guide.textContent).toContain("You only need to click Feed to jump-start a batch");
  expect(app.querySelector(".feed-hint")?.textContent).toBe("Manual boost (+5 base flour per click). Assign Millers in Work for automatic flour.");
  expect(app.querySelector(".cell-story-note")?.textContent).toContain(text.cellThoughtNote);

  for (let i = 0; i < 5; i += 1) control(app, "Feed the jar").click();
  expect(guide.textContent).toContain("Step 2 of 10: Assign your first workers");
  control(app, "Work").click();
  expect(app.querySelectorAll(".jobs-grid > .item").length).toBeGreaterThanOrEqual(2);

  app.querySelector<HTMLButtonElement>('button[aria-label="Assign max Ponderer"]')!.click();
  game.advance(10.1);
  expect(guide.textContent).toContain("Step 3 of 10: Unlock Sugar");

  control(app, "Murmurs").click();
  expect(app.querySelectorAll(".cards-grid > .item").length).toBeGreaterThanOrEqual(1);
  control(app, "Diastase").click();
  expect(guide.textContent).toContain("Step 4 of 10: Unlock Building");
  expect(guide.textContent).toContain("10/10 cells");

  game.advance(25);
  control(app, "Fermentation").click();
  expect(guide.textContent).toContain("Step 5 of 10: Grow your jar");

  control(app, "Build").click();
  expect(app.querySelectorAll(".cards-grid > .item").length).toBeGreaterThanOrEqual(2);

  state.resources.rise = 10;
  game.advance(0);
  control(app, "Buy Bubble").click();
  state.cells = 11;
  game.advance(0);
  expect(guide.textContent).toContain("Step 6 of 10: Unlock the Fridge");

  state.research.push("Symbiosis", "Acid Wall");
  game.advance(0);
  expect(guide.textContent).toContain("Step 7 of 10: Send Guards into the Fridge");

  state.bestShelf = 5;
  game.advance(0);
  expect(guide.textContent).toContain("Step 8 of 10: Bank your first Mother");

  state.bestShelf = 10;
  game.advance(0);
  expect(guide.textContent).toContain("Step 9 of 10: Bake your first batch (Prestige)");
  expect(guide.textContent).toContain("permanently keeping Mother");

  state.permanent.bakes = 1;
  state.revealed.push("Heritage", "Trials");
  game.advance(0);
  expect(guide.textContent).toContain("Step 10 of 10: Spend Heritage & place your first Loaf");
  control(app, "Heritage").click();
  expect(app.querySelectorAll(".cards-grid > .item").length).toBeGreaterThan(2);
  control(app, "Trials").click();
  expect(app.querySelectorAll(".cards-grid > .item").length).toBe(TRIAL_NAMES.length);

  state.permanent.heritage.Appetite = 1;
  game.advance(0);
  expect(guide.textContent).toContain("After your first bake:");

  state.research.push("Autolyse");
  control(app, "Jar").click();
  expect(app.querySelector(".feed-hint")?.textContent).toBe("Manual boost (+10 base flour per click). Assign Millers in Work for automatic flour.");

  state.milestones.counts.feeds = 50;
  updateMilestones(state);
  game.advance(0);
  expect(app.querySelector('.shot-award [role="status"]')?.textContent).toBe("Crumb Shot earned: An old trick.");
  expect(app.querySelector(".shot-award .shot-award-detail")?.textContent).toBe("Achievement unlocked (+1% permanent flour bonus).");
  expect(text.invalidBakeShelf(10)).toBe("Enter a shelf between 10 and 2,000.");
});

test("ui: live observe triggers baker timer only on visible active writer ticks and preserves createProgress saveCounter", async () => {
  const earlyApp = root();
  const earlyState = newGame(916);
  earlyState.permanent.bakes = 20;
  earlyState.fridge.shelf = 10;
  earlyState.fridge.moldHp = 600;
  earlyState.lastSeenMs = 1000;
  earlyState.automation.bakersTimer = true;
  earlyState.automation.bakeShelf = 10;
  const earlyCommit = vi.fn(() => true);
  const earlyGame = mountGame(earlyApp, { state: earlyState, now: () => 1000, commitBake: earlyCommit });
  earlyGame.observe(1100);
  expect(earlyCommit).not.toHaveBeenCalled();

  const hiddenApp = root();
  const hiddenState = newGame(917);
  hiddenState.permanent.bakes = 20;
  hiddenState.fridge.shelf = 11;
  hiddenState.lastSeenMs = 1000;
  hiddenState.automation.bakersTimer = true;
  hiddenState.automation.bakeShelf = 10;
  const hiddenCommit = vi.fn(() => true);
  const hiddenGame = mountGame(hiddenApp, { state: hiddenState, now: () => 1000, commitBake: hiddenCommit });
  hiddenGame.observe(1100, false);
  expect(hiddenCommit).not.toHaveBeenCalled();
  hiddenGame.setAccess("reader");
  hiddenGame.observe(1200, true);
  expect(hiddenCommit).not.toHaveBeenCalled();
  hiddenGame.setAccess("writer");
  const awaySummary = hiddenGame.observe(100_000, true);
  expect(awaySummary).not.toBeNull();
  expect(hiddenCommit).not.toHaveBeenCalled();

  const mockApp = root();
  const mockState = newGame(918);
  mockState.permanent.bakes = 20;
  mockState.fridge.shelf = 11;
  mockState.lastSeenMs = 1000;
  mockState.automation.bakersTimer = true;
  mockState.automation.bakeShelf = 10;
  const mockCommit = vi.fn(() => true);
  const mockGame = mountGame(mockApp, { state: mockState, now: () => 1000, commitBake: mockCommit });
  mockGame.observe(1100, true);
  expect(mockCommit).toHaveBeenCalledTimes(1);
  expect(mockGame.snapshot().permanent.bakes).toBe(21);

  const disk = new Map<string, string>();
  let now = 10_000;
  let accessMode = "starting";
  const realState = newGame(919);
  realState.permanent.bakes = 20;
  realState.fridge.shelf = 11;
  realState.fridge.bankedMother = 25;
  realState.lastSeenMs = now;
  realState.automation.bakersTimer = true;
  realState.automation.bakeShelf = 10;
  const realApp = root();
  const realGame = mountGame(realApp, {
    state: realState,
    now: () => now,
    clockNow: () => now,
    manageProgress: true,
    commitBake: incoming => progress.commitBake(incoming),
    resetProgress: fresh => progress.resetProgress(fresh),
    rebaseClock: () => progress.rebaseClock(),
  });
  const progress = createProgress({
    storage: () => ({ getItem: key => disk.get(key) ?? null, setItem: (key, value) => { disk.set(key, value); } }),
    now: () => now,
    claim: async () => () => undefined,
    requestHandoff: () => undefined,
    snapshot: realGame.snapshot,
    accept: realGame.accept,
    access: mode => { accessMode = mode; realGame.setAccess(mode); },
    warning: realGame.warn,
  });
  expect(await progress.start()).toBe(true);
  now += 100;
  expect(realGame.observe(now, true)).toBeNull();
  expect(accessMode).toBe("writer");
  expect(realGame.snapshot().permanent.bakes).toBe(21);
  expect(realGame.snapshot().permanent.loaves).toHaveLength(1);
  expect(realGame.snapshot().saveCounter).toBe(1);
  expect(progress.save()).toBe(true);
  expect(progress.save()).toBe(true);
  expect(accessMode).toBe("writer");
  expect(realGame.snapshot().saveCounter).toBe(3);
  const reloaded = deserialise(disk.get(SAVE_KEY)!);
  expect(reloaded.ok).toBe(true);
  if (reloaded.ok) {
    expect(reloaded.state.permanent.loaves).toHaveLength(1);
    expect(reloaded.state.saveCounter).toBe(3);
  }
});

test("ui: future lastSeenMs shows clock recovery notice and Rebase clock to now resumes cleanly", async () => {
  const disk = new Map<string, string>();
  let now = 100_000;
  const stalled = newGame(77);
  stalled.lastSeenMs = 500_000;
  stalled.jobs.miller = 1;
  const app = root();
  const game = mountGame(app, {
    state: stalled,
    now: () => now,
    clockNow: () => now,
    manageProgress: true,
    resetProgress: fresh => progress.resetProgress(fresh),
    rebaseClock: () => progress.rebaseClock(),
  });
  const progress = createProgress({
    storage: () => ({ getItem: key => disk.get(key) ?? null, setItem: (key, value) => { disk.set(key, value); } }),
    now: () => now,
    claim: async () => () => undefined,
    requestHandoff: () => undefined,
    snapshot: game.snapshot,
    accept: game.accept,
    access: mode => game.setAccess(mode),
    warning: game.warn,
  });
  expect(await progress.start()).toBe(true);

  const notice = app.querySelector<HTMLElement>('.clock-notice[role="alert"]')!;
  expect(notice.hidden).toBe(false);
  expect(notice.textContent).toContain("ahead of system time");
  game.observe(100_100, true);
  expect(game.snapshot().ticks).toBe(0);

  control(notice, "Rebase clock to now").click();
  expect(notice.hidden).toBe(true);
  expect(game.snapshot().lastSeenMs).toBe(100_000);
  expect(game.snapshot().flavor).toBe(0);
  expect(game.snapshot().ticks).toBe(0);

  now = 100_200;
  game.observe(now, true);
  expect(game.snapshot().ticks).toBe(2);
  expect(game.snapshot().lastSeenMs).toBe(100_200);

  game.snapshot().lastSeenMs = 999_000;
  game.snapshot().revealed.push("Settings");
  game.advance(0);
  control(app, "Settings").click();
  control(app, "Reset save").click();
  control(app, "Confirm hard reset").click();
  await Promise.resolve();
  await Promise.resolve();
  expect(game.snapshot().lastSeenMs).toBe(now);
  expect(notice.hidden).toBe(true);
  now += 200;
  game.observe(now, true);
  expect(game.snapshot().ticks).toBe(2);
});

test("ui: Ancient and Legendary strains confirm scrap while Common keeps 1-click scrap", () => {
  const app = root();
  const state = newGame(4);
  state.revealed.push("Strains");
  const common = { id: 1, name: "Common Rye", tier: "Common" as const, bonuses: [{ kind: "flour" as const, percent: 3 }], rerolls: 0 };
  const ancient = { id: 2, name: "Ancient Spelt", tier: "Ancient" as const, bonuses: [{ kind: "growth" as const, percent: 15 }], rerolls: 0 };
  const legendary = { id: 3, name: "Legendary Emmer", tier: "Legendary" as const, bonuses: [{ kind: "mother" as const, percent: 25 }], rerolls: 0 };
  state.permanent.strainShelf.push(common, ancient, legendary);
  const game = mountGame(app, { state, now: () => 1000 });
  control(app, "Strains").click();

  const findCard = (name: string) => Array.from(app.querySelectorAll<HTMLElement>(".strain-list .item"))
    .find(card => card.textContent?.includes(name))!;

  control(findCard("Common Rye"), "Scrap (+1 spore)").click();
  expect(state.permanent.spores).toBe(1);
  expect(state.permanent.strainShelf.map(s => s.id)).toEqual([2, 3]);

  control(findCard("Ancient Spelt"), "Scrap (+4 spores)").click();
  expect(state.permanent.spores).toBe(1);
  expect(state.permanent.strainShelf.map(s => s.id)).toEqual([2, 3]);
  const confirmCard = findCard("Ancient Spelt");
  expect(confirmCard.textContent).toContain("Ancient Spelt");
  expect(confirmCard.textContent).toContain("Ancient");
  expect(confirmCard.textContent).toContain("4 spores");
  control(confirmCard, "Cancel").click();
  expect(state.permanent.strainShelf.map(s => s.id)).toEqual([2, 3]);
  expect(state.permanent.spores).toBe(1);

  control(findCard("Ancient Spelt"), "Scrap (+4 spores)").click();
  control(findCard("Ancient Spelt"), "Confirm scrap").click();
  expect(state.permanent.spores).toBe(5);
  expect(state.permanent.strainShelf.map(s => s.id)).toEqual([3]);

  control(findCard("Legendary Emmer"), "Scrap (+5 spores)").click();
  expect(findCard("Legendary Emmer").textContent).toContain("Confirm scrap");
  game.accept(structuredClone(state));
  expect(findCard("Legendary Emmer").textContent).not.toContain("Confirm scrap");
  expect(state.permanent.spores).toBe(5);
});

test("ui: Sourer displays +0.2 Tang/s matching tick delta and Bake/Trials agree on Salt and Neglect", () => {
  const app = root();
  const state = newGame(5);
  state.revealed.push("Work", "Bake", "Trials");
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall");
  state.bestShelf = 40;
  state.fridge.shelf = 11;
  state.permanent.heritage.Memory = 4;
  state.resources.sugar = 100;
  state.hydration = 1;
  state.jobs.sourer = 1;

  const tickCheck = structuredClone(state);
  step(tickCheck, 1);
  expect(tickCheck.resources.tang - state.resources.tang).toBeCloseTo(0.2, 10);

  mountGame(app, { state, now: () => 1000 });
  control(app, "Work").click();
  expect(app.textContent).toContain("1 assigned · −0.3 Sugar/s → +0.2 Tang/s");
  expect(app.querySelector(".hud-bar")?.textContent).toContain("(+0.2/s)");

  control(app, "Trials").click();
  expect(app.textContent).toContain("Growth runs at ×0.4 (60% slower).");
  expect(app.textContent).toContain("Feed and Ponderers are disabled. Keep Diastase, Fermentation, Symbiosis, Acid Wall in Memory to begin.");

  control(app, "Bake").click();
  const choice = app.querySelector<HTMLSelectElement>('select[aria-label="Next batch"]')!;
  choice.value = "Salt";
  choice.dispatchEvent(new Event("change", { bubbles: true }));
  expect(app.textContent).toContain("Growth runs at ×0.4 (60% slower).");
  expect(app.textContent).not.toContain("40% slower");

  for (const box of Array.from(app.querySelectorAll<HTMLInputElement>(".memory-option input"))) box.click();
  choice.value = "Neglect";
  choice.dispatchEvent(new Event("change", { bubbles: true }));
  expect(app.textContent).toContain("Feed and Ponderers are disabled. Keep Diastase, Fermentation, Symbiosis, Acid Wall in Memory to begin.");
  expect(app.textContent).not.toContain("Flour cannot be spent");
});

test("ui: Bakery window displays bottom-to-top rows and places loaves visually to trigger The Tower", () => {
  const app = root();
  const state = newGame(6);
  state.revealed.push("Bakery");
  state.permanent.bakes = 35;
  for (let size = 1; size <= 6; size += 1) {
    state.permanent.loaves.push({ id: size, kind: "Boule", size, motherClaimed: 10 * size });
  }
  mountGame(app, { state, now: () => 1000 });
  control(app, "Bakery").click();

  const cells = Array.from(app.querySelectorAll<HTMLButtonElement>(".bakery-window button"));
  expect(cells).toHaveLength(36);
  expect(cells[0]?.dataset.bakeryFocus).toBe("slot-30");
  expect(cells[0]?.textContent).toBe("Empty window cell 31");
  expect(cells[30]?.dataset.bakeryFocus).toBe("slot-0");
  expect(cells[30]?.textContent).toBe("Empty window cell 1");

  const visualBottomToTopSlots = ["Empty window cell 1", "Empty window cell 7", "Empty window cell 13", "Empty window cell 19", "Empty window cell 25", "Empty window cell 31"];
  for (let i = 0; i < 6; i += 1) {
    const size = i + 1;
    control(app, `Loaf ${size}: size ${size} Boule`).click();
    control(app, visualBottomToTopSlots[i]!).click();
  }
  expect(state.permanent.arrangements).toContain("The Tower");
});

test("ui: guideHidden persists independently of saves, Step 10 waits for loaf placement, Work/guide expose Free 1 worker, and tabs carry group metadata", () => {
  expect(readGuideHidden()).toBe(false);
  localStorage.setItem("levain.guideHidden", "1");
  expect(readGuideHidden()).toBe(true);
  localStorage.removeItem("levain.guideHidden");
  vi.spyOn(localStorage, "getItem").mockImplementationOnce(() => { throw new Error("blocked"); });
  expect(readGuideHidden()).toBe(false);

  let savedHidden = false;
  const app1 = root();
  const state1 = newGame(70);
  state1.revealed.push("Work", "Heritage", "Bakery");
  state1.housing = 15;
  state1.jobs.ponderer = 7;
  state1.jobs.miller = 3;
  const game1 = mountGame(app1, {
    state: state1,
    now: () => 1000,
    guideHidden: savedHidden,
    saveGuideHidden: hidden => { savedHidden = hidden; },
  });

  // Zero-idle constraint notice appears in guide and Work tab, and Free 1 worker frees from largest job (ponderer 7 -> 6).
  const guide1 = app1.querySelector<HTMLElement>(".guide-card")!;
  const guideConstraint = guide1.querySelector<HTMLElement>(".guide-constraint")!;
  expect(guideConstraint.hidden).toBe(false);
  expect(guideConstraint.textContent).toContain(text.zeroIdleGrowth);

  control(app1, "Work").click();
  const panelNotice = app1.querySelector<HTMLElement>(".panel .constraint-notice")!;
  expect(panelNotice.hidden).toBe(false);
  expect(panelNotice.textContent).toContain(text.zeroIdleGrowth);
  control(panelNotice, text.freeWorker).click();
  expect(state1.jobs.ponderer).toBe(6);
  expect(state1.jobs.miller).toBe(3);
  expect(panelNotice.hidden).toBe(true);
  expect(guideConstraint.hidden).toBe(true);

  // Toggle Hide guide -> persists via saveGuideHidden and survives accept() (imported save).
  control(app1, text.hideGuide).click();
  expect(savedHidden).toBe(true);
  expect(guide1.hidden).toBe(true);
  game1.accept(newGame(71));
  expect(guide1.hidden).toBe(true);

  // Remount with savedHidden = true starts hidden, and Step 10 stays active until Heritage bought AND loaf placed.
  const app2 = root();
  const state2 = newGame(72);
  state2.permanent.bakes = 1;
  state2.permanent.heritage.Appetite = 1;
  state2.permanent.loaves.push({ id: 1, kind: "Boule", size: 10, motherClaimed: 10 });
  state2.revealed = [...TABS];
  const game2 = mountGame(app2, { state: state2, now: () => 1000, guideHidden: savedHidden });
  const guide2 = app2.querySelector<HTMLElement>(".guide-card")!;
  expect(guide2.hidden).toBe(true);
  control(app2, text.showGuide).click();
  expect(guide2.textContent).toContain("Step 10 of 10:");

  control(app2, "Bakery").click();
  control(app2, "Loaf 1: size 10 Boule").click();
  control(app2, "Empty window cell 1").click();
  expect(guide2.textContent).toContain("After your first bake:");

  // Tab group attributes match all 6 categories and group transitions mark data-group-start.
  const tabEls = Array.from(app2.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  expect(tabEls.map(t => t.textContent)).toEqual([...TABS]);
  expect(tabEls.map(t => t.dataset.group)).toEqual([
    "batch", "batch", "batch", "batch",
    "fridge",
    "progress", "progress", "progress", "progress",
    "bakery",
    "album", "album",
    "settings",
  ]);
  expect(tabEls.filter(t => t.dataset.groupStart === "true").map(t => t.textContent)).toEqual([
    "Fridge", "Bake", "Bakery", "Chronicle", "Settings",
  ]);
  void game2;
});

test("bakery: shelf renders distinct theme-only loaf SVGs, size scaling, placing state, and arrangements guide", () => {
  const app = root();
  const state = newGame(42);
  state.revealed.push("Bakery");
  state.permanent.bakes = 35;
  state.permanent.arrangements.push("The Market Stall");
  LOAF_KINDS.forEach((kind, index) => {
    state.permanent.bakeryWindow.push({
      slot: index,
      loaf: { id: index + 1, kind, size: index === 0 ? 1 : index === 6 ? 200 : 10, motherClaimed: 20 },
    });
  });
  state.permanent.loaves.push({ id: 99, kind: "Boule", size: 15, motherClaimed: 30 });
  mountGame(app, { state, now: () => 1000 });
  control(app, "Bakery").click();

  const windowEl = app.querySelector<HTMLElement>(".bakery-window")!;
  expect(windowEl.dataset.placing).toBeUndefined();

  const svgs = Array.from(windowEl.querySelectorAll<SVGElement>(".loaf-art"));
  expect(svgs).toHaveLength(LOAF_KINDS.length);
  const markupSet = new Set<string>();
  for (const svg of svgs) {
    expect(svg.getAttribute("viewBox")).toBe("0 0 48 32");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    const serialized = svg.innerHTML;
    expect(serialized).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    markupSet.add(serialized);
  }
  expect(markupSet.size).toBe(LOAF_KINDS.length);

  const smallestSvg = windowEl.querySelector<SVGElement>('[data-bakery-focus="slot-0"] .loaf-art')!;
  const largestSvg = windowEl.querySelector<SVGElement>('[data-bakery-focus="slot-6"] .loaf-art')!;
  const smallestScale = Number.parseFloat(smallestSvg.style.getPropertyValue("--loaf-scale"));
  const largestScale = Number.parseFloat(largestSvg.style.getPropertyValue("--loaf-scale"));
  expect(smallestScale).toBe(0.85);
  expect(largestScale).toBe(1.15);

  const guide = app.querySelector<HTMLElement>(".bakery-arrangements-guide")!;
  expect(guide.textContent).toContain("1 of 8 discovered");

  const rackLoaf = control(app, "Loaf 99: size 15 Boule");
  rackLoaf.click();
  expect(windowEl.dataset.placing).toBe("true");

  control(app, "Place selected loaf").click();
  expect(windowEl.dataset.placing).toBeUndefined();

  expect(guide.textContent).toContain("2 of 8 discovered");
  const guideItems = Array.from(guide.querySelectorAll<HTMLElement>(".bakery-guide-item"));
  expect(guideItems).toHaveLength(BAKERY_ARRANGEMENTS.length);
  expect(guideItems[0]?.dataset.earned).toBe("true");
  expect(guideItems[0]?.textContent).toContain("✓ The Market Stall");
  expect(guideItems[1]?.dataset.earned).toBe("false");
  expect(guideItems[1]?.textContent).toContain("The Bread Line:");
  expect(guideItems[6]?.dataset.earned).toBe("true");
  expect(guideItems[6]?.textContent).toContain("✓ The Sampler");
});

test("ui: desktop shell unifies app header, collapses guide Why details, and frames Jar and Work workspaces", () => {
  const app = root();
  const state = newGame(88);
  state.revealed.push("Work");
  let now = 10 * UTC_DAY_MS + 1000;
  const game = mountGame(app, { state, now: () => now });

  const header = app.querySelector<HTMLElement>("header.app-header.hud-bar")!;
  expect(header).not.toBeNull();
  expect(header.querySelector(".app-header-top h1")?.textContent).toBe("Levain");
  expect(header.querySelector(".app-header-top .hud-metrics")).not.toBeNull();
  expect(header.querySelector(".hud-goal-row .guide-toggle")).not.toBeNull();
  expect(header.nextElementSibling).toBe(app.querySelector(".game-layout"));

  const whyDetails = app.querySelector<HTMLDetailsElement>(".guide-card details.guide-why-details")!;
  expect(whyDetails).not.toBeNull();
  expect(whyDetails.open).toBe(false);
  expect(whyDetails.querySelector("summary")?.textContent).toBe(text.guideWhyToggle);
  expect(whyDetails.querySelector(".guide-why")?.textContent).toBe(text.guideWhy(text.guideWhys.ponderers));

  const controls = app.querySelector<HTMLElement>(".game-controls")!;
  expect(controls.querySelector(".workspace-header [role='tablist']")).not.toBeNull();
  expect(controls.querySelector(".workspace-footer .shot-award")).not.toBeNull();

  const panel = controls.querySelector<HTMLElement>('[role="tabpanel"]')!;
  expect(panel.querySelectorAll(".metrics .metric-card dt")).toHaveLength(2);
  expect(panel.querySelector(".jar-action-card .jar-action-main button.primary")?.textContent).toBe(text.feed);
  expect(panel.querySelector(".jar-action-card .feed-hint")?.textContent).toContain("Manual boost");
  const dailyCard = panel.querySelector<HTMLElement>(".jar-daily-card")!;
  expect(dailyCard.hidden).toBe(true);
  const feastRow = panel.querySelector<HTMLElement>(".jar-feast-row")!;
  expect(feastRow.hidden).toBe(true);
  expect(panel.querySelector(".cell-story-note.jar-story-row button")?.textContent).toBe("Hear a cell");

  state.fridge.shelf = 20;
  state.bestShelf = 20;
  game.advance(0.1);
  expect(dailyCard.hidden).toBe(false);
  expect(dailyCard.querySelector("button")?.textContent).toBe(text.dailyUse);
  expect(feastRow.hidden).toBe(false);

  control(app, "Work").click();
  const assignButtons = Array.from(panel.querySelectorAll<HTMLButtonElement>(".jobs-grid .job-assign"));
  expect(assignButtons).toHaveLength(2);
  expect(assignButtons.map(btn => btn.textContent)).toEqual(["Assign Miller", "Assign Ponderer"]);
});

test("ui: dynamic guide-tip coaches live states and guide-jump switches tabs", () => {
  const app = root();
  const state = newGame(90);
  state.revealed.push("Work");
  const game = mountGame(app, { state, now: () => 1000 });

  const tip = app.querySelector<HTMLElement>(".guide-card .guide-tip")!;
  const jump = app.querySelector<HTMLButtonElement>(".guide-card .guide-jump")!;
  expect(tip.textContent).toContain("2–4 Ponderers");
  expect(jump.hidden).toBe(false);
  expect(jump.textContent).toBe("Open Work →");

  jump.click();
  expect(control(app, "Work").getAttribute("aria-selected")).toBe("true");
  expect(jump.hidden).toBe(true);

  // Affordable building tip
  state.jobs.ponderer = 3;
  state.research.push("Diastase", "Fermentation");
  state.revealed.push("Murmurs", "Build");
  state.resources.rise = 10;
  game.advance(0);
  expect(tip.textContent).toContain("Bubble (+5 housing)");
  expect(jump.hidden).toBe(false);
  expect(jump.textContent).toBe("Open Build →");
  jump.click();
  expect(control(app, "Build").getAttribute("aria-selected")).toBe("true");
  expect(jump.hidden).toBe(true);

  // Affordable mid-run research tip
  state.resources.rise = 0;
  state.research.push("Symbiosis");
  state.resources.murmurs = 200;
  game.advance(0);
  expect(tip.textContent).toContain("Stretch and Fold (×1.5 job output)");
  expect(jump.hidden).toBe(false);
  expect(jump.textContent).toBe("Open Murmurs →");
  jump.click();
  expect(control(app, "Murmurs").getAttribute("aria-selected")).toBe("true");

  // Idle cells tip when housing has room
  state.resources.murmurs = 0;
  state.housing = 15;
  state.cells = 11;
  game.advance(0);
  expect(tip.textContent).toContain("8 idle cells");
  expect(jump.textContent).toBe("Open Work →");

  // Morale stop tip
  state.research.push("Acid Wall");
  state.revealed.push("Fridge");
  state.guardTarget = 2;
  Object.assign(state.fridge, { losses: 3, lastLoss: { attack: 3, maxHp: 30 } });
  game.advance(0);
  expect(tip.textContent).toContain("Morale stopped after 3 losses");
  expect(jump.textContent).toBe("Open Fridge →");

  // Shelf 5-9 reminder tip
  state.fridge.losses = 0;
  state.fridge.lastLoss = null;
  state.jobs.miller = 6;
  state.fridge.shelf = 5;
  state.bestShelf = 5;
  game.advance(0);
  expect(tip.textContent).toContain("Every Shelf 5+ Crock banks Mother");
  expect(tip.textContent).toContain("Shelf 10 to unlock Bake");

  // Ready to bake (Prestige) tip
  state.fridge.shelf = 11;
  state.bestShelf = 10;
  state.revealed.push("Bake");
  game.advance(0);
  expect(tip.textContent).toContain("Ready to Prestige!");
  expect(jump.textContent).toBe("Open Bake →");

  // Post-bake Heritage -> Bakery coaching
  state.permanent.bakes = 1;
  state.permanent.loaves.push({ id: 1, kind: "Boule", size: 10, motherClaimed: 20 });
  state.revealed.push("Heritage", "Bakery");
  game.advance(0);
  expect(jump.textContent).toBe("Open Heritage →");
  state.permanent.heritage.Appetite = 1;
  game.advance(0);
  expect(jump.textContent).toBe("Open Bakery →");
  expect(tip.textContent).toContain("Bakery");

  // Unplaced loaf after first loaf is already in window -> guideTipLoafWaiting fires
  state.permanent.bakeryWindow.push({ slot: 0, loaf: state.permanent.loaves.pop()! });
  state.permanent.loaves.push({ id: 2, kind: "Boule", size: 12, motherClaimed: 25 });
  game.advance(0);
  expect(tip.textContent).toContain("unplaced loaf on the rack");
  expect(jump.textContent).toBe("Open Bakery →");
});

test("ui: Work hides premature Build warning before Build unlocks and top-bar goal avoids duplicate Murmurs wording", () => {
  const app = root();
  const state = newGame(91);
  state.peakFlour = 25;
  state.murmursEver = 0.5;
  state.revealed.push("Work");
  const game = mountGame(app, { state, now: () => 1000 });

  expect(app.querySelector(".hud-goal-text")?.textContent).toBe("Next goal: 0.5 of 1 murmurs to open Murmurs");

  control(app, "Work").click();
  const housingWarn = app.querySelector<HTMLElement>(".panel .housing-warning")!;
  const earlyNote = app.querySelector<HTMLElement>(".panel .early-housing-note")!;
  expect(housingWarn.hidden).toBe(true);
  expect(earlyNote.hidden).toBe(false);
  expect(earlyNote.textContent).toBe("Cells stay at 10/10 until you research Fermentation and unlock Build.");
  expect(app.querySelectorAll(".jobs-grid .job-controls")).toHaveLength(2);

  state.revealed.push("Build");
  game.advance(0);
  expect(housingWarn.hidden).toBe(false);
  expect(earlyNote.hidden).toBe(true);
});

test("ui: Fridge shows Doctrine preview banner and Morale-stop recovery hint with gear and guard targets", () => {
  const app = root();
  const state = newGame(92);
  state.research.push("Diastase", "Fermentation", "Symbiosis", "Acid Wall", "Writing in Foam");
  state.revealed.push("Fridge");
  state.tallies.thought = 10;
  state.ticks = DOCTRINE_PREVIEW_TICK;
  state.guardTarget = 2;
  state.resources.tang = 20;
  Object.assign(state.fridge, { shelf: 1, jar: 1, moldHp: 450, losses: 3, lastLoss: { attack: 3, maxHp: 30 } });
  const game = mountGame(app, { state, now: () => 1000 });

  control(app, "Fridge").click();
  const doctrineBanner = app.querySelector<HTMLElement>(".fridge-doctrine")!;
  expect(doctrineBanner.hidden).toBe(false);
  expect(doctrineBanner.textContent).toContain("The cells lean toward");

  const recovery = app.querySelector<HTMLElement>(".fridge-recovery")!;
  expect(recovery.hidden).toBe(false);
  expect(recovery.textContent).toContain("450 / 600 HP");
  expect(recovery.textContent).toContain("Acid Spears");
  expect(recovery.textContent).toContain("20 Tang");
  expect(recovery.textContent).toContain("2 → 2.2");
  expect(recovery.textContent).toContain("Guard target to 4 (+2 more guards)");
  const recoveryParagraphs = recovery.querySelectorAll("p");
  expect(recoveryParagraphs[0]?.title).toContain("450 / 600 HP");
  expect(recoveryParagraphs[1]?.title).toContain("20 Tang");

  state.ticks = DOCTRINE_FINISH_TICK - 1;
  game.advance(0.1);
  expect(state.doctrine).not.toBeNull();
  expect(doctrineBanner.hidden).toBe(true);
});
