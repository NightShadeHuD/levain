import { Window } from "happy-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { exportText, importText } from "../src/core/save";
import { newGame } from "../src/core/state";
import { discoverStrain } from "../src/core/strains";
import { activeClock } from "../src/ui/clock";
import { mountGame } from "../src/ui/view";
import { CELL_THOUGHT_BASE, CELL_THOUGHT_CATALOG, cellThoughtLines, crumbShotText, chroniclePageText } from "../src/ui/text";
import { CRUMB_SHOTS, CHRONICLE_PAGES } from "../src/core/data";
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
