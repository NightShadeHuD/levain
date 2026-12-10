import { DOCTRINE_FACTORS, PERCENT_SCALE, type BuildingName, type Doctrine, type DoctrineEffect, type HeritageName, type Job, type ResearchName, type Tab } from "../core/data";

const doctrineEffectLabels: Record<DoctrineEffect, string> = {
  feed: "Feed", flour: "Flour", murmurs: "Murmurs", researchCost: "Research cost",
  guardAttack: "Guard attack", growth: "Growth", tang: "Tang", jobs: "Job output and guard attack",
};

function describeDoctrine(doctrine: Doctrine): string {
  return Object.entries(DOCTRINE_FACTORS[doctrine]).map(([effect, factor]) => {
    const label = doctrineEffectLabels[effect as DoctrineEffect];
    if (effect === "feed") return `${label} ×${factor}`;
    const delta = Math.round((factor - 1) * PERCENT_SCALE);
    return `${label} ${delta >= 0 ? "+" : "−"}${Math.abs(delta)}%`;
  }).join(", ");
}

export const text = {
  title: "Levain",
  starter: "The starter",
  navigation: "Game panels",
  feed: "Feed the jar",
  fed: (amount: string) => `Added ${amount} flour.`,
  full: "The jar is full of flour.",
  feedWait: "Give the flour a moment to settle.",
  firstFeed: "The cells call you the Hand.",
  goalUnits: { flour: "flour", sugar: "sugar", rise: "Rise", tang: "Tang", murmurs: "murmurs", crackers: "crackers", shelves: "shelves", bakes: "bakes", strains: "strains" },
  goalProgress: (name: string, current: string, required: string, unit: string) => `${name}: ${current} of ${required} ${unit}`,
  goalExact: (name: string, current: string, required: string, unit: string) => `${name}: ${current} of ${required} ${unit}`,
  raisinWaiting: "A raisin is waiting in the jar.",
  claimRaisin: "Claim raisin",
  raisinJob: (job: string) => `The raisin boosted ${job} for 30 seconds.`,
  raisinProduction: "The raisin produced 60 seconds of job output.",
  raisinGear: (gear: string) => `The raisin added one level to ${gear}.`,
  raisinBlocked: "No reward can help right now. Assign cells to a producing job, or unlock Acid Wall and set a guard target for gear.",
  doctrinePreview: (doctrine: Doctrine) => `The cells lean toward ${doctrine}. ${describeDoctrine(doctrine)}.`,
  doctrineSettled: (doctrine: Doctrine) => `The cells chose ${doctrine}. ${describeDoctrine(doctrine)}.`,
  workGoal: (amount: string, target: string) => `${amount} of ${target} flour to open Work`,
  noCanvas: "The jar picture is unavailable. You can still play using the panels.",
  cells: "Cells",
  capacity: "Housing",
  idle: "Idle cells",
  cellsSource: "Idle growth, housing and losses",
  capacitySource: "Starting housing and buildings",
  idleSource: "Cells without a production assignment",
  assign: (job: string) => `Assign ${job}`,
  assigned: (job: string) => `${job} assignment updated.`,
  assignmentRefused: "Enter a whole number within the available cells.",
  needs: (research: string) => `Requires ${research}.`,
  hydration: "Hydration",
  hydrationHint: "More water increases growth and Rise. Less water increases Tang.",
  discard: (percent: number) => `Discard ${percent}%`,
  discarded: (count: number) => `Made ${count} crackers.`,
  noDiscard: "There are too few idle cells to discard that amount.",
  buy: (building: string) => `Buy ${building}`,
  buyMax: (building: string) => `Buy max ${building}`,
  bought: (count: number, name: string) => `${name} purchased ×${count}.`,
  owned: (count: string) => `${count} owned`,
  outOfReach: "Above the maximum payable cost",
  insufficient: "More resources are needed.",
  researched: (research: string) => `Researched ${research}.`,
  complete: "Researched",
  research: "Research",
  treatise: "Buy Treatise",
  treatiseBought: "Treatise added. Job output increased.",
  treatiseBenefit: "Each Treatise multiplies job output by 1.05.",
  waitingGuards: (current: string, target: string) => `${current} idle cells available for a guard target of ${target}.`,
  placeInFridge: (shelf: number, jar: number, kind: string) => `Shelf ${shelf}, jar ${jar} · ${kind}`,
  moldKinds: { Jar: "Mold", Crock: "Crock", Monarch: "Mold Monarch" },
  moldHealth: "Mold HP",
  squadHealth: "Squad HP",
  health: (hp: string, maxHp: string) => `${hp} / ${maxHp} HP`,
  squadFighting: (guards: string, attack: string) => `${guards} guards fighting at ${attack} attack per second.`,
  completeFridge: "The back shelf is clear.",
  foundStrain: (name: string) => `Found ${name}.`,
  strainTurnedToSpores: (name: string, spores: string) => `${name} became ${spores} spores because the strain shelf was full.`,
  forayShelf: "Foray shelf",
  startForay: "Send a foray",
  forayStarted: "The squad set out.",
  forayUnavailable: "The squad cannot go on a foray yet.",
  forayGoal: "Clear a shelf in this batch to send a foray.",
  forayProgress: (shelf: number, jar: number, total: number) => `Foray to shelf ${shelf} · Jar ${jar} of ${total}`,
  monarchGrudges: "Monarchs holding grudges",
  monarchQuote: (name: string, line: string) => `${name} · “${line}”`,
  monarchs: [
    { arrival: "I'll wait. The bread always goes stale.", won: "I can wait longer than your guards.", fell: "I thought I had a little more time." },
    { arrival: "Mind your boots. My velvet is freshly brushed.", won: "Show these crumbs to the door.", fell: "At least the velvet is intact." },
    { arrival: "From the depths of the bin, I rise to claim my throne!", won: "Back in the bin with the lot of you!", fell: "Back to the bin, I suppose." },
    { arrival: "Speak up. I can't hear through all this fuzz.", won: "Before you go, would you fetch my slippers?", fell: "Wake me when the fridge light comes back on." },
    { arrival: "The crown fits if I keep my head very still.", won: "See? I told you I was the real one.", fell: "That was the rehearsal." },
    { arrival: "I had the good plates set out for you.", won: "I'll have to wash those plates myself again.", fell: "Take a plate for the road." },
    { arrival: "A moment of silence for this lovely crust.", won: "You can scrape your boots by the door.", fell: "Go in peace and close the fridge behind you." },
    { arrival: "A duel at dawn! Is the light on yet?", won: "A fine bout. I'll keep the crust as my trophy.", fell: "Well struck. Somebody fetch my hat." },
  ],
  setGuardTarget: "Set a guard target to send idle cells into the Fridge.",
  squadRecovering: (time: string) => `The guards are recovering. ${time} s left.`,
  moraleBlocked: (strength: string) => `The guards need ${strength} strength (attack × HP) to march again.`,
  orderMarch: "Order one march",
  marchOrdered: "The squad marched.",
  marchUnavailable: "The squad cannot march yet.",
  gear: "Gear",
  buyGear: (gear: string) => `Buy ${gear}`,
  gearBought: (gear: string) => `Bought ${gear}. It applies when a new squad forms.`,
  gearAtLevel: (level: string, before: string, after: string, stat: string) => `Level ${level} · ${stat} ${before} → ${after}`,
  splitFirst: (shelf: number, time: string) => `Shelf ${shelf}: first recorded at ${time}.`,
  splitAhead: (shelf: number, time: string) => `Shelf ${shelf}: ${time} ahead of your best.`,
  splitBehind: (shelf: number, time: string) => `Shelf ${shelf}: ${time} behind your best.`,
  splitMatched: (shelf: number) => `Shelf ${shelf}: matched your best time.`,
  splitExact: (currentTicks: number, currentSeconds: number, bestTicks: number | null, bestSeconds: number | null) =>
    bestTicks === null ? `Current: ${currentTicks} ticks (${currentSeconds} s). No earlier split.`
      : `Current: ${currentTicks} ticks (${currentSeconds} s). Best: ${bestTicks} ticks (${bestSeconds} s).`,
  guardAttack: "Attack per second",
  guardMaximum: "Starting HP",
  returnTitle: "Back from the fridge",
  timeCounted: "Time counted",
  cellsGained: "Cells gained",
  shelvesCleared: "Shelves cleared",
  guardsLost: "Guards lost",
  flavorMade: "Flavor made",
  dismissReturn: "Dismiss summary",
  bakeGoal: (shelf: number) => `Clear shelf ${shelf} to bake this batch.`,
  bakeReady: "This batch is ready to bake.",
  bankedMother: (amount: string) => `${amount} Mother banked for the next bake.`,
  reviewBake: "Bake this batch",
  confirmBake: "Confirm bake",
  cancelBake: "Keep playing",
  bakePrompt: "Baking starts a new batch with a fresh jar.",
  bakeQuote: (size: string, kind: string, mother: string) => `A size ${size} ${kind} and ${mother} Mother.`,
  bakeRates: (current: string, best: string, peaked: boolean) =>
    `Current: ${current} Mother/min · Best batch: ${best} Mother/min.${peaked ? " The dough has peaked." : ""}`,
  bakeRatesExact: (current: number, best: number, peaked: boolean) =>
    `Current: ${current} Mother/min. Best batch: ${best} Mother/min.${peaked ? " The dough has peaked." : ""}`,
  bakeFinished: (kind: string) => `Baked a ${kind}. The next batch has started.`,
  skipRising: "Skip the Great Rising",
  bakeSaveFailed: "The bake could not be saved. Your current batch is still open.",
  bakeUnavailable: "Clear shelf 10 before baking this batch.",
  keepResearch: "Keep research",
  memoryCount: (count: number, limit: number) => `${count} of ${limit} selected for the next batch.`,
  memoryNeeded: "Required by selected research.",
  memoryFull: "Memory is full.",
  rackSold: (kind: string, size: string) => `Sold a size ${size} ${kind} to make room on the rack.`,
  motherBalance: (value: string) => `${value} Mother available.`,
  heritageBought: (name: string) => `${name} upgraded.`,
  buyHeritage: (name: string) => `Buy ${name}`,
  heritagePrice: (price: string) => `${price} Mother`,
  heritageLevel: (level: number) => `Level ${level}`,
  heritageMax: "Maximum level reached.",
  heritageNeedsBakes: (bakes: number) => `Opens after ${bakes} ${bakes === 1 ? "bake" : "bakes"}.`,
  heritageNeedsShelf: (shelf: number) => `Opens after clearing shelf ${shelf}.`,
  heritageNeedsAway: "Opens after the first return from time away.",
  heritageNeedsStrain: "Opens after finding the first strain.",
  rackCount: (value: string) => `${value} loaves on the rack.`,
  latestLoaf: (kind: string, size: string) => `Latest on the rack: size ${size} ${kind}.`,
  availableTrials: (names: string) => `Available trials: ${names}.`,
  chronicle: "The first Ponderer taught that the sky is glass, and beyond the glass is the Hand.",
  settings: "Settings",
  appearance: "Appearance",
  numbers: "Number style",
  suffix: "Short numbers",
  scientific: "Scientific notation",
  appearanceNotSaved: "Appearance changed for this visit. The browser could not remember it.",
  save: "Save text",
  saveHint: "Export to keep your progress. Paste a saved export below to resume it.",
  export: "Export save",
  import: "Import save",
  exported: "Save text is ready to copy.",
  downloadSave: "Download save file",
  uploadSave: "Open save file",
  downloaded: "Save file downloaded.",
  fileTooLarge: "Save file exceeds the size limit.",
  playHere: "Play here",
  waitingForWriter: "Checking which tab can save.",
  readOnly: "Levain is open in another tab. This tab is read-only.",
  manualSaves: "This browser cannot coordinate tabs. Use Settings to export your progress.",
  activeHere: "This tab is now playing.",
  unavailableWriter: "The other tab could not hand over play. Check that tab before trying again.",
  storageBlocked: "The browser could not save progress. You can continue here and export a copy in Settings.",
  badStoredSave: (problem: string) => `The stored save was preserved. ${problem}`,
  newerStoredSave: "Another tab has a newer save. This tab did not overwrite it.",
  lastExport: (date: string) => `Last export: ${date}`,
  exportReminder: "Export a backup this week. Browser storage can be cleared.",
  imported: "Save opened.",
  importFailed: (reason: string) => `Save could not be opened. ${reason}`,
  actionFailed: (reason: string) => `Action unavailable. ${reason}`,
  panelUnavailable: "This panel has no actions yet.",
};

