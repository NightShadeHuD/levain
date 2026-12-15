import { discard, feed, setHydration } from "../core/actions";
import { awayCapSeconds, observeTime, type AwaySummary } from "../core/away";
import { bake, bakerTimerReady, quoteBake } from "../core/bake";
import { bakeryDailyFactor, bakeryKeepsakeSlots, bakerySlotLimit, loafBonuses, moveLoaf, sellLoaf, setFestivalMode } from "../core/bakery";
import { nextGoal } from "../core/goal";
import { buildingPrices, buy, buyMax } from "../core/buildings";
import { canAfford } from "../core/cost";
import {
  AUTOLYSE_MULTIPLIER, AUTOLYSE_RESEARCH, BAKE_ELIGIBLE_SHELF, BAKE_FLAVOR_CAP, BAKERY_SIDE, BAKERY_RACK_LIMIT, BAKERY_ARRANGEMENTS, BUILDINGS, BUILDING_NAMES, CRUMB_SHOTS, DISCARD_PERCENTS, DOCTRINE_PREVIEW_TICK,
  FEED_FLOUR, GEAR_NAMES, HERITAGE, HERITAGE_NAMES, HYDRATION_SCALE, JOB_REQUIREMENTS,
  MAX_HYDRATION, MIN_HYDRATION, FORAY_JARS, FORAY_RESEARCH, MONARCH_NAMES, MORALE_STRENGTH_FACTOR, MOTHER_FIRST_SHELF, PERCENT_SCALE,
  RESEARCH, RESEARCH_NAMES, RESOURCE_NAMES, SAVE_MAX_BYTES, SECONDS_PER_MINUTE, MICROS_PER_SECOND, STARTING_CELLS,
  STEP_MICROS, STEP_SECONDS, STRAIN_SHELF_LIMIT, TANG_HYDRATION_BASE, VALUE_CAP, WORKER_JOBS, TRIAL_NAMES, TRIAL_OPEN_SHELF, TRIAL_TARGET_SHELF,
  type BuildingName, type CrumbShotId, type HeritageName, type Job, type LoafKind, type ResearchName, type Tab, type Trial,
} from "../core/data";
import { projectedDoctrine } from "../core/doctrine";
import { formatAmount, formatCost, type NumberStyle } from "../core/format";
import { buyGear, clearedShelf, forayCost, gearCost, mayBake, mayOverrideMorale, mayStartForay,
  moraleAllows, overrideMorale, proposedSquad, startForay } from "../core/fridge";
import { buyHeritage, heritageBonus, heritageCost, heritageUnlocked, retainedResearch } from "../core/heritage";
import { assign, idleCells, jobRates } from "../core/jobs";
import { claimRaisin } from "../core/raisins";
import { buyResearch, buyTreatise, hasResearch, researchCost, treatiseCost, treatisesUnlocked } from "../core/research";
import { isShown, unlockedTrials, visibleTabs } from "../core/reveal";
import { exportText, importText, serialise } from "../core/save";
import { committedGuards, newGame, workerCount, type GameState, type ResourceName, type Strain } from "../core/state";
import { activeStrainLimit, moveStrain, rerollStrain, scrapStrain, strainRerollCost, strainSporeValue } from "../core/strains";
import { bakeAdvisor, latestSplit } from "../core/splits";
import { mayStartFeast, startFeast } from "../core/culture";
import { abandonTrial, canStartTrial } from "../core/trials";
import { helpersUnlocked, setAutomationEnabled, setBakeShelf, setJobRatio, type AutomationHelper } from "../core/automation";
import { step } from "../core/step";
import { chroniclePageCount, latestEarnedShot } from "../core/milestones";
import { claimDailyFlour, dailyKind, observeDailyFlour } from "../core/daily";
import { AWAY_GAP_SECONDS, DAILY_FLOUR, UTC_DAY_MS, MILLISECONDS_PER_SECOND } from "../core/data";
import type { Access } from "./progress";
import { fridgeEncounter, isPaintedCellHit, JAR_HEIGHT, JAR_WIDTH, jarTimeline, makeJarPainter, paintedCells } from "./scene";
import { appearanceLabels, bakeryArrangementInfo, buildingBenefits, buildingShortEffects, cellThoughtLines, heritageEffectLabels, jobDescriptions, jobLabels, panelIntros, researchBenefits, researchShortEffects,
  resourceLabels, resourceSources, strainBonusLabels, tabLabels, text, crumbShotText, chroniclePageText, trialRewards, trialRules } from "./text";

export type Appearance = keyof typeof appearanceLabels;

function pickCellThought(state: GameState, cellId: number, job: string, pages: number) {
  let value = (state.rng.state ^ Math.imul(cellId + 1, 0x9e3779b1) ^ Math.imul(state.permanent.bakes + 1, 0x85ebca6b)
    ^ Math.imul(state.doctrine ? state.doctrine.length : 0, 0xc2b2ae35)) >>> 0;
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  const lines = cellThoughtLines(job, pages);
  const line = lines[(value >>> 0) % lines.length]!;
  const doctrine = state.doctrine ?? "Undecided";
  const names = ["Mirela", "Tovin", "Ada", "Soren", "Bea", "Lin"];
  return { name: names[(value >>> 8) % names.length]!, line: `${line} (${doctrine}, batch ${state.permanent.bakes + 1})` };
}

