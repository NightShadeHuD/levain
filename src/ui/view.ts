import { discard, feed, setHydration } from "../core/actions";
import { awayCapSeconds, observeTime, type AwaySummary } from "../core/away";
import { bake, quoteBake } from "../core/bake";
import { nextGoal } from "../core/goal";
import { buildingPrices, buy, buyMax } from "../core/buildings";
import { canAfford } from "../core/cost";
import {
  BAKE_ELIGIBLE_SHELF, BUILDINGS, BUILDING_NAMES, DISCARD_PERCENTS, DOCTRINE_PREVIEW_TICK, GEAR_NAMES, HERITAGE, HERITAGE_NAMES, HYDRATION_SCALE, JOB_REQUIREMENTS, MAX_HYDRATION, MIN_HYDRATION,
  FORAY_JARS, FORAY_RESEARCH, MONARCH_NAMES, MORALE_STRENGTH_FACTOR, PERCENT_SCALE, RESEARCH, RESEARCH_NAMES, RESOURCE_NAMES, SAVE_MAX_BYTES, SECONDS_PER_MINUTE,
  MICROS_PER_SECOND, STARTING_CELLS, STEP_MICROS, STEP_SECONDS, VALUE_CAP, WORKER_JOBS, type HeritageName, type Job, type ResearchName, type Tab,
} from "../core/data";
import { projectedDoctrine } from "../core/doctrine";
import { formatAmount, formatCost, type NumberStyle } from "../core/format";
import { buyGear, clearedShelf, forayCost, gearCost, mayBake, mayOverrideMorale, mayStartForay,
  moraleAllows, overrideMorale, proposedSquad, startForay } from "../core/fridge";
import { buyHeritage, heritageBonus, heritageCost, heritageUnlocked, retainedResearch } from "../core/heritage";
import { assign, idleCells } from "../core/jobs";
import { claimRaisin } from "../core/raisins";
import { buyResearch, buyTreatise, hasResearch, researchCost, treatiseCost, treatisesUnlocked } from "../core/research";
import { isShown, unlockedTrials, visibleTabs } from "../core/reveal";
import { exportText, importText, serialise } from "../core/save";
import type { GameState, ResourceName } from "../core/state";
import { bakeAdvisor, latestSplit } from "../core/splits";
import { step } from "../core/step";
import type { Access } from "./progress";
import { fridgeEncounter, JAR_HEIGHT, JAR_WIDTH, jarTimeline, makeJarPainter } from "./scene";
import { appearanceLabels, buildingBenefits, heritageEffectLabels, jobDescriptions, jobLabels, researchBenefits,
  resourceLabels, resourceSources, tabLabels, text } from "./text";

export type Appearance = keyof typeof appearanceLabels;