export const heritageEffectLabels: Record<HeritageName, string> = {
  Vigor: "Growth", Appetite: "Flour output", Insight: "Murmurs output", Acidity: "Guard attack", Crust: "Guard HP",
  Memory: "Research kept", Thrift: "Building cost multiplier", "Cold Patience": "Time away cap", Sharing: "Mother from Crocks",
  "Head Start": "Starting cells and housing", Lineage: "Keepsake slots",
};

export const tabLabels: Record<Tab, string> = {
  Jar: "Jar", Work: "Work", Build: "Build", Murmurs: "Murmurs", Fridge: "Fridge", Bake: "Bake",
  Heritage: "Heritage", Trials: "Trials", Strains: "Strains", Bakery: "Bakery", Chronicle: "Chronicle",
  "Crumb Shots": "Crumb Shots", Settings: "Settings",
};

export const jobLabels: Record<Job, string> = {
  miller: "Miller", ponderer: "Ponderer", enzymer: "Enzymer", fermenter: "Fermenter", sourer: "Sourer", guard: "Guard target",
};

export const jobDescriptions: Record<Job, string> = {
  miller: "Makes flour.", ponderer: "Produces murmurs for research.", enzymer: "Turns flour into sugar.",
  fermenter: "Makes Rise from sugar.", sourer: "Makes Tang from sugar.", guard: "Sets the Fridge squad size.",
};