interface GameOptions {
  state: GameState;
  now: () => number;
  clockNow?: () => number;
  appearance?: Appearance;
  saveAppearance?: (appearance: Appearance) => void;
  numberStyle?: NumberStyle;
  saveNumberStyle?: (style: NumberStyle) => void;
  guideHidden?: boolean;
  saveGuideHidden?: (hidden: boolean) => void;
  nextSeed?: () => number;
  resetProgress?: (state: GameState) => Promise<boolean>;
  rebaseClock?: () => boolean;
  sceneMode?: () => { hidden: boolean; reduced: boolean };
  manageProgress?: boolean;
  takeOver?: () => Promise<boolean>;
  importProgress?: (state: GameState) => Promise<boolean>;
  commitBake?: (state: GameState) => boolean;
  noteExport?: () => void;
  exportStatus?: () => string;
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svgElement<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

const LOAF_ART_SHAPES: Record<LoafKind, () => SVGElement[]> = {
  Boule: () => [
    svgElement("path", { d: "M8 24 C8 11, 15 6, 24 6 C33 6, 40 11, 40 24 Z", fill: "var(--jar-crust)", stroke: "var(--jar-rim)", "stroke-width": "1.8" }),
    svgElement("ellipse", { cx: "24", cy: "14", rx: "10", ry: "5", fill: "var(--jar-dough)" }),
    svgElement("path", { d: "M18 11 L30 19 M30 11 L18 19", stroke: "var(--jar-crust)", "stroke-width": "2", "stroke-linecap": "round" }),
  ],
  Pumpernickel: () => [
    svgElement("rect", { x: "9", y: "8", width: "30", height: "17", rx: "5", fill: "var(--jar-rim)", stroke: "var(--jar-rim)", "stroke-width": "1.8" }),
    svgElement("path", { d: "M10 13 C14 7, 34 7, 38 13", fill: "var(--jar-crust)", stroke: "var(--jar-rim)", "stroke-width": "1.4" }),
    svgElement("path", { d: "M15 12 L19 18 M22 12 L26 18 M29 12 L33 18", stroke: "var(--jar-dough-mark)", "stroke-width": "1.8", "stroke-linecap": "round" }),
    svgElement("circle", { cx: "14", cy: "21", r: "1.2", fill: "var(--jar-dough)" }),
    svgElement("circle", { cx: "25", cy: "22", r: "1.2", fill: "var(--jar-dough)" }),
    svgElement("circle", { cx: "34", cy: "20", r: "1.2", fill: "var(--jar-dough)" }),
  ],
  Pretzel: () => [
    svgElement("path", { d: "M12 22 C7 18, 9 7, 19 8 C23 8, 24 12, 24 14 C24 12, 25 8, 29 8 C39 7, 41 18, 36 22 C31 26, 17 26, 12 22 Z", fill: "none", stroke: "var(--jar-rim)", "stroke-width": "6.5", "stroke-linejoin": "round" }),
    svgElement("path", { d: "M12 22 C7 18, 9 7, 19 8 C23 8, 24 12, 24 14 C24 12, 25 8, 29 8 C39 7, 41 18, 36 22 C31 26, 17 26, 12 22 Z", fill: "none", stroke: "var(--jar-band)", "stroke-width": "4", "stroke-linejoin": "round" }),
    svgElement("path", { d: "M15 19 L33 13 M33 19 L15 13", stroke: "var(--jar-crust)", "stroke-width": "3.2", "stroke-linecap": "round" }),
    svgElement("rect", { x: "14", y: "10", width: "2.2", height: "2.2", fill: "var(--jar-dough)" }),
    svgElement("rect", { x: "23", y: "15", width: "2.2", height: "2.2", fill: "var(--jar-dough)" }),
    svgElement("rect", { x: "31", y: "10", width: "2.2", height: "2.2", fill: "var(--jar-dough)" }),
  ],
  Focaccia: () => [
    svgElement("rect", { x: "5", y: "13", width: "38", height: "12", rx: "3", fill: "var(--jar-crust)", stroke: "var(--jar-rim)", "stroke-width": "1.8" }),
    svgElement("rect", { x: "7", y: "14", width: "34", height: "5", rx: "2", fill: "var(--jar-dough)" }),
    svgElement("circle", { cx: "13", cy: "17", r: "1.6", fill: "var(--jar-band)" }),
    svgElement("circle", { cx: "20", cy: "16", r: "1.6", fill: "var(--accent)" }),
    svgElement("circle", { cx: "27", cy: "18", r: "1.6", fill: "var(--jar-band)" }),
    svgElement("circle", { cx: "34", cy: "16", r: "1.6", fill: "var(--accent)" }),
    svgElement("circle", { cx: "23", cy: "21", r: "1.6", fill: "var(--jar-band)" }),
  ],
  Miche: () => [
    svgElement("path", { d: "M5 25 C5 12, 12 7, 24 7 C36 7, 43 12, 43 25 Z", fill: "var(--jar-band)", stroke: "var(--jar-rim)", "stroke-width": "1.8" }),
    svgElement("ellipse", { cx: "24", cy: "14", rx: "13", ry: "5", fill: "var(--jar-crust)" }),
    svgElement("path", { d: "M15 12 L23 19 M25 12 L33 19 M33 12 L25 19 M23 12 L15 19", stroke: "var(--jar-dough)", "stroke-width": "1.6", "stroke-linecap": "round" }),
  ],
  Hardtack: () => [
    svgElement("rect", { x: "10", y: "6", width: "28", height: "20", rx: "2", fill: "var(--jar-dough-mark)", stroke: "var(--jar-rim)", "stroke-width": "1.8" }),
    svgElement("rect", { x: "13", y: "9", width: "22", height: "14", rx: "1", fill: "var(--jar-dough)" }),
    svgElement("circle", { cx: "18", cy: "13", r: "1.4", fill: "var(--jar-rim)" }),
    svgElement("circle", { cx: "24", cy: "13", r: "1.4", fill: "var(--jar-rim)" }),
    svgElement("circle", { cx: "30", cy: "13", r: "1.4", fill: "var(--jar-rim)" }),
    svgElement("circle", { cx: "18", cy: "19", r: "1.4", fill: "var(--jar-rim)" }),
    svgElement("circle", { cx: "24", cy: "19", r: "1.4", fill: "var(--jar-rim)" }),
    svgElement("circle", { cx: "30", cy: "19", r: "1.4", fill: "var(--jar-rim)" }),
  ],
  "Blue Loaf": () => [
    svgElement("path", { d: "M6 22 C8 12, 18 8, 28 8 C37 8, 42 13, 42 22 C37 26, 11 26, 6 22 Z", fill: "var(--jar-dough)", stroke: "var(--jar-rim)", "stroke-width": "1.8" }),
    svgElement("path", { d: "M14 14 C20 11, 28 11, 34 15", fill: "none", stroke: "var(--jar-crust)", "stroke-width": "2.4", "stroke-linecap": "round" }),
    svgElement("path", { d: "M15 19 C19 16, 23 20, 27 17 M25 21 C29 19, 32 22, 35 19", fill: "none", stroke: "var(--scene-ponderer)", "stroke-width": "2", "stroke-linecap": "round" }),
  ],
};

function loafArtSvg(kind: LoafKind, size: number): SVGSVGElement {
  const svg = svgElement("svg", { class: "loaf-art", viewBox: "0 0 48 32", "aria-hidden": "true", "data-loaf-kind": kind });
  const scale = Math.min(1.15, Math.max(0.85, 0.85 + Math.log10(Math.max(1, size)) * 0.15));
  svg.style.setProperty("--loaf-scale", scale.toFixed(3));
  svg.append(...LOAF_ART_SHAPES[kind]());
  return svg;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, label?: string, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (label !== undefined) node.textContent = label;
  if (className) node.className = className;
  return node;
}

function selectField<T extends string>(label: string, values: Record<T, string>, current: T, changed: (value: T) => void) {
  const field = element("label", label, "setting");
  const select = element("select");
  for (const value of Object.keys(values) as T[]) {
    const option = element("option", values[value]);
    option.value = value;
    select.append(option);
  }
  select.value = current;
  select.addEventListener("change", () => changed(select.value as T));
  field.append(select);
  return field;
}

function currentRates(state: GameState, nowMs: number) {
  return jobRates(state, Math.floor(nowMs / UTC_DAY_MS) === state.daily.activatedDay);
}

export function guideStep(state: GameState): { step: number | null; header: string; what: string; why: string } {
  const total = 10;
  const make = (step: number, key: keyof typeof text.guideWhys) => ({
    step,
    header: text.guideStepHeader(step, total, text.guideTitles[key]),
    what: text.guideWhat(text.guideSteps[key]),
    why: text.guideWhy(text.guideWhys[key]),
  });
  if (state.permanent.bakes >= 1) {
    const boughtHeritage = Object.values(state.permanent.heritage).some(value => value > 0);
    const pendingFirstLoaf = state.permanent.bakeryWindow.length === 0 && state.permanent.loaves.length > 0;
    if (!boughtHeritage || pendingFirstLoaf) return make(10, "heritage");
    return {
      step: null,
      header: text.guidePostHeader(text.guideTitles.explore),
      what: text.guideWhat(text.guideSteps.explore),
      why: text.guideWhy(text.guideWhys.explore),
    };
  }
  if (!isShown(state, "Work")) return make(1, "feed");
  if (!hasResearch(state, "Diastase") && state.resources.murmurs < RESEARCH.Diastase.cost.amount) return make(2, "ponderers");
  if (!hasResearch(state, "Diastase")) return make(3, "diastase");
  if (!hasResearch(state, "Fermentation")) return make(4, "fermentation");
  if (state.bestShelf >= BAKE_ELIGIBLE_SHELF) return make(9, "bake");
  if (state.bestShelf >= MOTHER_FIRST_SHELF) return make(8, "bankMother");
  if (hasResearch(state, "Acid Wall")) return make(7, "fridge");
  if (state.buildings.Bubble === 0 || state.cells <= STARTING_CELLS) return make(5, "bubble");
  return make(6, "acidWall");
}

const STEP_CRITICAL_RESEARCH: readonly ResearchName[] = ["Diastase", "Fermentation", "Symbiosis", "Acid Wall"];
const MID_RUN_RESEARCH: readonly ResearchName[] = [
  "Stretch and Fold", "Autolyse", "Hydration", "Grinding Stones", "Levain Build",
  "Gluten Weaving", "Scoring", "Lamination", "Writing in Foam", "Cartography",
  "Banneton", "Open Crumb", "Cold Proof", "Oven Spring",
];

function firstAffordableBuilding(state: GameState): BuildingName | null {
  const order: readonly BuildingName[] = state.buildings.Bubble === 0 || state.cells >= state.housing
    ? ["Bubble", "Gluten Hall", "Crumb Cathedral", "Bran Mill", "Warm Spot", "Pantry", "Archive", "Acid Bastion"]
    : ["Bubble", "Gluten Hall", "Bran Mill", "Pantry", "Warm Spot", "Archive", "Acid Bastion", "Crumb Cathedral"];
  for (const name of order) {
    if (state.activeTrial === "Rye" && (name === "Gluten Hall" || name === "Crumb Cathedral")) continue;
    if (!hasResearch(state, BUILDINGS[name].research)) continue;
    if (buildingPrices(state, name).every(({ resource, price }) => canAfford(state.resources[resource], price))) {
      return name;
    }
  }
  return null;
}

function firstAffordableResearch(state: GameState, list: readonly ResearchName[]): ResearchName | null {
  for (const name of list) {
    if (hasResearch(state, name)) continue;
    const { requires } = RESEARCH[name];
    if (requires && !hasResearch(state, requires)) continue;
    const cost = researchCost(state, name);
    if (canAfford(state.resources[cost.resource], cost.amount)) return name;
  }
  return null;
}

export function guideCoach(state: GameState, formatCount: (value: number) => string): { tip: string; jumpTab: Tab | null } {
  if (state.permanent.bakes >= 1) {
    const boughtHeritage = Object.values(state.permanent.heritage).some(value => value > 0);
    const pendingFirstLoaf = state.permanent.bakeryWindow.length === 0 && state.permanent.loaves.length > 0;
    if (!boughtHeritage) return { tip: text.guideTipHeritageBuy, jumpTab: "Heritage" };
    if (pendingFirstLoaf) return { tip: text.guideTipBakeryPlace, jumpTab: "Bakery" };
    if (state.permanent.loaves.length > 0 && state.permanent.bakeryWindow.length < bakerySlotLimit(state)) {
      return { tip: text.guideTipLoafWaiting, jumpTab: "Bakery" };
    }
    const activeMax = activeStrainLimit(state.permanent.bakes, state.permanent.trialsWon.includes("Contamination"));
    if (state.permanent.strainShelf.length > 0 && state.permanent.activeStrains.length < activeMax) {
      return { tip: text.guideTipStrainWaiting, jumpTab: "Strains" };
    }
  }
  if (mayBake(state) && state.permanent.bakes === 0) {
    return { tip: text.guideTipBakeReady, jumpTab: "Bake" };
  }
  if (isShown(state, "Fridge") && state.fridge.lastLoss && !moraleAllows(state.fridge, proposedSquad(state))) {
    return { tip: text.guideTipMoraleStop, jumpTab: "Fridge" };
  }
  if (!isShown(state, "Work")) {
    return { tip: text.guideTipFeed, jumpTab: "Jar" };
  }
  if (isShown(state, "Murmurs")) {
    const critical = firstAffordableResearch(state, STEP_CRITICAL_RESEARCH);
    if (critical) return { tip: text.guideTipResearch(critical, researchShortEffects[critical]), jumpTab: "Murmurs" };
  }
  if (isShown(state, "Work") && state.jobs.ponderer === 0 && !hasResearch(state, "Diastase")
    && state.resources.murmurs < RESEARCH.Diastase.cost.amount && state.activeTrial !== "Neglect") {
    return { tip: text.guideTipFirstWorkers, jumpTab: "Work" };
  }
  if (isShown(state, "Build")) {
    const building = firstAffordableBuilding(state);
    if (building) return { tip: text.guideTipBuilding(building, buildingShortEffects[building]), jumpTab: "Build" };
  }
  if (isShown(state, "Murmurs")) {
    const research = firstAffordableResearch(state, MID_RUN_RESEARCH);
    if (research) return { tip: text.guideTipResearch(research, researchShortEffects[research]), jumpTab: "Murmurs" };
  }
  if (isShown(state, "Build") && Math.floor(state.cells) < state.housing && idleCells(state) >= 3) {
    return { tip: text.guideTipIdleCells(formatCount(Math.floor(idleCells(state)))), jumpTab: "Work" };
  }
  if (state.permanent.bakes >= 1) {
    if (isShown(state, "Trials") && state.activeTrial === null && unlockedTrials(state).length > state.permanent.trialsWon.length) {
      return { tip: text.guideTipTrialReady, jumpTab: "Trials" };
    }
    return { tip: text.guideTipExplore, jumpTab: isShown(state, "Fridge") ? "Fridge" : "Work" };
  }
  if (isShown(state, "Fridge") && state.fridge.shelf >= MOTHER_FIRST_SHELF && !mayBake(state)) {
    return { tip: text.guideTipBankMother, jumpTab: "Fridge" };
  }
  if (isShown(state, "Fridge")) {
    return state.guardTarget === 0
      ? { tip: text.guideTipFridgeStart, jumpTab: "Fridge" }
      : { tip: text.guideTipFridgeMarch, jumpTab: "Fridge" };
  }
  if (hasResearch(state, "Fermentation") && (state.buildings.Bubble === 0 || state.cells <= STARTING_CELLS)) {
    return {
      tip: text.guideTipBubblePrep,
      jumpTab: state.jobs.enzymer === 0 || state.jobs.fermenter === 0 ? "Work" : "Build",
    };
  }
  if (isShown(state, "Work") && state.jobs.ponderer > 0 && !hasResearch(state, "Acid Wall")) {
    return { tip: text.guideTipBetweenMurmurs, jumpTab: isShown(state, "Murmurs") ? "Murmurs" : "Work" };
  }
  if (isShown(state, "Work") && state.jobs.ponderer === 0 && state.activeTrial !== "Neglect") {
    return { tip: text.guideTipFirstWorkers, jumpTab: "Work" };
  }
  return { tip: text.guideTipBetweenMurmurs, jumpTab: isShown(state, "Murmurs") ? "Murmurs" : "Work" };
}

export function mountGame(root: HTMLElement, options: GameOptions) {
  let state = options.state;
  let selected: Tab = "Jar";
  let appearance = options.appearance ?? "system";
  let style: NumberStyle = options.numberStyle ?? "suffix";
  let lastFeed = Math.max(0, state.feedTimes.at(-1) ?? 0);
  let panelKey = "";
  let tabsKey = "";
  let sceneKey = "";
  let guideHidden = options.guideHidden ?? false;
  let dismissedShot: CrumbShotId | null = null;
  let selectedCell: { id: number; job: string } | null = null;
  let paintedHitCells: { id: number; job: string; x: number; y: number }[] = [];
  let selectPaintedCell: (event: MouseEvent) => void = () => {};
  let updatePanel: (() => void)[] = [];
  let access: Access = options.manageProgress ? "starting" : "writer";
  let autoBakeFailedBatch: number | null = null;
  let pendingScrapId: number | null = null;
  let latestClockMs: number | null = null;
  const canPlay = () => access === "writer" || access === "manual";
  const wallTime = () => latestClockMs ?? (options.clockNow ?? options.now)();

  root.classList.add("game");
  root.dataset.theme = appearance;
  const heading = element("h1", text.title);
  const layout = element("div", undefined, "game-layout");
  const scene = element("div", undefined, "scene");
  const sceneStage = element("div", undefined, "scene-stage");
  const canvas = element("canvas");
  canvas.width = JAR_WIDTH;
  canvas.height = JAR_HEIGHT;
  canvas.setAttribute("aria-hidden", "true");
  const sceneCaptionWrap = element("div", undefined, "reading-wrap");
  const sceneCaption = element("p", undefined, "scene-caption");
  sceneCaption.tabIndex = 0;
  const sceneCaptionExact = element("span", undefined, "exact");
  sceneCaptionExact.id = "scene-caption-exact";
  sceneCaption.setAttribute("aria-describedby", sceneCaptionExact.id);
  sceneCaptionWrap.append(sceneCaption, sceneCaptionExact);
  sceneStage.append(canvas, sceneCaptionWrap);
  const paintJar = makeJarPainter(canvas);
  const timeline = paintJar ? jarTimeline(paintJar) : null;
  if (!paintJar) {
    canvas.hidden = true;
    sceneStage.append(element("p", text.noCanvas, "scene-fallback"));
  }
  const monarchDialogue = element("blockquote", undefined, "scene-dialogue");
  monarchDialogue.hidden = true;
  const skipRising = element("button", text.skipRising, "scene-skip");
  skipRising.type = "button";
  skipRising.hidden = true;
  skipRising.addEventListener("click", () => {
    timeline?.skipRising();
    render();
  });
  const controls = element("div", undefined, "game-controls");
  const hudBar = element("header", undefined, "app-header hud-bar");
  const hudTopRow = element("div", undefined, "app-header-top");
  const hudMetrics = element("div", undefined, "hud-metrics");
  const hudGoalRow = element("div", undefined, "hud-goal-row");
  const hudGoalText = element("p", undefined, "hud-goal-text");
  const hudGoalProgress = element("progress", undefined, "hud-goal-progress");
  hudGoalProgress.setAttribute("aria-label", text.hudGoalProgressLabel);
  const guideToggleBtn = element("button", text.hideGuide, "guide-toggle");
  guideToggleBtn.type = "button";
  guideToggleBtn.setAttribute("aria-expanded", "true");
  guideToggleBtn.addEventListener("click", () => {
    guideHidden = !guideHidden;
    try {
      options.saveGuideHidden?.(guideHidden);
    } catch {
      // The current visit can still toggle the guide without storage.
    }
    render();
  });
  hudTopRow.append(heading, hudMetrics);
  hudGoalRow.append(hudGoalText, hudGoalProgress, guideToggleBtn);
  hudBar.append(hudTopRow, hudGoalRow);
  const guideCard = element("section", undefined, "guide-card");
  const guideHeader = element("div", undefined, "guide-header");
  const guideTitle = element("p", text.guideTitle, "guide-title");
  const guideStepTitle = element("p", undefined, "guide-step-title");
  guideHeader.append(guideTitle, guideStepTitle);
  const guidePremise = element("p", text.guidePremise, "guide-premise");
  const guideStepEl = element("p", undefined, "guide-step");
  const guideTipEl = element("p", undefined, "guide-tip");
  let guideJumpTab: Tab | null = null;
  const guideJumpBtn = element("button", undefined, "guide-jump");
  guideJumpBtn.type = "button";
  guideJumpBtn.addEventListener("click", () => {
    if (!guideJumpTab || !isShown(state, guideJumpTab)) return;
    if (selected !== guideJumpTab) status.textContent = "";
    selected = guideJumpTab;
    render();
    tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  });
  const guideWhyDetails = element("details", undefined, "guide-why-details");
  const guideWhySummary = element("summary", text.guideWhyToggle);
  const guideWhyEl = element("p", undefined, "guide-why detail");
  guideWhyDetails.append(guideWhySummary, guideWhyEl);
  const guideConstraint = element("div", undefined, "guide-constraint");
  const guideConstraintText = element("p", text.zeroIdleGrowth, "detail");
  const guideFreeWorkerBtn = element("button", text.freeWorker);
  guideFreeWorkerBtn.type = "button";
  guideFreeWorkerBtn.addEventListener("click", () => act(() => canPlay() ? freeOneWorker() : text.readOnly));
  guideConstraint.append(guideConstraintText, guideFreeWorkerBtn);
  guideCard.append(guideHeader, guidePremise, guideStepEl, guideTipEl, guideJumpBtn, guideWhyDetails, guideConstraint);
  if (timeline) sceneStage.append(monarchDialogue, skipRising);
  scene.append(sceneStage, guideCard);
  const returnCard = element("section", undefined, "return-card");
  const returnTitle = element("h2", text.returnTitle);
  returnTitle.id = "away-title";
  returnCard.setAttribute("aria-labelledby", returnTitle.id);
  const returnMetrics = element("dl", undefined, "metrics");
  let latestReturn: AwaySummary | null = null;
  const dismiss = element("button", text.dismissReturn);
  dismiss.type = "button";
  dismiss.addEventListener("click", () => {
    latestReturn = null;
    returnCard.remove();
    tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  });
  returnCard.append(returnTitle, returnMetrics, dismiss);
  let festivalDismissed = false;
  const festivalCard = element("section", undefined, "festival-card");
  const festivalTitle = element("h2", text.festivalTitle);
  festivalTitle.id = "festival-title";
  festivalCard.setAttribute("aria-labelledby", festivalTitle.id);
  const festivalStory = element("p", text.festivalStory);
  const festivalPage = element("blockquote", chroniclePageText["harvest-festival"]);
  const festivalCredits = element("p", text.festivalCredits, "detail");
  const dismissFestival = element("button", text.festivalContinue);
  dismissFestival.type = "button";
  dismissFestival.addEventListener("click", () => {
    festivalDismissed = true;
    festivalCard.remove();
    tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  });
  festivalCard.append(festivalTitle, festivalStory, festivalPage, festivalCredits, dismissFestival);
  const tabs = element("div", undefined, "tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", text.navigation);
  const panel = element("section", undefined, "panel");
  panel.id = "game-panel";
  panel.setAttribute("role", "tabpanel");
  const status = element("p", undefined, "status");
  status.setAttribute("role", "status");
  const warning = element("p", undefined, "status");
  const award = element("div", undefined, "shot-award");
  const awardMessage = element("p");
  awardMessage.setAttribute("role", "status");
  const awardDetail = element("span", text.shotAwardDetail, "shot-award-detail detail");
  const awardLink = element("a", text.viewShot);
  awardLink.href = "#earned-crumb-shots";
  awardLink.addEventListener("click", event => {
    event.preventDefault();
    status.textContent = "";
    selected = "Crumb Shots";
    render();
    panel.querySelector<HTMLElement>("#earned-crumb-shots")?.focus();
  });
  const dismissAward = element("button", text.dismissShot);
  dismissAward.type = "button";
  dismissAward.addEventListener("click", () => {
    dismissedShot = latestEarnedShot(state);
    render();
    tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  });
  award.append(awardMessage, awardDetail, awardLink, dismissAward);
  warning.setAttribute("role", "status");
  warning.setAttribute("aria-label", text.save);
  const accessNotice = element("p", undefined, "access-notice");
  const accessText = element("span");
  const takeOver = element("button", text.playHere);
  takeOver.type = "button";
  takeOver.addEventListener("click", () => act(async () => await options.takeOver?.() ? text.activeHere : text.unavailableWriter));
  accessNotice.append(accessText, takeOver);
  const clockNotice = element("p", undefined, "access-notice clock-notice notice-warn");
  clockNotice.setAttribute("role", "alert");
  const clockText = element("span", text.clockAhead);
  const rebaseClockBtn = element("button", text.rebaseClock);
  rebaseClockBtn.type = "button";
  rebaseClockBtn.addEventListener("click", () => act(() => {
    if (!canPlay()) return text.readOnly;
    const targetNow = wallTime();
    if (options.rebaseClock) {
      if (!options.rebaseClock()) return text.clockRebaseFailed;
    } else {
      state.lastSeenMs = targetNow;
    }
    latestClockMs = state.lastSeenMs;
    return text.clockRebased;
  }));
  clockNotice.append(clockText, rebaseClockBtn);
  const workspaceHeader = element("div", undefined, "workspace-header");
  workspaceHeader.append(tabs);
  const workspaceFooter = element("div", undefined, "workspace-footer");
  workspaceFooter.append(award, warning, clockNotice, accessNotice);
  controls.append(workspaceHeader, panel, workspaceFooter);
  layout.append(scene, controls);
  root.replaceChildren(hudBar, layout);

  const amount = (value: number) => formatAmount(value, style);
  function detailedAmount(value: number) {
    if (value >= 1000) return amount(value);
    const hundredths = Math.floor(value * 100);
    const rounded = hundredths / 100 > value ? (hundredths - 1) / 100 : hundredths / 100;
    return rounded.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  const priceText = (price: number | null, resource: ResourceName) => price === null
    ? text.outOfReach
    : `${formatCost(price, style)} ${resourceLabels[resource]}`;

  function gameTime(ticks: number): string {
    const tenths = ticks * (STEP_MICROS * 10 / MICROS_PER_SECOND);
    const wholeSeconds = Math.floor(tenths / 10);
    const fraction = tenths % 10 === 0 ? "" : `.${tenths % 10}`;
    return `${Math.floor(wholeSeconds / SECONDS_PER_MINUTE)}:${String(wholeSeconds % SECONDS_PER_MINUTE).padStart(2, "0")}${fraction}`;
  }

  function freeOneWorker(): string {
    let bestJob: typeof WORKER_JOBS[number] | null = null;
    let bestCount = 0;
    for (const job of WORKER_JOBS) {
      if (state.jobs[job] > bestCount) {
        bestCount = state.jobs[job];
        bestJob = job;
      }
    }
    if (!bestJob) return text.noWorkerToFree;
    assign(state, bestJob, bestCount - 1);
    return text.freedWorker(jobLabels[bestJob]);
  }

  function watch(update: () => void) {
    updatePanel.push(update);
  }

  function act(action: () => string | Promise<string>) {
    const report = (error: unknown) => {
      status.textContent = text.actionFailed(error instanceof Error ? error.message : String(error));
    };
    try {
      const result = action();
      if (typeof result === "string") status.textContent = result;
      else void result.then(message => { status.textContent = message; render(); }).catch(report);
    } catch (error) {
      report(error);
    }
    render();
  }

  function button(label: string, action: () => string | Promise<string>, primary = false, changesProgress = true) {
    const control = element("button", label, primary ? "primary" : undefined);
    control.type = "button";
    if (changesProgress) {
      control.addEventListener("click", () => act(() => canPlay() ? action() : text.readOnly));
      watch(() => {
        if (canPlay()) control.removeAttribute("aria-disabled");
        else control.setAttribute("aria-disabled", "true");
      });
    } else {
      control.addEventListener("click", () => act(action));
    }
    return control;
  }

  function metric(list: HTMLElement, label: string, value: () => number, source: string) {
    const card = element("div", undefined, "metric-card");
    const term = element("dt", label);
    const detail = element("dd");
    const reading = element("output", undefined, "reading");
    reading.tabIndex = 0;
    const exact = element("span", undefined, "exact");
    exact.id = `exact-${list.children.length}`;
    reading.setAttribute("aria-describedby", exact.id);
    watch(() => {
      const next = value();
      reading.textContent = amount(next);
      exact.textContent = `${String(next)}. ${source}.`;
    });
    detail.append(reading, exact);
    card.append(term, detail);
    list.append(card);
  }

  function resourceMetric(list: HTMLElement, resource: ResourceName) {
    metric(list, resourceLabels[resource], () => state.resources[resource], resourceSources[resource]);
  }

  let exactCounter = 0;
  function exactReading(parent: HTMLElement, valueText: string, exactText: string) {
    let wrap = parent.querySelector<HTMLElement>(".reading-wrap");
    let reading: HTMLOutputElement;
    let tip: HTMLElement;
    if (!wrap) {
      wrap = element("span", undefined, "reading-wrap");
      reading = element("output", undefined, "reading");
      reading.tabIndex = 0;
      tip = element("span", undefined, "exact");
      tip.id = `exact-reading-${exactCounter += 1}`;
      reading.setAttribute("aria-describedby", tip.id);
      wrap.append(reading, tip);
      parent.replaceChildren(wrap);
    } else {
      reading = wrap.querySelector<HTMLOutputElement>(".reading")!;
      tip = wrap.querySelector<HTMLElement>(".exact")!;
    }
    reading.textContent = valueText;
    tip.textContent = exactText;
    reading.title = exactText;
  }

  function showReturn(summary: AwaySummary) {
    latestReturn = summary;
    if (!returnCard.isConnected) tabs.before(returnCard);
    const seconds = Math.floor(summary.countedSeconds);
    const hours = Math.floor(seconds / SECONDS_PER_MINUTE ** 2);
    const minutes = Math.floor(seconds / SECONDS_PER_MINUTE) % SECONDS_PER_MINUTE;
    const remaining = seconds % SECONDS_PER_MINUTE;
    const duration = [hours && `${hours}h`, minutes && `${minutes}m`, remaining && `${remaining}s`].filter(Boolean).join(" ");
    function row(label: string, value: string, exact: string) {
      const card = element("div", undefined, "metric-card");
      const reading = element("dd", value);
      reading.title = exact;
      card.append(element("dt", label), reading);
      returnMetrics.append(card);
    }
    returnMetrics.replaceChildren();
    row(text.timeCounted, duration, `${summary.countedSeconds} s`);
    row(text.flavorMade, detailedAmount(summary.flavorMade), String(summary.flavorMade));
    for (const resource of RESOURCE_NAMES) {
      const gain = summary.resourceGains[resource];
      if (gain !== undefined) row(resourceLabels[resource], detailedAmount(gain), String(gain));
    }
    if (summary.cellsGained > 0) row(text.cellsGained, detailedAmount(summary.cellsGained), String(summary.cellsGained));
    row(text.shelvesCleared, amount(summary.shelvesCleared), String(summary.shelvesCleared));
    row(text.guardsLost, amount(summary.guardsLost), String(summary.guardsLost));
  }

  function jarPanel() {
    panel.append(element("p", panelIntros.Jar, "detail panel-intro"));
    const stats = element("dl", undefined, "metrics");
    resourceMetric(stats, "flour");
    metric(stats, text.cells, () => state.cells, text.cellsSource);
    if (hasResearch(state, "Diastase")) resourceMetric(stats, "sugar");
    if (hasResearch(state, "Fermentation")) {
      resourceMetric(stats, "rise");
      metric(stats, text.capacity, () => state.housing, text.capacitySource);
    }
    if (hasResearch(state, "Symbiosis")) resourceMetric(stats, "tang");

    const feedButton = button(text.feed, () => {
      if (state.activeTrial === "Neglect") return text.neglectFeedDisabled;
      const before = state.resources.flour;
      lastFeed = Math.max(lastFeed, options.now());
      if (!feed(state, lastFeed)) return before >= state.flourCap ? text.full : text.feedWait;
      return text.fed(amount(state.resources.flour - before));
    }, true);
    const feedHint = element("p", undefined, "detail feed-hint");
    const neglectFeedNote = element("p", text.neglectFeedDisabled, "detail notice-warn");
    const goal = element("p", undefined, "detail goal-line");
    const goalReading = element("output", undefined, "reading");
    goalReading.id = "jar-goal";
    goalReading.tabIndex = 0;
    const goalExact = element("span", undefined, "exact");
    goalExact.id = "jar-goal-exact";
    goalReading.setAttribute("aria-describedby", goalExact.id);
    goal.append(goalReading, goalExact);
    const raisinWaiting = element("p", text.raisinWaiting, "detail");
    const raisinClaim = button(text.claimRaisin, () => {
      const reward = claimRaisin(state);
      if (!reward) return text.raisinBlocked;
      if (reward.kind === "job") return text.raisinJob(jobLabels[reward.job]);
      if (reward.kind === "gear") return text.raisinGear(reward.gear);
      return text.raisinProduction;
    }, true);
    raisinClaim.addEventListener("click", () => {
      if (!state.minute.raisin.pending) feedButton.focus();
    });
    const firstFeed = element("p", text.firstFeed, "starter-line");
    const dailyCard = element("div", undefined, "jar-daily-card");
    const dailyStatus = element("p", undefined, "detail");
    const dailyUse = button(text.dailyUse, () => {
      if (options.sceneMode?.().hidden) return text.readOnly;
      const day = Math.floor(options.now() / UTC_DAY_MS);
      observeDailyFlour(state, day);
      return claimDailyFlour(state, day) ? text.dailyApplied : dailyStatus.textContent ?? "";
    });
    dailyCard.append(dailyStatus, dailyUse);
    watch(() => {
      const daily = state.daily;
      const active = daily.activatedDay !== null && daily.activatedDay === daily.highestDay;
      const kind = daily.pendingDay !== null ? dailyKind(daily.pendingDay) : active ? daily.activatedKind : null;
      dailyCard.hidden = dailyStatus.hidden = daily.highestDay === null;
      if (kind !== null) {
        const flour = DAILY_FLOUR[kind]!;
        const effect = text.dailyEffect(Object.entries(flour.bonuses).map(([stat, percent]) => [stat, percent * bakeryDailyFactor(state)]));
        dailyStatus.textContent = daily.pendingDay !== null ? text.dailyPending(flour.name, effect) : text.dailyActive(flour.name, effect);
      } else dailyStatus.textContent = text.dailyUsed;
      dailyUse.hidden = daily.pendingDay === null;
      dailyUse.disabled = !canPlay() || !!options.sceneMode?.().hidden || daily.activatedDay === daily.highestDay;
      dailyUse.title = dailyStatus.textContent ?? "";
    });
    const beliefs = element("p", undefined, "detail");
    const feastStatus = element("p", undefined, "detail feast-status");
    const feastButton = button(text.feast, () => startFeast(state) ? text.feastReady : text.feastUnavailable, true);
    const feastRow = element("div", undefined, "jar-action-extra jar-feast-row");
    feastRow.append(feastStatus, feastButton);
    const storyNote = element("div", undefined, "cell-story-note jar-story-row");
    const thought = element("p", undefined, "cell-thought");
    thought.setAttribute("aria-live", "polite");
    const hearCell = button(text.cellThoughtAction("cell"), () => {
      selectedCell ??= paintedCells(state, 0, false)[0] ?? null;
      if (!selectedCell) return text.cellThoughtHint;
      const entry = pickCellThought(state, selectedCell.id, selectedCell.job, chroniclePageCount(state));
      thought.textContent = text.cellThought(entry.name, entry.line);
      return thought.textContent;
    });
    const thoughtHint = element("p", text.cellThoughtNote, "detail");
    storyNote.append(hearCell, thoughtHint, thought);
    watch(() => {
      feastButton.hidden = !mayStartFeast(state) && !state.feast.used && state.feast.remainingTicks === 0
        && state.fridge.shelf < 20;
      feastButton.disabled = !canPlay() || !mayStartFeast(state);
      feastStatus.hidden = !state.feast.used;
      feastStatus.textContent = state.feast.remainingTicks > 0
        ? text.feastActive(Math.ceil(state.feast.remainingTicks * STEP_SECONDS)) : text.feastUsed;
      if (state.feast.remainingTicks === 0 && !state.feast.used) {
        feastStatus.hidden = state.fridge.shelf < 20;
        feastStatus.textContent = text.feastUnavailable;
      }
      feastRow.hidden = feastButton.hidden;
      hearCell.disabled = !canPlay();
      hearCell.textContent = selectedCell ? text.cellThoughtAction(jobLabels[selectedCell.job as Job] ?? selectedCell.job) : text.cellThoughtAction("cell");
    });
    const selectCell = (cell: { id: number; job: string } | null) => {
      if (!cell || !canPlay()) return;
      selectedCell = cell;
      const entry = pickCellThought(state, cell.id, cell.job, chroniclePageCount(state));
      thought.textContent = text.cellThought(entry.name, entry.line);
      hearCell.textContent = text.cellThoughtAction(jobLabels[cell.job as Job] ?? cell.job);
      hearCell.focus();
    };
    selectPaintedCell = event => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = ((event as MouseEvent).clientX - rect.left) / rect.width * JAR_WIDTH;
      const y = ((event as MouseEvent).clientY - rect.top) / rect.height * JAR_HEIGHT;
      if (x === 0 && y === 0) return;
      if (options.sceneMode?.().hidden || timeline?.isRising()) return;
      selectCell(paintedHitCells.find(cell => isPaintedCellHit(cell, x, y)) ?? null);
    };
    const raisinRow = element("div", undefined, "jar-action-extra");
    raisinRow.append(raisinWaiting, raisinClaim);
    watch(() => {
      const target = nextGoal(state);
      goal.hidden = target === null;
      if (target) {
        const current = detailedAmount(target.current);
        const required = detailedAmount(target.required);
        const unit = text.goalUnits[target.unit];
        goalReading.textContent = target.label === "Work" && target.unit === "flour"
          ? text.workGoal(current, required) : text.goalProgress(target.label, current, required, unit);
        goalExact.textContent = text.goalExact(target.label, String(target.current), String(target.required), unit);
        goalReading.title = goalExact.textContent;
      } else {
        goalReading.textContent = "";
        goalExact.textContent = "";
        goalReading.title = "";
      }
      const baseFeed = hasResearch(state, AUTOLYSE_RESEARCH) ? FEED_FLOUR * AUTOLYSE_MULTIPLIER : FEED_FLOUR;
      feedHint.hidden = state.activeTrial === "Neglect";
      feedHint.textContent = text.feedHint(amount(baseFeed));
      raisinRow.hidden = raisinWaiting.hidden = raisinClaim.hidden = !state.minute.raisin.pending;
      firstFeed.hidden = state.tallies.devotion === 0;
      feedButton.disabled = !canPlay() || state.activeTrial === "Neglect";
      neglectFeedNote.hidden = state.activeTrial !== "Neglect";
      beliefs.hidden = state.ticks < DOCTRINE_PREVIEW_TICK;
      beliefs.textContent = beliefs.hidden ? "" : state.doctrine
        ? text.doctrineSettled(state.doctrine) : text.doctrinePreview(projectedDoctrine(state));
    });
    const actionCard = element("div", undefined, "jar-action-card");
    const actionMain = element("div", undefined, "jar-action-main");
    const actionCopy = element("div", undefined, "jar-action-copy");
    actionCopy.append(feedHint, neglectFeedNote);
    actionMain.append(feedButton, actionCopy);
    actionCard.append(actionMain, goal, raisinRow, feastRow, firstFeed, beliefs);
    panel.append(stats, actionCard, dailyCard, storyNote);
  }

  canvas.addEventListener("click", event => selectPaintedCell(event));

  function assignmentRow(job: Job) {
    const row = element("div", undefined, "item");
    const label = element("label", jobLabels[job], "job-label");
    const input = element("input");
    input.type = "number";
    input.min = "0";
    input.step = "1";
    label.htmlFor = input.id = `job-${job}`;
    const description = element("p", jobDescriptions[job], "detail");
    const summary = element("p", undefined, "detail");
    const controls = element("div", undefined, "item-controls job-controls");
    input.setAttribute("aria-label", jobLabels[job]);
    let dirty = false;
    input.addEventListener("input", () => { dirty = true; });
    const currentAssigned = () => job === "guard" ? state.guardTarget : state.jobs[job];
    const maxAssignable = () => {
      if (job === "guard") return Math.max(0, Math.floor(state.cells - workerCount(state)));
      const otherWorkers = workerCount(state) - state.jobs[job];
      return Math.max(0, Math.floor(state.cells - committedGuards(state)) - otherWorkers);
    };
    const apply = () => {
      dirty = false;
      if (input.value !== "" && assign(state, job, input.valueAsNumber)) return text.assigned(jobLabels[job]);
      return state.activeTrial === "Neglect" && job === "ponderer" ? text.neglectPondererBlocked : text.assignmentRefused;
    };
    const stepAssign = (targetCount: number) => {
      dirty = false;
      if (assign(state, job, targetCount)) {
        input.value = String(targetCount);
        return text.assigned(jobLabels[job]);
      }
      return state.activeTrial === "Neglect" && job === "ponderer" ? text.neglectPondererBlocked : text.assignmentRefused;
    };
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && canPlay()) act(apply);
    });
    const minusBtn = button("−", () => stepAssign(Math.max(0, currentAssigned() - 1)));
    minusBtn.classList.add("job-step");
    minusBtn.setAttribute("aria-label", text.removeOneJob(jobLabels[job]));
    const plusBtn = button("+", () => stepAssign(currentAssigned() + 1));
    plusBtn.classList.add("job-step");
    plusBtn.setAttribute("aria-label", text.addOneJob(jobLabels[job]));
    const maxBtn = button("Max", () => stepAssign(maxAssignable()));
    maxBtn.classList.add("job-step");
    maxBtn.setAttribute("aria-label", text.assignMaxJob(jobLabels[job]));
    const assignBtn = button(text.assign(jobLabels[job]), apply);
    assignBtn.classList.add("job-assign");
    controls.append(minusBtn, input, plusBtn, maxBtn, assignBtn);
    watch(() => {
      const current = currentAssigned();
      const maxCount = maxAssignable();
      const neglectBlocked = job === "ponderer" && state.activeTrial === "Neglect";
      input.disabled = !canPlay() || neglectBlocked;
      minusBtn.disabled = !canPlay() || current <= 0;
      plusBtn.disabled = !canPlay() || neglectBlocked || (job !== "guard" && idleCells(state) < 1);
      maxBtn.disabled = !canPlay() || neglectBlocked || maxCount === current;
      if (!dirty && document.activeElement !== input) input.value = String(job === "guard" ? state.guardTarget : state.jobs[job]);
      const rates = currentRates(state, options.now());
      if (job === "guard") {
        summary.textContent = text.guardAssignedSummary(amount(state.guardTarget), amount(committedGuards(state)));
      } else if (job === "miller") {
        const flourGain = rates.flour + rates.enzymerFlour;
        summary.textContent = text.jobAssignedRate(amount(current), `+${detailedAmount(flourGain)} ${resourceLabels.flour}/s`);
      } else if (job === "ponderer") {
        summary.textContent = neglectBlocked
          ? text.neglectPondererBlocked
          : text.jobAssignedRate(amount(current), `+${detailedAmount(rates.murmurs)} ${resourceLabels.murmurs}/s`);
      } else if (job === "enzymer") {
        summary.textContent = text.jobAssignedRate(amount(current), `−${detailedAmount(rates.enzymerFlour)} ${resourceLabels.flour}/s → +${detailedAmount(rates.enzymerSugar)} ${resourceLabels.sugar}/s`);
      } else if (job === "fermenter") {
        summary.textContent = text.jobAssignedRate(amount(current), `−${detailedAmount(rates.fermenterSugar)} ${resourceLabels.sugar}/s → +${detailedAmount(rates.rise)} ${resourceLabels.rise}/s`);
      } else {
        summary.textContent = text.jobAssignedRate(amount(current), `−${detailedAmount(rates.sourerSugar)} ${resourceLabels.sugar}/s → +${detailedAmount(rates.tang)} ${resourceLabels.tang}/s`);
      }
    });
    row.append(label, description, summary, controls);
    return row;
  }

  function workPanel() {
    panel.append(element("p", panelIntros.Work, "detail panel-intro"));
    const stats = element("dl", undefined, "metrics");
    metric(stats, text.idle, () => idleCells(state), text.idleSource);
    if (hasResearch(state, "Fermentation")) resourceMetric(stats, "crackers");
    const housingNotice = element("p", text.housingFull, "detail notice-warn housing-warning");
    const earlyHousingNotice = element("p", undefined, "detail early-housing-note");
    const zeroIdleNotice = element("div", undefined, "detail notice-warn housing-warning constraint-notice");
    const zeroIdleText = element("span", text.zeroIdleGrowth);
    const freeWorkerBtn = button(text.freeWorker, freeOneWorker);
    zeroIdleNotice.append(zeroIdleText, freeWorkerBtn);
    watch(() => {
      const buildShown = isShown(state, "Build");
      housingNotice.hidden = state.cells < state.housing || !buildShown;
      earlyHousingNotice.hidden = state.cells < state.housing || buildShown;
      earlyHousingNotice.textContent = earlyHousingNotice.hidden
        ? "" : text.earlyHousingFull(amount(state.cells), amount(state.housing));
      earlyHousingNotice.title = earlyHousingNotice.hidden
        ? ""
        : text.exactWithSource(`${state.cells} / ${state.housing} ${text.cells.toLowerCase()}`, `${text.cellsSource}; ${text.capacitySource}`);
      zeroIdleNotice.hidden = !(state.cells < state.housing && idleCells(state) === 0);
      freeWorkerBtn.hidden = workerCount(state) === 0;
    });
    panel.append(stats, housingNotice, earlyHousingNotice, zeroIdleNotice);
    const jobsGrid = element("div", undefined, "jobs-grid");
    const jobs: readonly Job[] = [...WORKER_JOBS, "guard"];
    for (const job of jobs) {
      const permission = JOB_REQUIREMENTS[job];
      if (!permission || hasResearch(state, permission)) jobsGrid.append(assignmentRow(job));
    }
    panel.append(jobsGrid);

    if (hasResearch(state, "Hydration")) {
      const field = element("label", text.hydration, "setting");
      const slider = element("input");
      slider.type = "range";
      slider.setAttribute("aria-label", text.hydration);
      slider.min = String(MIN_HYDRATION * PERCENT_SCALE);
      slider.max = String(MAX_HYDRATION * PERCENT_SCALE);
      slider.step = String(PERCENT_SCALE / HYDRATION_SCALE);
      const value = element("output");
      slider.addEventListener("input", () => {
        if (canPlay()) setHydration(state, slider.valueAsNumber / PERCENT_SCALE);
        render();
      });
      watch(() => {
        slider.disabled = !canPlay();
        if (document.activeElement !== slider) slider.value = String(Math.round(state.hydration * PERCENT_SCALE));
        const percent = String(Math.round(state.hydration * PERCENT_SCALE));
        const growthMult = state.hydration.toFixed(1);
        const tangMult = (TANG_HYDRATION_BASE - state.hydration).toFixed(1);
        value.textContent = text.hydrationReadout(percent, growthMult, tangMult);
      });
      field.append(slider, value);
      panel.append(field, element("p", text.hydrationHint, "detail"));
    }
    if (hasResearch(state, "Fermentation")) {
      const tools = element("div", undefined, "item-controls");
      for (const percent of DISCARD_PERCENTS) tools.append(button(text.discard(percent), () => {
        const count = discard(state, percent);
        return count ? text.discarded(count) : text.noDiscard;
      }));
      panel.append(tools);
    }
  }

  function buildPanel() {
    panel.append(element("p", panelIntros.Build, "detail panel-intro"));
    const stats = element("dl", undefined, "metrics");
    resourceMetric(stats, "rise");
    if (hasResearch(state, "Symbiosis")) resourceMetric(stats, "tang");
    panel.append(stats);
    const buildingsGrid = element("div", undefined, "cards-grid");
    for (const name of BUILDING_NAMES) {
      const building = BUILDINGS[name];
      if (!hasResearch(state, building.research)) continue;
      const row = element("div", undefined, "item");
      const quote = element("p", undefined, "detail item-cost");
      const actions = element("div", undefined, "item-controls");
      const single = button(text.buy(name), () => buy(state, name) ? text.bought(1, name) : text.insufficient);
      const max = button(text.buyMax(name), () => {
        const count = buyMax(state, name);
        return count ? text.bought(count, name) : text.insufficient;
      });
      watch(() => {
        const owned = state.buildings[name];
        const prices = buildingPrices(state, name);
        quote.textContent = `${text.owned(String(owned))}. ${prices.map(({ resource, price }) => priceText(price, resource)).join(" + ")}`;
        quote.title = prices.map(({ resource, price }) => `${price ?? text.outOfReach} ${resourceLabels[resource]}`).join(" + ");
        single.disabled = max.disabled = !prices.every(({ resource, price }) => canAfford(state.resources[resource], price));
      });
      actions.append(single, max);
      row.append(element("h3", name), element("p", buildingBenefits[name], "detail item-desc"), quote, actions);
      buildingsGrid.append(row);
    }
    panel.append(buildingsGrid);
  }

  function murmursPanel() {
    panel.append(element("p", panelIntros.Murmurs, "detail panel-intro"));
    const stats = element("dl", undefined, "metrics");
    resourceMetric(stats, "murmurs");
    panel.append(stats);
    const availableList = element("div", undefined, "cards-grid");
    const completedDetails = element("details", undefined, "completed-research");
    const completedSummary = element("summary");
    const completedGrid = element("div", undefined, "cards-grid");
    completedDetails.append(completedSummary, completedGrid);
    let completedCount = 0;
    for (const name of RESEARCH_NAMES) {
      const { requires } = RESEARCH[name];
      if (requires && !hasResearch(state, requires)) continue;
      const row = element("div", undefined, "item");
      const own = hasResearch(state, name);
      const price = element("p", undefined, "detail item-cost");
      const control = button(name, () => buyResearch(state, name) ? text.researched(name) : text.insufficient);
      watch(() => {
        const cost = researchCost(state, name);
        price.textContent = own ? text.complete : priceText(cost.amount, cost.resource);
        price.title = `${cost.amount} ${resourceLabels[cost.resource]}`;
        control.disabled = own || !canAfford(state.resources[cost.resource], cost.amount);
      });
      row.append(control, element("p", researchBenefits[name], "detail item-desc"), price);
      if (own) {
        completedCount += 1;
        completedGrid.append(row);
      } else {
        availableList.append(row);
      }
    }
    panel.append(availableList);
    if (completedCount > 0) {
      completedSummary.textContent = text.completedResearchSummary(completedCount);
      panel.append(completedDetails);
    }
    if (treatisesUnlocked(state)) {
      const control = button(text.treatise, () => buyTreatise(state) ? text.treatiseBought : text.insufficient);
      const price = element("p", undefined, "detail");
      watch(() => {
        const cost = treatiseCost(state);
        control.disabled = !canAfford(state.resources.murmurs, cost);
        price.textContent = `${text.owned(String(state.treatises))}. ${priceText(cost, "murmurs")}`;
        price.title = `${cost ?? text.outOfReach} ${resourceLabels.murmurs}`;
      });
      panel.append(control, element("p", text.treatiseBenefit), price);
    }
  }

  function settingsPanel() {
    panel.append(element("p", panelIntros.Settings, "detail panel-intro"));
    panel.append(selectField(text.appearance, appearanceLabels, appearance, choice => {
      appearance = choice;
      root.dataset.theme = choice;
      redrawScene();
      try {
        options.saveAppearance?.(choice);
      } catch {
        status.textContent = text.appearanceNotSaved;
      }
    }));
    panel.append(selectField(text.numbers, { suffix: text.suffix, scientific: text.scientific }, style, choice => {
      style = choice;
      if (latestReturn) showReturn(latestReturn);
      try {
        options.saveNumberStyle?.(choice);
      } catch {
        status.textContent = text.numberStyleNotSaved;
      }
      render();
    }));
    const automation = element("fieldset", undefined, "automation-settings");
    automation.append(element("legend", text.automation));
    const helperNames: Record<AutomationHelper, string> = { ratioKeeper: text.ratioKeeper, buildersHand: text.buildersHand, steward: text.steward, bakersTimer: text.bakersTimer };
    const toggles = new Map<AutomationHelper, HTMLInputElement>();
    for (const helper of Object.keys(helperNames) as AutomationHelper[]) {
      const label = element("label", helperNames[helper], "setting");
      const input = element("input");
      input.type = "checkbox";
      input.addEventListener("change", () => {
        if (!canPlay() || !setAutomationEnabled(state, helper, input.checked)) input.checked = state.automation[helper];
      });
      label.append(input);
      toggles.set(helper, input);
      automation.append(label);
    }
    const helperStatus = element("p", undefined, "detail");
    const ratios = element("fieldset");
    ratios.append(element("legend", text.jobRatios));
    const ratioInputs = new Map<typeof WORKER_JOBS[number], HTMLInputElement>();
    const ratioDirty = new Map<typeof WORKER_JOBS[number], boolean>();
    for (const job of WORKER_JOBS) {
      const label = element("label", jobLabels[job], "setting");
      const input = element("input");
      input.type = "number"; input.min = "0"; input.max = "1000000"; input.step = "1"; input.inputMode = "numeric";
      input.setAttribute("aria-label", text.jobRatio(jobLabels[job]));
      input.addEventListener("input", () => { ratioDirty.set(job, true); });
      input.addEventListener("change", () => {
        ratioDirty.set(job, false);
        const value = input.valueAsNumber;
        if (!canPlay() || !setJobRatio(state, job, value)) {
          input.value = String(state.automation.ratios[job]);
          status.textContent = canPlay() ? text.invalidRatio : text.readOnly;
        } else {
          status.textContent = text.ratioUpdated(jobLabels[job]);
        }
      });
      label.append(input); ratioInputs.set(job, input); ratios.append(label);
      watch(() => {
        if (!ratioDirty.get(job) && document.activeElement !== input) {
          input.value = String(state.automation.ratios[job]);
        }
      });
    }
    const timer = element("label", text.bakeAtShelf, "setting");
    const bakeShelf = element("input");
    bakeShelf.type = "number"; bakeShelf.min = String(BAKE_ELIGIBLE_SHELF); bakeShelf.max = "2000"; bakeShelf.step = "1";
    bakeShelf.setAttribute("aria-label", text.bakeAtShelf);
    let bakeShelfDirty = false;
    bakeShelf.addEventListener("input", () => { bakeShelfDirty = true; });
    bakeShelf.addEventListener("change", () => {
      bakeShelfDirty = false;
      if (!canPlay() || !setBakeShelf(state, bakeShelf.valueAsNumber)) {
        bakeShelf.value = String(state.automation.bakeShelf);
        status.textContent = canPlay() ? text.invalidBakeShelf(BAKE_ELIGIBLE_SHELF) : text.readOnly;
      } else {
        status.textContent = text.bakeShelfUpdated(state.automation.bakeShelf);
      }
    });
    timer.append(bakeShelf);
    watch(() => {
      const unlocked = helpersUnlocked(state);
      for (const helper of Object.keys(helperNames) as AutomationHelper[]) {
        const input = toggles.get(helper)!;
        input.checked = state.automation[helper];
        input.disabled = !canPlay() || !unlocked[helper];
      }
      if (!bakeShelfDirty && document.activeElement !== bakeShelf) {
        bakeShelf.value = String(state.automation.bakeShelf);
      }
      helperStatus.textContent = ["ratioKeeper", "buildersHand", "steward", "bakersTimer"].map(helper =>
        unlocked[helper as AutomationHelper] ? "" : text.helperLocked(helperNames[helper as AutomationHelper])).filter(Boolean).join(" ");
      ratios.hidden = !unlocked.ratioKeeper;
      timer.hidden = !unlocked.bakersTimer;
      for (const input of ratioInputs.values()) input.disabled = !canPlay() || !unlocked.ratioKeeper;
      bakeShelf.disabled = !canPlay() || !unlocked.bakersTimer;
    });
    automation.append(helperStatus, ratios, timer);
    panel.append(automation);
    const saveField = element("label", text.save, "setting");
    const saveText = element("textarea");
    saveText.rows = 5;
    saveField.append(saveText);
    const saveActions = element("div", undefined, "item-controls");
    const backupNote = element("p", undefined, "detail");
    watch(() => { backupNote.textContent = options.exportStatus?.() ?? text.exportReminder; });
    function openSave(value: string): string | Promise<string> {
      const incoming = importText(value);
      if (!incoming.ok) return text.importFailed(incoming.problem);
      if (options.importProgress) {
        return options.importProgress(incoming.state).then(opened => opened ? text.imported : text.unavailableWriter);
      }
      state = incoming.state;
      lastFeed = Math.max(lastFeed, state.feedTimes.at(-1) ?? 0);
      return text.imported;
    }
    saveActions.append(button(text.export, () => {
      saveText.value = exportText(state);
      saveText.focus();
      saveText.select();
      options.noteExport?.();
      return text.exported;
    }, false, false), button(text.import, () => openSave(saveText.value), false, false), button(text.downloadSave, () => {
      const file = new Blob([serialise(state)], { type: "application/json" });
      const url = URL.createObjectURL(file);
      const download = element("a");
      download.href = url;
      download.download = "levain-save.json";
      download.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      options.noteExport?.();
      return text.downloaded;
    }, false, false));
    const uploadLabel = element("label", text.uploadSave, "setting");
    const upload = element("input");
    upload.type = "file";
    upload.accept = ".json,text/plain,application/json";
    upload.addEventListener("change", () => {
      const file = upload.files?.item(0);
      if (!file) return;
      upload.value = "";
      act(async () => file.size > SAVE_MAX_BYTES ? text.fileTooLarge : openSave(await file.text()));
    });
    uploadLabel.append(upload);
    let confirmingReset = false;
    const resetActions = element("div", undefined, "danger-actions");
    const resetWarning = element("p", text.hardResetWarning, "detail");
    function performHardReset(): string | Promise<string> {
      const fresh = newGame(options.nextSeed?.() ?? ((state.rng.state + 1) >>> 0 || 1));
      confirmingReset = false;
      if (options.resetProgress) {
        return options.resetProgress(fresh).then(opened => {
          if (!opened) return text.unavailableWriter;
          lastFeed = 0;
          autoBakeFailedBatch = null;
          pendingScrapId = null;
          latestClockMs = null;
          selected = "Jar";
          render();
          return text.hardResetDone;
        });
      }
      if (!canPlay()) return text.readOnly;
      state = fresh;
      lastFeed = 0;
      latestReturn = null;
      returnCard.remove();
      festivalDismissed = false;
      festivalCard.remove();
      autoBakeFailedBatch = null;
      pendingScrapId = null;
      latestClockMs = null;
      selected = "Jar";
      render();
      return text.hardResetDone;
    }
    const resetStart = button(text.hardReset, () => {
      if (!confirmingReset) { confirmingReset = true; render(); return text.hardResetWarning; }
      return performHardReset();
    }, false, false);
    resetStart.classList.add("danger-button");
    const resetConfirm = button(text.confirmHardReset, performHardReset, false, false);
    resetConfirm.classList.add("danger-button");
    const resetCancel = button(text.cancelHardReset, () => {
      confirmingReset = false;
      render();
      resetStart.focus();
      return "";
    }, false, false);
    watch(() => {
      resetStart.hidden = confirmingReset;
      resetWarning.hidden = !confirmingReset;
      resetConfirm.hidden = !confirmingReset;
      resetCancel.hidden = !confirmingReset;
    });
    resetActions.append(resetStart, resetWarning, resetConfirm, resetCancel);
    panel.append(element("p", text.saveHint), saveField, saveActions, uploadLabel, backupNote, resetActions);
  }

  function fridgePanel() {
    panel.append(element("p", panelIntros.Fridge, "detail panel-intro"));
    const location = element("h3");
    const festivalNote = element("p", text.festivalLocation, "detail");
    const festivalToggle = button(text.festivalModeToggle(state.permanent.festivalMode), () => {
      const next = !state.permanent.festivalMode;
      return setFestivalMode(state, next) ? (next ? text.festivalModeOn : text.festivalModeOff) : text.panelUnavailable;
    });
    const doctrineBanner = element("p", undefined, "detail notice-warn fridge-doctrine");
    const mold = element("progress");
    mold.setAttribute("aria-label", text.moldHealth);
    const moldReading = element("p", undefined, "detail");
    const squadBar = element("progress");
    squadBar.setAttribute("aria-label", text.squadHealth);
    const squadReading = element("p", undefined, "detail");
    const fight = element("p");
    const recoveryBanner = element("div", undefined, "detail notice-warn fridge-recovery");
    const recoverySummary = element("p");
    const recoveryDetail = element("p", undefined, "detail");
    recoveryBanner.append(recoverySummary, recoveryDetail);
    const march = button(text.orderMarch, () => overrideMorale(state) ? text.marchOrdered : text.marchUnavailable);
    const banked = element("p");
    const strainDrop = element("p");
    strainDrop.setAttribute("role", "status");
    const result = element("p");
    result.setAttribute("role", "status");
    const grudges = element("p");
    const grudgeExplain = element("p", text.monarchGrudgeExplain, "detail");
    const split = element("p", undefined, "detail batch-split");
    const splitReading = element("output", undefined, "reading");
    splitReading.tabIndex = 0;
    const splitExact = element("span", undefined, "exact");
    splitExact.id = "fridge-split-exact";
    splitReading.setAttribute("aria-describedby", splitExact.id);
    split.append(splitReading, splitExact);
    const forayControls = element("div", undefined, "item");
    const forayShelf = element("input");
    forayShelf.type = "number";
    forayShelf.min = "1";
    forayShelf.step = "1";
    forayShelf.value = String(Math.max(1, clearedShelf(state.fridge)));
    forayShelf.setAttribute("aria-label", text.forayShelf);
    let forayDirty = false;
    const forayLabel = element("label", text.forayShelf);
    forayLabel.append(forayShelf);
    const forayPrice = element("p", undefined, "detail");
    const sendForay = button(text.startForay, () => {
      forayDirty = false;
      return startForay(state, forayShelf.valueAsNumber) ? text.forayStarted : text.forayUnavailable;
    });
    forayShelf.addEventListener("input", () => { forayDirty = true; render(); });
    forayControls.append(forayLabel, sendForay, forayPrice);
    watch(() => {
      const { fridge, guardTarget } = state;
      const { foray, monarchResult } = fridge;
      const { enemy, monarch: index, moldHp } = fridgeEncounter(state);
      const monarch = index === null ? undefined : MONARCH_NAMES[index];
      location.textContent = foray ? text.forayProgress(foray.shelf, foray.jar, FORAY_JARS)
        : text.placeInFridge(fridge.shelf, fridge.jar, monarch ?? text.moldKinds[enemy.kind]);
      const lines = state.permanent.festivalMode ? text.festivalMonarchs : text.monarchs;
      const dialogue = monarch && index !== null ? text.monarchQuote(monarch, lines[index]!.arrival) : "";
      if (monarchDialogue.textContent !== dialogue) monarchDialogue.textContent = dialogue;
      monarchDialogue.hidden = !dialogue || !!timeline?.isRising();
      const outcome = monarchResult ? text.monarchQuote(MONARCH_NAMES[monarchResult.index]!, lines[monarchResult.index]![monarchResult.outcome]) : "";
      if (result.textContent !== outcome) result.textContent = outcome;
      result.hidden = !outcome;
      festivalNote.hidden = !state.permanent.festivalMode;
      festivalToggle.hidden = !state.permanent.festivalStarted;
      festivalToggle.textContent = text.festivalModeToggle(state.permanent.festivalMode);
      const showDoctrinePreview = state.ticks >= DOCTRINE_PREVIEW_TICK && state.doctrine === null;
      doctrineBanner.hidden = !showDoctrinePreview;
      doctrineBanner.textContent = showDoctrinePreview ? text.doctrinePreview(projectedDoctrine(state)) : "";
      const names = MONARCH_NAMES.filter((_, index) => state.permanent.monarchGrudges[index]);
      grudges.hidden = grudgeExplain.hidden = names.length === 0;
      grudges.textContent = names.length ? `${text.monarchGrudges} · ${names.join(", ")}` : "";
      const latest = latestSplit(state);
      split.hidden = latest === null;
      split.classList.remove("split-ahead", "split-behind", "split-matched");
      if (latest) {
        const bestTicks = latest.difference === null ? null : latest.ticks - latest.difference;
        if (latest.difference === null) splitReading.textContent = text.splitFirst(latest.shelf, gameTime(latest.ticks));
        else if (latest.difference < 0) {
          splitReading.textContent = text.splitAhead(latest.shelf, gameTime(-latest.difference));
          split.classList.add("split-ahead");
        } else if (latest.difference > 0) {
          splitReading.textContent = text.splitBehind(latest.shelf, gameTime(latest.difference));
          split.classList.add("split-behind");
        } else {
          splitReading.textContent = text.splitMatched(latest.shelf);
          split.classList.add("split-matched");
        }
        splitExact.textContent = text.splitExact(latest.ticks, latest.ticks / (1 / STEP_SECONDS), bestTicks,
          bestTicks === null ? null : bestTicks / (1 / STEP_SECONDS));
        splitReading.title = splitExact.textContent;
      } else {
        splitReading.textContent = "";
        splitReading.title = "";
        splitExact.textContent = "";
      }
      const cleared = clearedShelf(fridge);
      forayControls.hidden = !hasResearch(state, FORAY_RESEARCH) || foray !== null;
      forayShelf.max = String(Math.max(1, cleared));
      forayShelf.disabled = cleared === 0;
      if (!forayDirty && document.activeElement !== forayShelf) {
        const currentShelf = forayShelf.valueAsNumber;
        if (!Number.isSafeInteger(currentShelf) || currentShelf < 1 || currentShelf > Math.max(1, cleared)) {
          forayShelf.value = String(Math.max(1, cleared));
        }
      }
      const cost = forayCost(state, forayShelf.valueAsNumber);
      sendForay.disabled = !mayStartForay(state, forayShelf.valueAsNumber);
      forayPrice.textContent = cost === null
        ? (cleared === 0 ? text.forayGoal : text.forayOutOfRange(cleared))
        : priceText(cost, "crackers");
      forayPrice.title = cost === null ? "" : `${cost} ${resourceLabels.crackers}`;
      mold.max = enemy.hp;
      mold.value = moldHp;
      const moldValue = text.health(amount(moldHp), amount(enemy.hp));
      moldReading.textContent = `${text.moldHealth} · ${moldValue}`;
      mold.setAttribute("aria-valuetext", moldValue);
      moldReading.title = text.health(String(moldHp), String(enemy.hp));
      const squad = fridge.squad;
      squadBar.hidden = squadReading.hidden = squad === null;
      if (squad) {
        squadBar.max = squad.maxHp;
        squadBar.value = squad.hp;
        const squadValue = text.health(amount(squad.hp), amount(squad.maxHp));
        squadReading.textContent = `${text.squadHealth} · ${squadValue}`;
        squadBar.setAttribute("aria-valuetext", squadValue);
        squadReading.title = text.health(String(squad.hp), String(squad.maxHp));
      }
      const last = fridge.lastLoss;
      const proposed = proposedSquad(state);
      if (moldHp === 0) fight.textContent = text.completeFridge;
      else if (squad) fight.textContent = text.squadFighting(amount(squad.guards), detailedAmount(squad.attack));
      else if (guardTarget === 0) fight.textContent = text.setGuardTarget;
      else if (fridge.restTicks > 0) fight.textContent = text.squadRecovering(amount(fridge.restTicks * STEP_SECONDS));
      else if (last && !moraleAllows(fridge, proposed)) {
        const currentStrength = amount(proposed.attack * proposed.maxHp);
        const requiredStrength = amount(Math.min(VALUE_CAP, last.attack * last.maxHp * MORALE_STRENGTH_FACTOR));
        fight.textContent = text.moraleBlockedStrength(currentStrength, requiredStrength);
      } else fight.textContent = text.waitingGuards(amount(idleCells(state)), amount(guardTarget));
      fight.title = squad ? text.squadFighting(String(squad.guards), String(squad.attack)) : fight.textContent;
      const moraleStopped = Boolean(last && !moraleAllows(fridge, proposed));
      recoveryBanner.hidden = !moraleStopped;
      if (moraleStopped && last) {
        recoverySummary.textContent = text.moraleRecoveryHeader(amount(moldHp), amount(enemy.hp));
        recoverySummary.title = text.exactWithSource(
          text.moraleRecoveryHeader(String(moldHp), String(enemy.hp)),
          text.moldHealth,
        );
        const parts: string[] = [];
        const exactParts: string[] = [];
        const previewState = guardTarget > 0 ? state : { ...state, guardTarget: 1 };
        const basePreview = proposedSquad(previewState);
        let affordableGearText: string | null = null;
        let affordableGearExact: string | null = null;
        let cheapestGearText: string | null = null;
        let cheapestGearExact: string | null = null;
        let cheapestCost = Number.POSITIVE_INFINITY;
        for (const gear of GEAR_NAMES) {
          const cost = gearCost(state, gear);
          if (cost === null) continue;
          const nextGear = proposedSquad(previewState, { ...fridge.gear, [gear]: fridge.gear[gear] + 1 });
          const stat = gear === "Acid Spears" ? "attack" : "maxHp";
          const label = stat === "attack" ? text.guardAttack : text.guardMaximum;
          const price = priceText(cost, "tang");
          const exactPrice = `${cost} ${resourceLabels.tang}`;
          if (canAfford(state.resources.tang, cost) && !affordableGearText) {
            affordableGearText = text.moraleRecoveryGearReady(
              gear, price, label, detailedAmount(basePreview[stat]), detailedAmount(nextGear[stat]),
            );
            affordableGearExact = text.moraleRecoveryGearReady(
              gear, exactPrice, label, String(basePreview[stat]), String(nextGear[stat]),
            );
          }
          if (cost < cheapestCost) {
            cheapestCost = cost;
            cheapestGearText = text.moraleRecoveryGearNext(
              gear, price, label, detailedAmount(basePreview[stat]), detailedAmount(nextGear[stat]),
            );
            cheapestGearExact = text.moraleRecoveryGearNext(
              gear, exactPrice, label, String(basePreview[stat]), String(nextGear[stat]),
            );
          }
        }
        if (affordableGearText && affordableGearExact) {
          parts.push(affordableGearText);
          exactParts.push(affordableGearExact);
        } else if (cheapestGearText && cheapestGearExact) {
          parts.push(cheapestGearText);
          exactParts.push(cheapestGearExact);
        }
        const requiredStrength = Math.min(VALUE_CAP, last.attack * last.maxHp * MORALE_STRENGTH_FACTOR);
        const perGuard = proposedSquad({ ...state, guardTarget: 1 });
        const perGuardStrength = perGuard.attack * perGuard.maxHp;
        if (perGuardStrength > 0) {
          let neededGuards = Math.max(1, Math.floor(Math.sqrt(requiredStrength / perGuardStrength)));
          while (neededGuards < Number.MAX_SAFE_INTEGER
            && ((neededGuards * perGuard.attack) / last.attack) * ((neededGuards * perGuard.maxHp) / last.maxHp) < MORALE_STRENGTH_FACTOR) {
            neededGuards += 1;
          }
          const extraGuards = Math.max(0, neededGuards - guardTarget);
          if (extraGuards > 0) {
            parts.push(text.moraleRecoveryGuards(amount(neededGuards), amount(extraGuards)));
            exactParts.push(text.moraleRecoveryGuards(String(neededGuards), String(extraGuards)));
          }
        }
        recoveryDetail.textContent = parts.join(" ");
        recoveryDetail.title = exactParts.length
          ? `${exactParts.join(" ")} (${text.gear}; ${text.cellsSource}).`
          : "";
      } else {
        recoverySummary.textContent = "";
        recoverySummary.title = "";
        recoveryDetail.textContent = "";
        recoveryDetail.title = "";
      }
      march.hidden = !mayOverrideMorale(state);
      banked.hidden = fridge.bankedMother === 0;
      exactReading(
        banked,
        fridge.bankedMother === 0 ? "" : text.bankedMother(amount(fridge.bankedMother)),
        fridge.bankedMother === 0 ? "" : text.exactWithSource(text.bankedMother(String(fridge.bankedMother)), text.bankedMotherSource),
      );
      const drop = state.permanent.lastStrainDrop;
      const announcement = drop ? (drop.spores > 0 ? text.strainTurnedToSpores(drop.name, amount(drop.spores)) : text.foundStrain(drop.name)) : "";
      if (strainDrop.textContent !== announcement) strainDrop.textContent = announcement;
      strainDrop.hidden = !announcement;
    });
    panel.append(location, festivalNote, festivalToggle);
    if (!timeline) panel.append(monarchDialogue);
    panel.append(doctrineBanner, mold, moldReading, squadBar, squadReading, fight, recoveryBanner, march, banked, strainDrop,
      result, split, grudges, grudgeExplain, forayControls,
      assignmentRow("guard"), element("h3", text.gear, "combat-gear-heading"));
    for (const gear of GEAR_NAMES) {
      const item = element("div", undefined, "item");
      const buyControl = button(text.buyGear(gear), () => buyGear(state, gear) ? text.gearBought(gear) : text.insufficient);
      const preview = element("p", undefined, "detail");
      const price = element("p", undefined, "detail");
      watch(() => {
        const levels = state.fridge.gear;
        const current = proposedSquad(state);
        const next = proposedSquad(state, { ...levels, [gear]: levels[gear] + 1 });
        const stat = gear === "Acid Spears" ? "attack" : "maxHp";
        const label = stat === "attack" ? text.guardAttack : text.guardMaximum;
        preview.textContent = text.gearAtLevel(amount(levels[gear]), detailedAmount(current[stat]), detailedAmount(next[stat]), label);
        preview.title = text.gearAtLevel(String(levels[gear]), String(current[stat]), String(next[stat]), label);
        const cost = gearCost(state, gear);
        price.textContent = priceText(cost, "tang");
        price.title = `${cost ?? text.outOfReach} ${resourceLabels.tang}`;
        buyControl.disabled = !canAfford(state.resources.tang, cost);
      });
      item.append(buyControl, price, preview);
      panel.append(item);
    }
  }

  function bakePanel() {
    const intro = element("p", panelIntros.Bake, "detail panel-intro");
    const goal = element("p");
    const banked = element("p");
    const flavorBonus = element("p", undefined, "detail");
    const quote = element("p");
    const advisor = element("p", undefined, "detail bake-advisor");
    const advisorReading = element("output", undefined, "reading");
    advisorReading.tabIndex = 0;
    const advisorExact = element("span", undefined, "exact");
    advisorExact.id = "bake-advisor-exact";
    advisorReading.setAttribute("aria-describedby", advisorExact.id);
    advisor.append(advisorReading, advisorExact);
    const memory = new Set<ResearchName>();
    const trialChoice = element("select");
    trialChoice.setAttribute("aria-label", text.bakeTrialChoice);
    const normalOption = element("option", text.normalBatch) as HTMLOptionElement;
    normalOption.value = "";
    trialChoice.addEventListener("change", render);
    const trialDetails = element("p", undefined, "detail");
    const trialField = element("label", text.bakeTrialChoice, "setting");
    trialField.append(trialChoice);
    const memoryChoices = element("fieldset", undefined, "memory-choices");
    const memoryLegend = element("legend", text.keepResearch);
    const memoryCount = element("p", undefined, "detail");
    let updateMemoryChecks: (() => void)[] = [];
    let lastResearchKey: string | null = null;
    let lastTrialsKey: string | null = null;
    const rebuildTrialOptions = () => {
      const prev = trialChoice.value;
      const unlocked = unlockedTrials(state);
      trialChoice.replaceChildren(normalOption);
      for (const trial of unlocked) {
        const option = element("option", trial === "Neglect" ? text.neglectOption : trial) as HTMLOptionElement;
        option.value = trial;
        trialChoice.append(option);
      }
      trialChoice.value = unlocked.includes(prev as Trial) ? prev : "";
    };
    const rebuildMemoryChoices = () => {
      for (const kept of [...memory]) {
        if (!hasResearch(state, kept)) memory.delete(kept);
      }
      updateMemoryChecks = [];
      memoryChoices.replaceChildren(memoryLegend, memoryCount);
      for (const name of RESEARCH_NAMES.filter(name => hasResearch(state, name))) {
        const label = element("label", undefined, "memory-option");
        const check = element("input");
        const hint = element("span", undefined, "detail");
        check.type = "checkbox";
        hint.id = `memory-${RESEARCH_NAMES.indexOf(name)}-hint`;
        check.setAttribute("aria-describedby", hint.id);
        const selectionFor = (checked: boolean) => {
          const next = new Set(memory);
          if (checked) next.add(name);
          else next.delete(name);
          return next;
        };
        check.addEventListener("change", () => {
          const candidate = selectionFor(check.checked);
          if (canPlay() && retainedResearch(state, [...candidate])) {
            if (check.checked) memory.add(name);
            else memory.delete(name);
          }
          render();
        });
        updateMemoryChecks.push(() => {
          check.checked = memory.has(name);
          const valid = retainedResearch(state, [...selectionFor(!check.checked)]) !== null;
          const required = RESEARCH[name].requires;
          check.disabled = !canPlay() || !valid;
          hint.textContent = valid ? "" : check.checked ? text.memoryNeeded
            : required && !memory.has(required as ResearchName) ? text.needs(required) : text.memoryFull;
        });
        label.append(check, element("span", name));
        memoryChoices.append(label, hint);
      }
    };
    const actions = element("div", undefined, "item-controls");
    let reviewing = false;
    const review = button(text.reviewBake, () => {
      reviewing = true;
      render();
      confirm.focus();
      return text.bakePrompt;
    }, true);
    const confirm = button(text.confirmBake, () => {
      if (!reviewing) return "";
      const chosen = trialChoice.value as Trial | "";
      const baked = chosen ? bake(state, [...memory], chosen) : bake(state, [...memory]);
      if (!baked) return text.bakeUnavailable;
      if (options.commitBake && !options.commitBake(baked.next)) return text.bakeSaveFailed;
      if (!options.commitBake) state = baked.next;
      if (timeline) {
        timeline.startRising(performance.now());
        updateSceneControls();
        skipRising.focus();
      }
      reviewing = false;
      const result = text.bakeFinished(baked.loaf.kind);
      return baked.sale ? `${result} ${text.rackSold(baked.sale.loaf.kind, amount(baked.sale.loaf.size))}` : result;
    }, true);
    const cancel = button(text.cancelBake, () => {
      reviewing = false;
      render();
      review.focus();
      return "";
    }, false, false);
    actions.append(review, confirm, cancel);
    watch(() => {
      const nextResearchKey = state.research.join("/");
      if (lastResearchKey !== nextResearchKey) {
        lastResearchKey = nextResearchKey;
        rebuildMemoryChoices();
      }
      const nextTrialsKey = unlockedTrials(state).join(",");
      if (lastTrialsKey !== nextTrialsKey) {
        lastTrialsKey = nextTrialsKey;
        rebuildTrialOptions();
      }
      const eligible = mayBake(state);
      goal.textContent = eligible ? text.bakeReady : text.bakeGoal(BAKE_ELIGIBLE_SHELF);
      banked.hidden = !eligible;
      exactReading(
        banked,
        eligible ? text.bankedMother(amount(state.fridge.bankedMother)) : "",
        eligible ? text.exactWithSource(text.bankedMother(String(state.fridge.bankedMother)), text.bankedMotherSource) : "",
      );
      const result = quoteBake(state);
      if (!result) {
        intro.remove();
        flavorBonus.remove();
        quote.remove();
        advisor.remove();
        trialField.remove();
        trialDetails.remove();
        memoryChoices.remove();
        actions.remove();
        return;
      }
      for (const updateCheck of updateMemoryChecks) updateCheck();
      const flavorPercent = Math.min(state.flavor, BAKE_FLAVOR_CAP) / BAKE_FLAVOR_CAP * PERCENT_SCALE;
      flavorBonus.textContent = text.bakeFlavorBonus(detailedAmount(flavorPercent));
      quote.textContent = text.bakeQuote(amount(result.size), result.kind, detailedAmount(result.motherClaimed));
      quote.title = text.bakeQuote(String(result.size), result.kind, String(result.motherClaimed));
      const rates = bakeAdvisor(state, result.motherClaimed);
      advisorReading.textContent = text.bakeRates(detailedAmount(rates.current), detailedAmount(rates.best), rates.peaked);
      advisorExact.textContent = text.bakeRatesExact(rates.current, rates.best, rates.peaked);
      advisorReading.title = advisorExact.textContent;
      const limit = heritageBonus(state, "Memory");
      memoryChoices.hidden = limit === 0 || state.research.length === 0;
      const kept = retainedResearch(state, [...memory]) ?? [];
      for (const option of Array.from(trialChoice.options)) {
        if (option.value) option.disabled = !canStartTrial(state, option.value as Trial, kept);
      }
      if (trialChoice.value !== "" && trialChoice.selectedOptions[0]?.disabled) {
        trialChoice.value = "";
        status.textContent = text.neglectDeselected;
      }
      confirm.disabled = trialChoice.value !== "" && trialChoice.selectedOptions[0]?.disabled === true;
      trialField.hidden = unlockedTrials(state).length === 0;
      const selectedTrial = trialChoice.value as Trial | "";
      trialDetails.textContent = selectedTrial ? text.trialBrief(selectedTrial, TRIAL_TARGET_SHELF[selectedTrial]) : "";
      memoryCount.textContent = text.memoryCount(memory.size, limit);
      if (!actions.isConnected) {
        goal.before(intro);
        panel.append(flavorBonus, quote, advisor, trialField, trialDetails, memoryChoices, actions);
      }
      review.hidden = reviewing;
      confirm.hidden = cancel.hidden = !reviewing;
    });
    panel.append(goal, banked);
  }

  function heritagePanel() {
    panel.append(element("p", panelIntros.Heritage, "detail panel-intro"));
    const mother = element("p");
    watch(() => {
      exactReading(
        mother,
        text.motherBalance(detailedAmount(state.permanent.mother)),
        text.exactWithSource(text.motherBalance(String(state.permanent.mother)), text.motherSource),
      );
    });
    panel.append(mother);
    function effect(name: HeritageName, level: number, exact: boolean): string {
      const format = exact ? String : detailedAmount;
      const perLevel = HERITAGE[name].effect;
      switch (name) {
        case "Memory":
        case "Lineage": return format(level * perLevel);
        case "Thrift": return `×${format(perLevel ** level)}`;
        case "Cold Patience": return `${format(awayCapSeconds(level) / SECONDS_PER_MINUTE ** 2)}h`;
        case "Head Start": return format(STARTING_CELLS + level * perLevel);
        default: return `+${format(level * (perLevel * PERCENT_SCALE))}%`;
      }
    }
    const heritageGrid = element("div", undefined, "cards-grid");
    for (const name of HERITAGE_NAMES) {
      const item = element("div", undefined, "item");
      const reading = element("p", undefined, "detail item-desc");
      const cost = element("p", undefined, "detail item-cost");
      const control = button(text.buyHeritage(name), () => buyHeritage(state, name) ? text.heritageBought(name) : text.insufficient);
      cost.id = `heritage-${HERITAGE_NAMES.indexOf(name)}-cost`;
      control.setAttribute("aria-describedby", cost.id);
      watch(() => {
        const level = state.permanent.heritage[name];
        const unlocked = heritageUnlocked(state, name);
        const price = heritageCost(state, name);
        const { max, requires } = HERITAGE[name];
        const capped = max !== undefined && level >= max;
        const before = effect(name, level, false);
        reading.textContent = `${text.heritageLevel(level)} · ${heritageEffectLabels[name]} ${before}${capped ? "" : ` → ${effect(name, level + 1, false)}`}`;
        reading.title = `${heritageEffectLabels[name]} ${effect(name, level, true)}${capped ? "" : ` → ${effect(name, level + 1, true)}`}`;
        const opens = requires?.bakes ? text.heritageNeedsBakes(requires.bakes)
          : requires?.shelf ? text.heritageNeedsShelf(requires.shelf)
          : requires?.away ? text.heritageNeedsAway : text.heritageNeedsStrain;
        const formattedPrice = price === null ? null : price < 1000 ? String(price) : formatCost(price, style);
        cost.textContent = !unlocked ? opens : capped ? text.heritageMax : formattedPrice === null ? text.outOfReach : text.heritagePrice(formattedPrice);
        cost.title = !unlocked || capped || price === null ? "" : text.heritagePrice(String(price));
        control.disabled = !unlocked || !canAfford(state.permanent.mother, price);
      });
      item.append(element("h3", name), reading, cost, control);
      heritageGrid.append(item);
    }
    panel.append(heritageGrid);
  }

  function bakeryPanel() {
    panel.append(element("p", panelIntros.Bakery, "detail panel-intro"));
    const rack = element("p");
    const latest = element("p");
    const rackList = element("div", undefined, "bakery-rack");
    const windowGrid = element("div", undefined, "bakery-window");
    windowGrid.setAttribute("role", "group");
    windowGrid.setAttribute("aria-label", text.bakeryWindowLabel);
    const arrangementsGuide = element("section", undefined, "bakery-arrangements-guide");
    const arrangementsGuideTitle = element("p", undefined, "bakery-guide-summary");
    const arrangementsGuideItems = element("div", undefined, "bakery-guide-items");
    arrangementsGuide.append(arrangementsGuideTitle, arrangementsGuideItems);
    const arrangementHeading = element("h3", text.bakeryArrangements);
    const arrangementList = element("ul");
    const bonusList = element("ul");
    const message = element("p", undefined, "detail");
    let selectedId: number | null = null;
    let confirmingSale = false;
    let bakeryKey = "";
    watch(() => {
      const loaves = state.permanent.loaves;
      exactReading(
        rack,
        text.rackCount(amount(loaves.length)),
        text.exactWithSource(text.rackCount(String(loaves.length)), text.rackSource),
      );
      const loaf = loaves.at(-1);
      latest.textContent = loaf ? text.latestLoaf(loaf.kind, amount(loaf.size)) : "";
      const cards = [...loaves, ...state.permanent.bakeryWindow.map(entry => entry.loaf)];
      if (!cards.some(item => item.id === selectedId)) {
        selectedId = null;
        confirmingSale = false;
      }
      const limit = bakerySlotLimit(state);
      const bonuses = loafBonuses(state);
      const nextBakeryKey = JSON.stringify({
        style,
        playable: canPlay(),
        selectedId,
        limit,
        loaves: loaves.map(item => [item.id, item.kind, item.size]),
        window: state.permanent.bakeryWindow.map(entry => [entry.slot, entry.loaf.id, entry.loaf.kind, entry.loaf.size]),
        arrangements: state.permanent.arrangements,
        bonuses,
      });
      if (bakeryKey !== nextBakeryKey) {
        bakeryKey = nextBakeryKey;
        const focused = document.activeElement;
        const focusKey = focused instanceof HTMLElement && panel.contains(focused) ? focused.dataset.bakeryFocus : undefined;
        rackList.replaceChildren(...loaves.map(item => {
          const control = element("button", text.bakerySelect(item.id, item.kind, amount(item.size)));
          control.type = "button";
          control.dataset.bakeryFocus = `loaf-${item.id}`;
          control.setAttribute("aria-pressed", String(selectedId === item.id));
          control.addEventListener("click", () => { selectedId = item.id; confirmingSale = false; render(); });
          return control;
        }));
        const placed = new Map(state.permanent.bakeryWindow.map(entry => [entry.slot, entry.loaf]));
        if (selectedId !== null) windowGrid.dataset.placing = "true";
        else delete windowGrid.dataset.placing;
        const windowButtons: HTMLButtonElement[] = [];
        for (let row = BAKERY_SIDE - 1; row >= 0; row -= 1) {
          for (let column = 0; column < BAKERY_SIDE; column += 1) {
            const slot = row * BAKERY_SIDE + column;
            const item = placed.get(slot);
            const label = item ? text.bakerySlot(slot + 1, text.bakeryLoafSize(item.kind, amount(item.size))) : text.bakeryEmpty(slot + 1);
            const control = element("button", undefined);
            control.type = "button";
            control.dataset.bakeryFocus = `slot-${slot}`;
            control.setAttribute("aria-label", label);
            control.setAttribute("aria-pressed", String(item !== undefined && selectedId === item.id));
            if (item) {
              control.dataset.occupied = "true";
              control.append(loafArtSvg(item.kind, item.size), element("span", label, "bakery-slot-label"));
            } else {
              control.dataset.empty = "true";
              control.append(element("span", label, "bakery-slot-label"));
            }
            control.disabled = !item && (slot >= limit || selectedId === null);
            control.title = slot >= limit ? text.bakeryLocked : item ? text.bakeryLoafSize(item.kind, String(item.size)) : text.bakeryPlaceHere;
            control.addEventListener("click", () => {
              if (item) {
                selectedId = item.id;
                confirmingSale = false;
              } else if (selectedId !== null) {
                confirmingSale = false;
                if (!moveLoaf(state, selectedId, slot)) message.textContent = text.bakeryLocked;
                else message.textContent = text.bakeryMoved;
              }
              render();
            });
            windowButtons.push(control);
          }
        }
        windowGrid.replaceChildren(...windowButtons);
        arrangementsGuideTitle.textContent = text.bakeryGuideSummary(state.permanent.arrangements.length, BAKERY_ARRANGEMENTS.length);
        arrangementsGuideItems.replaceChildren(...BAKERY_ARRANGEMENTS.map(name => {
          const earned = state.permanent.arrangements.includes(name);
          const hint = bakeryArrangementInfo[name].split(" · Reward:")[0]!;
          const item = element("div", earned ? text.bakeryGuideEarned(name) : text.bakeryGuideHint(name, hint), "bakery-guide-item");
          item.dataset.earned = String(earned);
          return item;
        }));
        arrangementList.replaceChildren(...BAKERY_ARRANGEMENTS.map(name =>
          element("li", `${text.bakeryArrangement(name, state.permanent.arrangements.includes(name))}: ${bakeryArrangementInfo[name]}`)));
        bonusList.replaceChildren(...bonuses.map(item => element("li", text.bakeryBonus(item.kind, String(item.percent)))));
        if (focusKey) {
          const restored = Array.from(panel.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"))
            .find(control => control.dataset.bakeryFocus === focusKey);
          restored?.focus();
        }
      }
      message.textContent = selectedId !== null && loaves.some(item => item.id === selectedId) && loaves.length >= BAKERY_RACK_LIMIT ? text.bakeryCap : message.textContent;
    });
    const move = button(text.bakeryPlace, () => {
      if (selectedId === null) return text.panelUnavailable;
      const limit = bakerySlotLimit(state);
      const occupied = new Set(state.permanent.bakeryWindow.map(entry => entry.slot));
      let empty = -1;
      for (let slot = 0; slot < limit; slot += 1) {
        if (!occupied.has(slot)) { empty = slot; break; }
      }
      if (empty < 0 || !moveLoaf(state, selectedId, empty)) return text.bakeryLocked;
      selectedId = null;
      confirmingSale = false;
      return text.bakeryMoved;
    });
    const back = button(text.bakeryReturn, () => {
      if (selectedId === null || !moveLoaf(state, selectedId, null)) return text.bakeryCap;
      selectedId = null;
      confirmingSale = false;
      return text.bakeryReturned;
    });
    const sale = element("p", text.bakeryChooseSell, "detail");
    const saleActions = element("div", undefined, "item-controls");
    const sellStart = button(text.bakerySellStart, () => {
      if (selectedId === null) return text.panelUnavailable;
      confirmingSale = true;
      render();
      confirmSale.focus();
      return "";
    }, false, false);
    const confirmSale = button(text.bakeryConfirmSale, () => {
      if (selectedId === null) return text.panelUnavailable;
      const sold = sellLoaf(state, selectedId);
      if (!sold) return text.panelUnavailable;
      selectedId = null;
      confirmingSale = false;
      return text.bakerySold(amount(sold.refund));
    });
    const cancelSale = button(text.bakeryCancelSale, () => {
      confirmingSale = false;
      render();
      sellStart.focus();
      return "";
    }, false, false);
    saleActions.append(sellStart, confirmSale, cancelSale);
    watch(() => {
      const selectedLoaf = [...state.permanent.loaves, ...state.permanent.bakeryWindow.map(entry => entry.loaf)].find(item => item.id === selectedId);
      sale.textContent = selectedLoaf ? text.bakerySell(selectedLoaf.kind, detailedAmount(selectedLoaf.size), detailedAmount(selectedLoaf.motherClaimed * 0.1)) : text.bakeryChooseSell;
      sellStart.hidden = selectedLoaf === undefined || confirmingSale;
      confirmSale.hidden = cancelSale.hidden = selectedLoaf === undefined || !confirmingSale;
      move.disabled = selectedLoaf === undefined || state.permanent.bakeryWindow.some(entry => entry.loaf.id === selectedId);
      back.disabled = selectedLoaf === undefined || !state.permanent.bakeryWindow.some(entry => entry.loaf.id === selectedId) || state.permanent.loaves.length >= BAKERY_RACK_LIMIT;
    });
    panel.append(rack, latest, rackList, move, back, sale, saleActions, windowGrid, arrangementsGuide, arrangementHeading, arrangementList, element("h3", text.bakeryWindowBonuses), bonusList, message);
  }

  function strainsPanel() {
    panel.append(element("p", panelIntros.Strains, "detail panel-intro"));
    const spores = element("p");
    const slots = element("p", undefined, "detail");
    const activeHeading = element("h3");
    activeHeading.tabIndex = -1;
    const activeList = element("div", undefined, "strain-list");
    const keepsakeHeading = element("h3");
    const keepsakeList = element("div", undefined, "strain-list");
    const shelfHeading = element("h3");
    const shelfList = element("div", undefined, "strain-list");
    function dynamicButton(label: string, action: () => string, disabled: boolean, tooltip?: string, ariaLabel?: string, focusKey?: string) {
      const control = element("button", label);
      control.type = "button";
      control.disabled = !canPlay() || disabled;
      if (!canPlay()) control.setAttribute("aria-disabled", "true");
      if (tooltip) control.title = tooltip;
      if (ariaLabel) control.setAttribute("aria-label", ariaLabel);
      if (focusKey) control.dataset.focusKey = focusKey;
      control.addEventListener("click", () => act(() => canPlay() ? action() : text.readOnly));
      return control;
    }
    let lastKey = "";
    watch(() => {
      const activeMax = activeStrainLimit(state.permanent.bakes, state.permanent.trialsWon.includes("Contamination"));
      const keepsakeMax = state.permanent.heritage.Lineage + bakeryKeepsakeSlots(state);
      const ownedStrains = [...state.permanent.activeStrains, ...state.permanent.keepsakeStrains, ...state.permanent.strainShelf];
      if (pendingScrapId !== null && !ownedStrains.some(strain => strain.id === pendingScrapId)) {
        pendingScrapId = null;
      }
      exactReading(
        spores,
        text.sporesBalance(amount(state.permanent.spores)),
        text.exactWithSource(text.sporesBalance(String(state.permanent.spores)), text.sporesSource),
      );
      slots.textContent = text.strainSlots(
        state.permanent.activeStrains.length, activeMax,
        state.permanent.keepsakeStrains.length, keepsakeMax,
        state.permanent.strainShelf.length, STRAIN_SHELF_LIMIT,
      );
      activeHeading.textContent = text.strainSectionActive(state.permanent.activeStrains.length, activeMax);
      keepsakeHeading.textContent = text.strainSectionKeepsake(state.permanent.keepsakeStrains.length, keepsakeMax);
      shelfHeading.textContent = text.strainSectionShelf(state.permanent.strainShelf.length, STRAIN_SHELF_LIMIT);
      const snapshotKey = JSON.stringify({
        style,
        playable: canPlay(),
        spores: state.permanent.spores,
        pendingScrapId,
        activeMax,
        keepsakeMax,
        active: state.permanent.activeStrains,
        keepsake: state.permanent.keepsakeStrains,
        shelf: state.permanent.strainShelf,
      });
      if (snapshotKey === lastKey) return;
      lastKey = snapshotKey;
      const focused = document.activeElement;
      const hadPanelFocus = focused instanceof HTMLElement && panel.contains(focused);
      const focusKey = hadPanelFocus ? focused.dataset.focusKey : undefined;
      function strainCard(strain: Strain, location: "active" | "keepsake" | "shelf") {
        const card = element("div", undefined, "item");
        card.append(element("h4", text.strainTitle(strain.name, strain.tier)));
        const cost = strainRerollCost(strain);
        const bonuses = element("div", undefined, "item-controls");
        strain.bonuses.forEach((bonus, bonusIndex) => {
          const kindLabel = strainBonusLabels[bonus.kind];
          const costLabel = cost === null ? text.outOfReach : text.sporesCount(amount(cost));
          const label = text.rerollStrainBonus(kindLabel, bonus.percent, costLabel);
          bonuses.append(dynamicButton(
            label,
            () => rerollStrain(state, strain.id, bonusIndex) ? text.strainRerolled(strain.name) : text.insufficient,
            cost === null || state.permanent.spores < cost,
            cost === null ? text.outOfReach : text.sporesCount(String(cost)),
            text.strainButtonLabel(label, strain.name),
            `${strain.id}:reroll:${bonusIndex}`,
          ));
        });
        const actions = element("div", undefined, "item-controls");
        if (location !== "active") {
          actions.append(dynamicButton(
            text.strainActivate,
            () => moveStrain(state, strain.id, "active") ? text.strainMoved(strain.name) : text.strainMoveFailed,
            state.permanent.activeStrains.length >= activeMax,
            undefined,
            text.strainButtonLabel(text.strainActivate, strain.name),
            `${strain.id}:active`,
          ));
        }
        if (location !== "keepsake") {
          actions.append(dynamicButton(
            text.strainKeep,
            () => moveStrain(state, strain.id, "keepsake") ? text.strainMoved(strain.name) : text.strainMoveFailed,
            state.permanent.keepsakeStrains.length >= keepsakeMax,
            undefined,
            text.strainButtonLabel(text.strainKeep, strain.name),
            `${strain.id}:keepsake`,
          ));
        }
        if (location !== "shelf") {
          actions.append(dynamicButton(
            text.strainShelf,
            () => moveStrain(state, strain.id, "shelf") ? text.strainMoved(strain.name) : text.strainMoveFailed,
            state.permanent.strainShelf.length >= STRAIN_SHELF_LIMIT,
            undefined,
            text.strainButtonLabel(text.strainShelf, strain.name),
            `${strain.id}:shelf`,
          ));
        }
        const refund = strainSporeValue(strain.tier);
        const rare = strain.tier === "Ancient" || strain.tier === "Legendary";
        const confirmingScrap = rare && pendingScrapId === strain.id;
        if (confirmingScrap) {
          const confirmBtn = dynamicButton(
            text.confirmScrapStrain,
            () => {
              pendingScrapId = null;
              return scrapStrain(state, strain.id) ? text.strainScrapped(strain.name, amount(refund)) : text.panelUnavailable;
            },
            false,
            text.sporesCount(String(refund)),
            text.strainButtonLabel(text.confirmScrapStrain, strain.name),
            `${strain.id}:scrap-confirm`,
          );
          confirmBtn.classList.add("danger-button");
          const cancelBtn = dynamicButton(
            text.cancelScrapStrain,
            () => {
              pendingScrapId = null;
              return "";
            },
            false,
            undefined,
            text.strainButtonLabel(text.cancelScrapStrain, strain.name),
            `${strain.id}:scrap-cancel`,
          );
          actions.append(confirmBtn, cancelBtn);
          card.append(bonuses, element("p", text.scrapStrainConfirmPrompt(strain.name, strain.tier, amount(refund)), "detail"), actions);
        } else {
          const scrapLabel = text.scrapStrain(amount(refund));
          actions.append(dynamicButton(
            scrapLabel,
            () => {
              if (rare) {
                pendingScrapId = strain.id;
                return text.scrapStrainConfirmPrompt(strain.name, strain.tier, amount(refund));
              }
              return scrapStrain(state, strain.id) ? text.strainScrapped(strain.name, amount(refund)) : text.panelUnavailable;
            },
            false,
            text.sporesCount(String(refund)),
            text.strainButtonLabel(scrapLabel, strain.name),
            `${strain.id}:scrap`,
          ));
          card.append(bonuses, actions);
        }
        return card;
      }
      function fillList(target: HTMLElement, list: Strain[], location: "active" | "keepsake" | "shelf", emptyText: string) {
        if (list.length === 0) target.replaceChildren(element("p", emptyText, "detail"));
        else target.replaceChildren(...list.map(strain => strainCard(strain, location)));
      }
      fillList(activeList, state.permanent.activeStrains, "active", text.strainEmptyActive);
      fillList(keepsakeList, state.permanent.keepsakeStrains, "keepsake", text.strainEmptyKeepsake);
      fillList(shelfList, state.permanent.strainShelf, "shelf", text.strainEmptyShelf);
      if (hadPanelFocus) {
        const enabled = Array.from(panel.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
        const targetKey = focusKey?.endsWith(":scrap") && pendingScrapId !== null
          ? `${focusKey}-confirm`
          : focusKey?.endsWith(":scrap-cancel")
            ? focusKey.replace(/:scrap-cancel$/, ":scrap")
            : focusKey;
        const match = targetKey ? enabled.find(control => control.dataset.focusKey === targetKey) : undefined;
        const safeFallback = enabled.find(control => !control.dataset.focusKey?.includes(":reroll:"));
        if (match) match.focus();
        else if (safeFallback) safeFallback.focus();
        else activeHeading.focus();
      }
    });
    panel.append(
      spores, slots,
      activeHeading, element("p", text.strainActiveNote, "detail"), activeList,
      keepsakeHeading, element("p", text.strainKeepsakeNote, "detail"), keepsakeList,
      shelfHeading, element("p", text.strainShelfNote, "detail"), shelfList,
    );
  }

  function trialsPanel() {
    panel.append(element("p", panelIntros.Trials, "detail panel-intro"));
    const nextBakeNote = element("p", text.trialsNextBakeNote, "detail");
    const openBake = button(text.openBakeTab, () => {
      status.textContent = "";
      selected = "Bake";
      render();
      return "";
    }, false, false);
    const available = element("p");
    const current = element("p");
    const catalog = element("div", undefined, "cards-grid");
    for (const trial of TRIAL_NAMES) {
      const card = element("div", undefined, "item");
      card.append(
        element("h3", trial),
        element("p", `${trial} opens at best shelf ${TRIAL_OPEN_SHELF[trial]}, clear shelf ${TRIAL_TARGET_SHELF[trial]} to win.`, "detail"),
        element("p", `Rule: ${trialRules[trial]}`, "item-desc"),
        element("p", `Reward: ${trialRewards[trial]}`, "detail item-cost"),
      );
      catalog.append(card);
    }
    const wins = element("p");
    let confirming = false;
    const abandon = button(text.abandonTrial, () => {
      if (!confirming) { confirming = true; render(); return text.confirmAbandonTrial; }
      abandonTrial(state);
      confirming = false;
      render();
      return text.trialAbandoned;
    });
    const cancel = button(text.cancelAbandonTrial, () => { confirming = false; render(); return ""; }, false, false);
    watch(() => {
      available.textContent = text.availableTrials(unlockedTrials(state).join(", ") || text.noneYet);
      current.textContent = state.activeTrial ? text.trialProgress(state.activeTrial, TRIAL_TARGET_SHELF[state.activeTrial], state.fridge.shelf - 1) : text.noActiveTrial;
      wins.textContent = text.trialWins(state.permanent.trialsWon.join(", ") || text.noneYet);
      openBake.hidden = !isShown(state, "Bake") || state.activeTrial !== null;
      abandon.hidden = state.activeTrial === null;
      abandon.textContent = confirming ? text.confirmAbandonTrial : text.abandonTrial;
      cancel.hidden = !confirming;
    });
    panel.append(nextBakeNote, openBake, available, catalog, wins, current, abandon, cancel);
  }

  function shotsPanel() {
    panel.append(element("p", panelIntros["Crumb Shots"], "detail panel-intro"));
    const heading = element("h3", text.crumbShots);
    heading.id = "earned-crumb-shots";
    heading.tabIndex = -1;
    const summary = element("p", undefined, "detail");
    const shots = element("ul", undefined, "earned-shots");
    const album = element("div", undefined, "crumb-album");
    let lastShotsKey: string | null = null;
    watch(() => {
      exactReading(
        summary,
        text.shotSummary(state.milestones.shots.length, CRUMB_SHOTS.length),
        text.exactWithSource(text.shotSummaryExact(state.milestones.shots.length, CRUMB_SHOTS.length), text.shotBonus),
      );
      const shotsKey = state.milestones.shots.join(",");
      if (shotsKey === lastShotsKey) return;
      lastShotsKey = shotsKey;
      shots.replaceChildren(...state.milestones.shots.map(id => {
        const [title, description] = crumbShotText[id];
        return element("li", `${title}: ${description}`);
      }));
      album.replaceChildren(...CRUMB_SHOTS.map(rule => {
        const figure = element("figure", undefined, "crumb-photo");
        const earned = state.milestones.shots.includes(rule.id);
        const masked = rule.hidden && !earned;
        figure.dataset.state = earned ? "earned" : masked ? "hidden" : "unearned";
        const caption = element("figcaption");
        if (masked) {
          caption.append(
            element("strong", text.shotHiddenTitle),
            element("p", text.shotHiddenHint),
            element("p", text.shotHiddenStatus, "detail"),
          );
        } else {
          const [title, description] = crumbShotText[rule.id];
          caption.append(
            element("strong", title),
            element("p", description),
            element("p", earned ? text.shotEarnedStatus : text.shotUnearnedStatus, "detail"),
          );
        }
        figure.append(caption);
        return figure;
      }));
    });
    panel.append(heading, summary, element("p", text.shotBonus), shots, album);
  }

  function chroniclePanel() {
    panel.append(element("p", panelIntros.Chronicle, "detail panel-intro"));
    const beliefs = element("p");
    const wallHeading = element("h3", text.wallTitle);
    const wall = element("ol", undefined, "wall-records");
    const pages = element("ol", undefined, "chronicle-pages");
    const pageCount = element("p");
    watch(() => {
      beliefs.hidden = state.doctrine === null;
      beliefs.textContent = state.doctrine ? text.doctrineSettled(state.doctrine) : "";
      pages.replaceChildren(...state.milestones.pages.map(id => element("li", chroniclePageText[id])));
      pageCount.textContent = text.pageCount(chroniclePageCount(state));
      wall.replaceChildren(...state.permanent.wall.slice().reverse().map(record => {
        const monarch = MONARCH_NAMES[record.monarchIndex] ?? text.moldKinds.Monarch;
        return element("li", text.wallRecord(record.name, record.shelf, record.batch + 1, monarch));
      }));
    });
    panel.append(element("p", text.chronicle), beliefs, wallHeading, wall,
      element("h3", text.chroniclePages), pageCount, pages);
  }

  const panels: Partial<Record<Tab, () => void>> = {
    Jar: jarPanel, Work: workPanel, Build: buildPanel, Murmurs: murmursPanel,
    Fridge: fridgePanel, Bake: bakePanel, Heritage: heritagePanel, Trials: trialsPanel,
    Strains: strainsPanel, Bakery: bakeryPanel,
    Chronicle: chroniclePanel, "Crumb Shots": shotsPanel, Settings: settingsPanel,
  };

  type TabGroup = "batch" | "fridge" | "progress" | "bakery" | "album" | "settings";
  const tabGroups: Record<Tab, TabGroup> = {
    Jar: "batch", Work: "batch", Build: "batch", Murmurs: "batch",
    Fridge: "fridge",
    Bake: "progress", Heritage: "progress", Trials: "progress", Strains: "progress",
    Bakery: "bakery",
    Chronicle: "album", "Crumb Shots": "album",
    Settings: "settings",
  };

  function tabReady(tab: Tab): boolean {
    if (tab === "Jar") return state.minute.raisin.pending || state.daily.pendingDay !== null;
    if (tab === "Bake") return mayBake(state);
    if (tab === "Murmurs") {
      return RESEARCH_NAMES.some(name => {
        if (hasResearch(state, name)) return false;
        const { requires } = RESEARCH[name];
        if (requires && !hasResearch(state, requires)) return false;
        const cost = researchCost(state, name);
        return canAfford(state.resources[cost.resource], cost.amount);
      });
    }
    return false;
  }

  function renderTabs(open: Tab[]) {
    const key = open.join("/");
    if (tabsKey !== key) {
      const restore = Array.from(tabs.children).findIndex(child => child === document.activeElement);
      const previousTab = tabs.children.item(restore)?.id;
      tabs.replaceChildren(...open.map((tab, index) => {
        const control = element("button", tabLabels[tab]);
        control.id = `tab-${tab}`;
        control.type = "button";
        control.setAttribute("role", "tab");
        control.setAttribute("aria-controls", panel.id);
        control.dataset.group = tabGroups[tab];
        if (index > 0 && tabGroups[open[index - 1]!] !== tabGroups[tab]) {
          control.dataset.groupStart = "true";
        }
        control.addEventListener("click", () => {
          if (selected !== tab) status.textContent = "";
          selected = tab;
          render();
        });
        control.addEventListener("keydown", event => {
          let next: number | undefined;
          if (event.key === "ArrowRight") next = (index + 1) % open.length;
          if (event.key === "ArrowLeft") next = (index - 1 + open.length) % open.length;
          if (event.key === "Home") next = 0;
          if (event.key === "End") next = open.length - 1;
          if (next === undefined) return;
          event.preventDefault();
          const nextTab = open[next]!;
          if (selected !== nextTab) status.textContent = "";
          selected = nextTab;
          render();
          (tabs.children.item(next) as HTMLElement).focus();
        });
        return control;
      }));
      tabsKey = key;
      const restored = Array.from(tabs.children).find(child => child.id === previousTab) as HTMLElement | undefined;
      restored?.focus();
    }
    for (const child of Array.from(tabs.children) as HTMLElement[]) {
      const tab = child.id.slice("tab-".length) as Tab;
      const active = tab === selected;
      child.setAttribute("aria-selected", String(active));
      child.tabIndex = active ? 0 : -1;
      if (tabReady(tab)) child.dataset.ready = "true";
      else delete child.dataset.ready;
    }
    panel.setAttribute("aria-labelledby", `tab-${selected}`);
  }

  function redrawScene() {
    timeline?.invalidate();
  }

  function updateSceneControls() {
    const rising = !!timeline?.isRising();
    const hadSkipFocus = document.activeElement === skipRising;
    skipRising.hidden = !rising;
    monarchDialogue.hidden = rising || selected !== "Fridge" || !monarchDialogue.textContent;
    if (!rising && hadSkipFocus) tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }

  function sceneFrame(time: number) {
    const mode = options.sceneMode?.() ?? { hidden: false, reduced: true };
    const wasRising = timeline?.isRising();
    const result = timeline?.frame(state, time, mode.hidden, mode.reduced, selected === "Fridge" ? fridgeEncounter(state) : null);
    if (result && selected === "Jar" && !mode.hidden && !timeline?.isRising()) {
      paintedHitCells = paintedCells(state, time, !mode.reduced).slice(0, result.cells);
    } else if (mode.hidden || timeline?.isRising() || selected !== "Jar") {
      paintedHitCells = [];
    }
    if (wasRising !== timeline?.isRising()) updateSceneControls();
    return result;
  }

  const hudSlots = new Map<string, {
    wrap: HTMLElement;
    item: HTMLElement;
    labelEl: HTMLElement;
    valueEl: HTMLElement;
    rateEl: HTMLElement;
    exactEl: HTMLElement;
  }>();
  let hudOrderKey = "";

  function updateHud() {
    const rates = currentRates(state, options.now());
    const specs: { key: string; label: string; value: string; exactValue: string; source: string; rate?: number }[] = [];
    const addItem = (key: string, label: string, value: string, exactValue: string, source: string, rate?: number) => {
      specs.push({ key, label, value, exactValue, source, rate });
    };
    addItem(
      "cells",
      text.cells,
      `${amount(state.cells)} / ${amount(state.housing)}`,
      `${state.cells} / ${state.housing} ${text.cells.toLowerCase()}`,
      `${text.cellsSource}; ${text.capacitySource}`,
      rates.cells,
    );
    addItem(
      "flour",
      resourceLabels.flour,
      `${amount(state.resources.flour)} / ${amount(state.flourCap)}`,
      `${state.resources.flour} / ${state.flourCap} ${resourceLabels.flour}`,
      `${resourceSources.flour}; ${text.capSource}`,
      rates.flour,
    );
    if (hasResearch(state, "Diastase") || state.resources.sugar > 0) {
      addItem(
        "sugar",
        resourceLabels.sugar,
        `${amount(state.resources.sugar)} / ${amount(state.flourCap)}`,
        `${state.resources.sugar} / ${state.flourCap} ${resourceLabels.sugar}`,
        `${resourceSources.sugar}; ${text.capSource}`,
        rates.sugar,
      );
    }
    if (hasResearch(state, "Fermentation") || state.resources.rise > 0) {
      addItem("rise", resourceLabels.rise, amount(state.resources.rise), `${state.resources.rise} ${resourceLabels.rise}`, resourceSources.rise, rates.rise);
    }
    if (hasResearch(state, "Symbiosis") || state.resources.tang > 0) {
      addItem("tang", resourceLabels.tang, amount(state.resources.tang), `${state.resources.tang} ${resourceLabels.tang}`, resourceSources.tang, rates.tang);
    }
    if (isShown(state, "Work") || isShown(state, "Murmurs") || state.murmursEver > 0 || state.resources.murmurs > 0) {
      addItem("murmurs", resourceLabels.murmurs, amount(state.resources.murmurs), `${state.resources.murmurs} ${resourceLabels.murmurs}`, resourceSources.murmurs, rates.murmurs);
    }
    if (state.permanent.mother > 0 || state.fridge.bankedMother > 0 || isShown(state, "Bake") || isShown(state, "Heritage")) {
      addItem("mother", text.hudMother, detailedAmount(state.permanent.mother), `${state.permanent.mother} ${text.hudMother}`, text.motherSource);
    }
    if (state.flavor > 0) {
      addItem("flavor", text.hudFlavor, amount(state.flavor), `${state.flavor} ${text.hudFlavor}`, text.flavorSource);
    }
    if (isShown(state, "Fridge")) {
      addItem(
        "shelf",
        text.hudShelf,
        text.hudShelfValue(state.fridge.shelf, state.fridge.jar),
        `Shelf ${state.fridge.shelf}, jar ${state.fridge.jar} of 10 (best shelf ${state.bestShelf})`,
        text.shelfSource,
      );
    }
    const wraps: HTMLElement[] = [];
    for (const spec of specs) {
      let slot = hudSlots.get(spec.key);
      if (!slot) {
        const wrap = element("span", undefined, "reading-wrap");
        const item = element("span", undefined, "hud-item");
        item.tabIndex = 0;
        const labelEl = element("span", undefined, "hud-label");
        const valueEl = element("span", undefined, "hud-value");
        const rateEl = element("span", undefined, "hud-rate");
        const exactEl = element("span", undefined, "exact");
        exactEl.id = `hud-exact-${spec.key}`;
        item.setAttribute("aria-describedby", exactEl.id);
        item.append(labelEl, valueEl, rateEl);
        wrap.append(item, exactEl);
        slot = { wrap, item, labelEl, valueEl, rateEl, exactEl };
        hudSlots.set(spec.key, slot);
      }
      slot.labelEl.textContent = `${spec.label}:`;
      slot.valueEl.textContent = spec.value;
      const showRate = spec.rate !== undefined && Math.abs(spec.rate) >= 0.005;
      if (showRate) {
        const signed = `${spec.rate! > 0 ? "+" : "−"}${detailedAmount(Math.abs(spec.rate!))}`;
        slot.rateEl.textContent = text.hudRate(signed);
        slot.rateEl.hidden = false;
      } else {
        slot.rateEl.textContent = "";
        slot.rateEl.hidden = true;
      }
      const exactRate = spec.rate !== undefined && spec.rate !== 0
        ? ` (${spec.rate > 0 ? "+" : "−"}${Math.abs(spec.rate)}/s)`
        : "";
      const exactText = `${spec.exactValue}${exactRate}. ${spec.source}.`;
      slot.item.title = exactText;
      slot.exactEl.textContent = exactText;
      wraps.push(slot.wrap);
    }
    const nextOrderKey = specs.map(spec => spec.key).join(",");
    if (hudOrderKey !== nextOrderKey) {
      hudOrderKey = nextOrderKey;
      hudMetrics.replaceChildren(...wraps);
    }

    const target = nextGoal(state);
    if (target) {
      const current = detailedAmount(target.current);
      const required = detailedAmount(target.required);
      const unit = text.goalUnits[target.unit];
      const line = target.label === "Work" && target.unit === "flour"
        ? text.workGoal(current, required)
        : target.label.toLowerCase() === unit.toLowerCase()
          ? text.openGoal(current, required, unit, target.label)
          : text.goalProgress(target.label, current, required, unit);
      hudGoalText.textContent = text.hudNextGoal(line);
      hudGoalProgress.hidden = false;
      hudGoalProgress.max = Math.max(1, target.required);
      hudGoalProgress.value = Math.min(target.required, Math.max(0, target.current));
    } else {
      hudGoalText.textContent = "";
      hudGoalProgress.hidden = true;
    }
    guideToggleBtn.textContent = guideHidden ? text.showGuide : text.hideGuide;
    guideToggleBtn.setAttribute("aria-expanded", String(!guideHidden));
    guideCard.hidden = guideHidden;
    const stepInfo = guideStep(state);
    guideStepTitle.textContent = stepInfo.header;
    guideStepEl.textContent = stepInfo.what;
    guideWhyEl.textContent = stepInfo.why;
    const coach = guideCoach(state, amount);
    guideTipEl.textContent = coach.tip;
    guideJumpTab = coach.jumpTab;
    const showJump = guideJumpTab !== null && guideJumpTab !== selected && isShown(state, guideJumpTab);
    guideJumpBtn.hidden = !showJump;
    if (guideJumpTab) guideJumpBtn.textContent = text.guideJump(tabLabels[guideJumpTab]);
    const zeroIdleBlocked = state.cells < state.housing && idleCells(state) === 0;
    guideConstraint.hidden = !zeroIdleBlocked;
    guideFreeWorkerBtn.hidden = workerCount(state) === 0;
    if (canPlay()) guideFreeWorkerBtn.removeAttribute("aria-disabled");
    else guideFreeWorkerBtn.setAttribute("aria-disabled", "true");
    sceneCaption.textContent = text.sceneCaption(
      amount(state.cells),
      amount(state.housing),
      amount(state.resources.flour),
      amount(state.flourCap),
    );
    const captionExactText = text.sceneCaptionExact(
      String(state.cells),
      String(state.housing),
      String(state.resources.flour),
      String(state.flourCap),
    );
    sceneCaption.title = captionExactText;
    sceneCaptionExact.textContent = captionExactText;
  }

  function render() {
    const latestShot = latestEarnedShot(state);
    if (latestShot === null) dismissedShot = null;
    award.hidden = latestShot === null || latestShot === dismissedShot;
    awardMessage.textContent = latestShot ? text.shotAward(crumbShotText[latestShot][0]) : "";
    root.dataset.access = access;
    accessNotice.hidden = access === "writer";
    takeOver.hidden = access !== "reader";
    accessText.textContent = access === "reader" ? text.readOnly : access === "manual" ? text.manualSaves : text.waitingForWriter;
    clockNotice.hidden = !canPlay() || state.lastSeenMs <= wallTime();
    const open = visibleTabs(state);
    if (state.permanent.festivalStarted && !festivalDismissed) {
      if (!festivalCard.isConnected) tabs.before(festivalCard);
    } else if (festivalCard.isConnected) {
      festivalCard.remove();
    }
    if (!open.includes(selected)) selected = "Jar";
    renderTabs(open);
    const key = selected === "Bake" ? "Bake" : `${selected}/${state.research.join("/")}`;
    let restoreLabel: string | null = null;
    if (panelKey !== key) {
      const focused = document.activeElement;
      restoreLabel = focused instanceof HTMLElement && panel.contains(focused) ? focused.textContent : null;
      panel.replaceChildren(status, element("h2", selected === "Jar" ? text.starter : tabLabels[selected]));
      updatePanel = [];
      const renderPanel = panels[selected];
      if (renderPanel) renderPanel();
      else panel.append(element("p", text.panelUnavailable));
      panelKey = key;
    }
    for (const update of updatePanel) update();
    updateHud();
    if (restoreLabel) {
      const restored = Array.from(panel.querySelectorAll("button")).find(control => control.textContent === restoreLabel && !control.disabled);
      if (restored) restored.focus();
      else tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    }
    updateSceneControls();
    const nextScene = selected === "Fridge" ? "fridge"
      : `${state.cells}/${state.tallies.devotion}/${state.hydration}/${state.resources.tang >= 100}/${Object.values(state.jobs).join()}/${Object.values(state.buildings).join()}`;
    if (sceneKey !== nextScene) {
      sceneKey = nextScene;
      if (!timeline?.isRising()) redrawScene();
    }
  }

  function maybeAutoBake(previousTicks: number, visible: boolean) {
    if (state.ticks <= previousTicks || !visible || access !== "writer") return;
    if (!bakerTimerReady(state, "active", visible) || autoBakeFailedBatch === state.permanent.bakes) return;
    const baked = bake(state);
    if (!baked) {
      autoBakeFailedBatch = state.permanent.bakes;
      return;
    }
    const previousState = state;
    if (options.commitBake ? options.commitBake(baked.next) : true) {
      if (state === previousState) state = baked.next;
      autoBakeFailedBatch = null;
      if (timeline) timeline.startRising(performance.now());
    } else {
      autoBakeFailedBatch = state.permanent.bakes;
    }
  }

  render();
  sceneFrame(0);
  return {
    observe(nowMs: number, visible = true) {
      latestClockMs = nowMs;
      if (!canPlay()) return null;
      const previousTicks = state.ticks;
      const isVisible = visible && !options.sceneMode?.().hidden;
      const gap = (nowMs - state.lastSeenMs) / MILLISECONDS_PER_SECOND;
      if (visible && !options.sceneMode?.().hidden && state.lastSeenMs > 0 && gap > 0 && gap < AWAY_GAP_SECONDS) {
        observeDailyFlour(state, Math.floor(nowMs / UTC_DAY_MS));
      }
      const summary = observeTime(state, nowMs, undefined, visible);
      if (summary) showReturn(summary);
      else maybeAutoBake(previousTicks, isVisible);
      render();
      return summary;
    },
    advance(seconds: number) {
      if (!canPlay()) return;
      const previousTicks = state.ticks;
      const mode = options.sceneMode?.() ?? { hidden: false, reduced: true };
      if (!mode.hidden) observeDailyFlour(state, Math.floor(options.now() / UTC_DAY_MS));
      step(state, seconds, "active", !mode.hidden);
      maybeAutoBake(previousTicks, !mode.hidden);
      render();
    },
    snapshot: () => state,
    accept(incoming: GameState) {
      state = incoming;
      latestReturn = null;
      returnCard.remove();
      festivalDismissed = false;
      festivalCard.remove();
      autoBakeFailedBatch = null;
      pendingScrapId = null;
      latestClockMs = null;
      lastFeed = Math.max(lastFeed, state.feedTimes.at(-1) ?? 0);
      panelKey = selected === "Settings" ? `${selected}/${state.research.join("/")}` : "";
      render();
    },
    setAccess(mode: Access) { access = mode; render(); },
    warn(message: string) { warning.textContent = message; },
    redrawScene, sceneFrame, hasCanvas: timeline !== null,
  };
}