interface GameOptions {
  state: GameState;
  now: () => number;
  appearance?: Appearance;
  saveAppearance?: (appearance: Appearance) => void;
  sceneMode?: () => { hidden: boolean; reduced: boolean };
  manageProgress?: boolean;
  takeOver?: () => Promise<boolean>;
  importProgress?: (state: GameState) => Promise<boolean>;
  commitBake?: (state: GameState) => boolean;
  noteExport?: () => void;
  exportStatus?: () => string;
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

export function mountGame(root: HTMLElement, options: GameOptions) {
  let state = options.state;
  let selected: Tab = "Jar";
  let appearance = options.appearance ?? "system";
  let style: NumberStyle = "suffix";
  let lastFeed = Math.max(0, state.feedTimes.at(-1) ?? 0);
  let panelKey = "";
  let tabsKey = "";
  let sceneKey = "";
  let updatePanel: (() => void)[] = [];
  let access: Access = options.manageProgress ? "starting" : "writer";
  const canPlay = () => access === "writer" || access === "manual";

  root.classList.add("game");
  root.dataset.theme = appearance;
  const heading = element("h1", text.title);
  const layout = element("div", undefined, "game-layout");
  const scene = element("div", undefined, "scene");
  const canvas = element("canvas");
  canvas.width = JAR_WIDTH;
  canvas.height = JAR_HEIGHT;
  canvas.setAttribute("aria-hidden", "true");
  scene.append(canvas);
  const paintJar = makeJarPainter(canvas);
  const timeline = paintJar ? jarTimeline(paintJar) : null;
  if (!paintJar) {
    canvas.hidden = true;
    scene.append(element("p", text.noCanvas, "scene-fallback"));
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
  if (timeline) scene.append(monarchDialogue, skipRising);
  const controls = element("div", undefined, "game-controls");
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
  const tabs = element("div", undefined, "tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", text.navigation);
  const panel = element("section", undefined, "panel");
  panel.id = "game-panel";
  panel.setAttribute("role", "tabpanel");
  const status = element("p", undefined, "status");
  status.setAttribute("role", "status");
  const warning = element("p", undefined, "status");
  warning.setAttribute("role", "status");
  warning.setAttribute("aria-label", text.save);
  const accessNotice = element("p", undefined, "access-notice");
  const accessText = element("span");
  const takeOver = element("button", text.playHere);
  takeOver.type = "button";
  takeOver.addEventListener("click", () => act(async () => await options.takeOver?.() ? text.activeHere : text.unavailableWriter));
  accessNotice.append(accessText, takeOver);
  controls.append(accessNotice, tabs, panel, status, warning);
  layout.append(scene, controls);
  root.replaceChildren(heading, layout);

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
    list.append(term, detail);
  }

  function resourceMetric(list: HTMLElement, resource: ResourceName) {
    metric(list, resourceLabels[resource], () => state.resources[resource], resourceSources[resource]);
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
      const reading = element("dd", value);
      reading.title = exact;
      returnMetrics.append(element("dt", label), reading);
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
      const before = state.resources.flour;
      lastFeed = Math.max(lastFeed, options.now());
      if (!feed(state, lastFeed)) return before >= state.flourCap ? text.full : text.feedWait;
      return text.fed(amount(state.resources.flour - before));
    }, true);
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
    const beliefs = element("p", undefined, "detail");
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
      raisinWaiting.hidden = raisinClaim.hidden = !state.minute.raisin.pending;
      firstFeed.hidden = state.tallies.devotion === 0;
      beliefs.hidden = state.ticks < DOCTRINE_PREVIEW_TICK;
      beliefs.textContent = beliefs.hidden ? "" : state.doctrine
        ? text.doctrineSettled(state.doctrine) : text.doctrinePreview(projectedDoctrine(state));
    });
    panel.append(stats, feedButton, goal, raisinWaiting, raisinClaim, firstFeed, beliefs);
  }

  function assignmentRow(job: Job) {
    const row = element("div", undefined, "item");
    const label = element("label", jobLabels[job], "job-label");
    const input = element("input");
    input.type = "number";
    input.min = "0";
    input.step = "1";
    label.htmlFor = input.id = `job-${job}`;
    const description = element("p", jobDescriptions[job], "detail");
    const controls = element("div", undefined, "item-controls");
    input.setAttribute("aria-label", jobLabels[job]);
    const apply = () => {
      if (input.value !== "" && assign(state, job, input.valueAsNumber)) return text.assigned(jobLabels[job]);
      return text.assignmentRefused;
    };
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && canPlay()) act(apply);
    });
    controls.append(input, button(text.assign(jobLabels[job]), apply));
    watch(() => {
      input.disabled = !canPlay();
      if (document.activeElement !== input) input.value = String(job === "guard" ? state.guardTarget : state.jobs[job]);
    });
    row.append(label, description, controls);
    return row;
  }

  function workPanel() {
    const stats = element("dl", undefined, "metrics");
    metric(stats, text.idle, () => idleCells(state), text.idleSource);
    if (hasResearch(state, "Fermentation")) resourceMetric(stats, "crackers");
    panel.append(stats);
    const jobs: readonly Job[] = [...WORKER_JOBS, "guard"];
    for (const job of jobs) {
      const permission = JOB_REQUIREMENTS[job];
      if (!permission || hasResearch(state, permission)) panel.append(assignmentRow(job));
    }

    if (hasResearch(state, "Hydration")) {
      const field = element("label", text.hydration, "setting");
      const slider = element("input");
      slider.type = "range";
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
        slider.value = String(Math.round(state.hydration * PERCENT_SCALE));
        value.textContent = `${slider.value}%`;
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
    const stats = element("dl", undefined, "metrics");
    resourceMetric(stats, "rise");
    if (hasResearch(state, "Symbiosis")) resourceMetric(stats, "tang");
    panel.append(stats);
    for (const name of BUILDING_NAMES) {
      const building = BUILDINGS[name];
      if (!hasResearch(state, building.research)) continue;
      const row = element("div", undefined, "item");
      const quote = element("p", undefined, "detail");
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
      row.append(element("h3", name), element("p", buildingBenefits[name]), quote, actions);
      panel.append(row);
    }
  }

  function murmursPanel() {
    const stats = element("dl", undefined, "metrics");
    resourceMetric(stats, "murmurs");
    panel.append(stats);
    for (const name of RESEARCH_NAMES) {
      const { requires } = RESEARCH[name];
      if (requires && !hasResearch(state, requires)) continue;
      const row = element("div", undefined, "item");
      const own = hasResearch(state, name);
      const price = element("p", undefined, "detail");
      const control = button(name, () => buyResearch(state, name) ? text.researched(name) : text.insufficient);
      watch(() => {
        const cost = researchCost(state, name);
        price.textContent = own ? text.complete : priceText(cost.amount, cost.resource);
        price.title = `${cost.amount} ${resourceLabels[cost.resource]}`;
        control.disabled = own || !canAfford(state.resources[cost.resource], cost.amount);
      });
      row.append(control, element("p", researchBenefits[name]), price);
      panel.append(row);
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
      render();
    }));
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
    panel.append(element("p", text.saveHint), saveField, saveActions, uploadLabel, backupNote);
  }

  function fridgePanel() {
    const location = element("h3");
    const mold = element("progress");
    mold.setAttribute("aria-label", text.moldHealth);
    const moldReading = element("p", undefined, "detail");
    const squadBar = element("progress");
    squadBar.setAttribute("aria-label", text.squadHealth);
    const squadReading = element("p", undefined, "detail");
    const fight = element("p");
    const march = button(text.orderMarch, () => overrideMorale(state) ? text.marchOrdered : text.marchUnavailable);
    const banked = element("p");
    const strainDrop = element("p");
    strainDrop.setAttribute("role", "status");
    const result = element("p");
    result.setAttribute("role", "status");
    const grudges = element("p");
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
    const forayLabel = element("label", text.forayShelf);
    forayLabel.append(forayShelf);
    const forayPrice = element("p", undefined, "detail");
    const sendForay = button(text.startForay, () => startForay(state, forayShelf.valueAsNumber)
      ? text.forayStarted : text.forayUnavailable);
    forayShelf.addEventListener("input", () => render());
    forayControls.append(forayLabel, sendForay, forayPrice);
    watch(() => {
      const { fridge, guardTarget } = state;
      const { foray, monarchResult } = fridge;
      const { enemy, monarch: index, moldHp } = fridgeEncounter(state);
      const monarch = index === null ? undefined : MONARCH_NAMES[index];
      location.textContent = foray ? text.forayProgress(foray.shelf, foray.jar, FORAY_JARS)
        : text.placeInFridge(fridge.shelf, fridge.jar, monarch ?? text.moldKinds[enemy.kind]);
      const dialogue = monarch && index !== null ? text.monarchQuote(monarch, text.monarchs[index]!.arrival) : "";
      if (monarchDialogue.textContent !== dialogue) monarchDialogue.textContent = dialogue;
      monarchDialogue.hidden = !dialogue || !!timeline?.isRising();
      const outcome = monarchResult ? text.monarchQuote(MONARCH_NAMES[monarchResult.index]!, text.monarchs[monarchResult.index]![monarchResult.outcome]) : "";
      if (result.textContent !== outcome) result.textContent = outcome;
      result.hidden = !outcome;
      const names = MONARCH_NAMES.filter((_, index) => state.permanent.monarchGrudges[index]);
      grudges.hidden = names.length === 0;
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
      const cost = forayCost(state, forayShelf.valueAsNumber);
      forayControls.hidden = !hasResearch(state, FORAY_RESEARCH) || foray !== null;
      forayShelf.max = String(Math.max(1, cleared));
      forayShelf.disabled = cleared === 0;
      sendForay.disabled = !mayStartForay(state, forayShelf.valueAsNumber);
      forayPrice.textContent = cost === null ? text.forayGoal : priceText(cost, "crackers");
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
      if (moldHp === 0) fight.textContent = text.completeFridge;
      else if (squad) fight.textContent = text.squadFighting(amount(squad.guards), detailedAmount(squad.attack));
      else if (guardTarget === 0) fight.textContent = text.setGuardTarget;
      else if (fridge.restTicks > 0) fight.textContent = text.squadRecovering(amount(fridge.restTicks * STEP_SECONDS));
      else if (last && !moraleAllows(fridge, proposedSquad(state))) {
        fight.textContent = text.moraleBlocked(amount(Math.min(VALUE_CAP, last.attack * last.maxHp * MORALE_STRENGTH_FACTOR)));
      } else fight.textContent = text.waitingGuards(amount(idleCells(state)), amount(guardTarget));
      fight.title = squad ? text.squadFighting(String(squad.guards), String(squad.attack)) : fight.textContent;
      march.hidden = !mayOverrideMorale(state);
      banked.hidden = fridge.bankedMother === 0;
      banked.textContent = text.bankedMother(amount(fridge.bankedMother));
      const drop = state.permanent.lastStrainDrop;
      const announcement = drop ? (drop.spores > 0 ? text.strainTurnedToSpores(drop.name, amount(drop.spores)) : text.foundStrain(drop.name)) : "";
      if (strainDrop.textContent !== announcement) strainDrop.textContent = announcement;
      strainDrop.hidden = !announcement;
    });
    panel.append(location);
    if (!timeline) panel.append(monarchDialogue);
    panel.append(mold, moldReading, squadBar, squadReading, fight, march, banked, strainDrop,
      result, split, grudges, forayControls,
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
    const goal = element("p");
    const banked = element("p");
    const quote = element("p");
    const advisor = element("p", undefined, "detail bake-advisor");
    const advisorReading = element("output", undefined, "reading");
    advisorReading.tabIndex = 0;
    const advisorExact = element("span", undefined, "exact");
    advisorExact.id = "bake-advisor-exact";
    advisorReading.setAttribute("aria-describedby", advisorExact.id);
    advisor.append(advisorReading, advisorExact);
    const memory = new Set<ResearchName>();
    const memoryChoices = element("fieldset", undefined, "memory-choices");
    const memoryCount = element("p", undefined, "detail");
    memoryChoices.append(element("legend", text.keepResearch), memoryCount);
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
      watch(() => {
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
      const baked = bake(state, [...memory]);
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
      const eligible = mayBake(state);
      goal.textContent = eligible ? text.bakeReady : text.bakeGoal(BAKE_ELIGIBLE_SHELF);
      banked.hidden = !eligible;
      banked.textContent = eligible ? text.bankedMother(amount(state.fridge.bankedMother)) : "";
      const result = quoteBake(state);
      if (!result) {
        quote.remove();
        advisor.remove();
        memoryChoices.remove();
        actions.remove();
        return;
      }
      quote.textContent = text.bakeQuote(amount(result.size), result.kind, detailedAmount(result.motherClaimed));
      quote.title = text.bakeQuote(String(result.size), result.kind, String(result.motherClaimed));
      const rates = bakeAdvisor(state, result.motherClaimed);
      advisorReading.textContent = text.bakeRates(detailedAmount(rates.current), detailedAmount(rates.best), rates.peaked);
      advisorExact.textContent = text.bakeRatesExact(rates.current, rates.best, rates.peaked);
      advisorReading.title = advisorExact.textContent;
      const limit = heritageBonus(state, "Memory");
      memoryChoices.hidden = limit === 0 || state.research.length === 0;
      memoryCount.textContent = text.memoryCount(memory.size, limit);
      if (!actions.isConnected) panel.append(quote, advisor, memoryChoices, actions);
      review.hidden = reviewing;
      confirm.hidden = cancel.hidden = !reviewing;
    });
    panel.append(goal, banked);
  }

  function heritagePanel() {
    const mother = element("p");
    watch(() => { mother.textContent = text.motherBalance(detailedAmount(state.permanent.mother)); });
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
    for (const name of HERITAGE_NAMES) {
      const item = element("div", undefined, "item");
      const reading = element("p", undefined, "detail");
      const cost = element("p", undefined, "detail");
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
        cost.textContent = !unlocked ? opens : capped ? text.heritageMax : price === null ? text.outOfReach : text.heritagePrice(String(price));
        control.disabled = !unlocked || !canAfford(state.permanent.mother, price);
      });
      item.append(element("h3", name), reading, cost, control);
      panel.append(item);
    }
  }

  function bakeryPanel() {
    const rack = element("p");
    const latest = element("p");
    watch(() => {
      const loaves = state.permanent.loaves;
      rack.textContent = text.rackCount(amount(loaves.length));
      const loaf = loaves.at(-1);
      latest.textContent = loaf ? text.latestLoaf(loaf.kind, amount(loaf.size)) : "";
    });
    panel.append(rack, latest);
  }

  function trialsPanel() {
    const available = element("p");
    watch(() => { available.textContent = text.availableTrials(unlockedTrials(state).join(", ")); });
    panel.append(available);
  }

  function chroniclePanel() {
    const beliefs = element("p");
    watch(() => {
      beliefs.hidden = state.doctrine === null;
      beliefs.textContent = state.doctrine ? text.doctrineSettled(state.doctrine) : "";
    });
    panel.append(element("p", text.chronicle), beliefs);
  }

  const panels: Partial<Record<Tab, () => void>> = {
    Jar: jarPanel, Work: workPanel, Build: buildPanel, Murmurs: murmursPanel,
    Fridge: fridgePanel, Bake: bakePanel, Heritage: heritagePanel, Trials: trialsPanel, Bakery: bakeryPanel,
    Chronicle: chroniclePanel, Settings: settingsPanel,
  };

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
        control.addEventListener("click", () => { selected = tab; render(); });
        control.addEventListener("keydown", event => {
          const navigation: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: open.length - 1 };
          const destination = navigation[event.key];
          if (destination === undefined) return;
          event.preventDefault();
          const next = (destination + open.length) % open.length;
          selected = open[next]!;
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
      const active = child.id === `tab-${selected}`;
      child.setAttribute("aria-selected", String(active));
      child.tabIndex = active ? 0 : -1;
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
    if (wasRising !== timeline?.isRising()) updateSceneControls();
    return result;
  }

  function render() {
    root.dataset.access = access;
    accessNotice.hidden = access === "writer";
    takeOver.hidden = access !== "reader";
    accessText.textContent = access === "reader" ? text.readOnly : access === "manual" ? text.manualSaves : text.waitingForWriter;
    const open = visibleTabs(state);
    if (!open.includes(selected)) selected = "Jar";
    renderTabs(open);
    const key = `${selected}/${state.research.join("/")}`;
    let restoreLabel: string | null = null;
    if (panelKey !== key) {
      const focused = document.activeElement;
      restoreLabel = focused instanceof HTMLElement && panel.contains(focused) ? focused.textContent : null;
      panel.replaceChildren(element("h2", selected === "Jar" ? text.starter : tabLabels[selected]));
      updatePanel = [];
      const renderPanel = panels[selected];
      if (renderPanel) renderPanel();
      else panel.append(element("p", text.panelUnavailable));
      panelKey = key;
    }
    for (const update of updatePanel) update();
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

  render();
  sceneFrame(0);
  return {
    observe(nowMs: number, visible = true) {
      if (!canPlay()) return null;
      const summary = observeTime(state, nowMs, undefined, visible);
      if (summary) showReturn(summary);
      render();
      return summary;
    },
    advance(seconds: number) {
      if (!canPlay()) return;
      step(state, seconds);
      render();
    },
    snapshot: () => state,
    accept(incoming: GameState) {
      state = incoming;
      latestReturn = null;
      returnCard.remove();
      lastFeed = Math.max(lastFeed, state.feedTimes.at(-1) ?? 0);
      panelKey = selected === "Settings" ? `${selected}/${state.research.join("/")}` : "";
      render();
    },
    setAccess(mode: Access) { access = mode; render(); },
    warn(message: string) { warning.textContent = message; },
    redrawScene, sceneFrame, hasCanvas: timeline !== null,
  };
}