export const resourceLabels = {
  flour: "Flour", sugar: "Sugar", rise: "Rise", tang: "Tang", murmurs: "Murmurs", crackers: "Crackers",
};

export const resourceSources = {
  flour: "Feed and Millers", sugar: "Enzymers", rise: "Fermenters", tang: "Sourers",
  murmurs: "Ponderers", crackers: "Discarded idle cells",
};

export const buildingBenefits: Record<BuildingName, string> = {
  Bubble: "Housing for 5 more cells.", Pantry: "Raises the flour and sugar capacity.",
  "Bran Mill": "Millers make 25% more flour per mill.", Archive: "Ponderers make 20% more murmurs per archive.",
  "Warm Spot": "Multiplies job throughput by 1.1.", "Gluten Hall": "Housing for 25 more cells.",
  "Acid Bastion": "Adds 10% to squad health.", "Crumb Cathedral": "Housing for 120 more cells.",
};

export const researchBenefits: Record<ResearchName, string> = {
  Diastase: "Unlocks Enzymers.", Fermentation: "Unlocks Fermenters, Bubbles, Pantries, and Discard.",
  Hydration: "Lets you change the starter’s hydration.", "Grinding Stones": "Unlocks Bran Mills.", Autolyse: "Doubles flour from Feed.",
  "Writing in Foam": "Opens the Chronicle and unlocks Archives.", Symbiosis: "Unlocks Sourers.",
  "Stretch and Fold": "Multiplies job throughput by 1.5.", "Acid Wall": "Opens the Fridge and unlocks guards.",
  "Levain Build": "Unlocks Warm Spots.", "Gluten Weaving": "Unlocks Gluten Halls.", Scoring: "Multiplies squad attack by 1.5.",
  Cartography: "Unlocks forays.", Banneton: "Doubles Pantry capacity.", Lamination: "Multiplies squad health by 1.5.",
  "Open Crumb": "Unlocks Crumb Cathedrals.", "Cold Proof": "Multiplies away Flavor by 1.5.",
  "Oven Spring": "Multiplies Mother from Crocks by 1.25.",
};

export const appearanceLabels = { system: "System", light: "Light", dark: "Dark" };
