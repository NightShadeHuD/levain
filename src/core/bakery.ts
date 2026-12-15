import {
  BAKERY_ARRANGEMENTS, BAKERY_BREAD_LINE_FACTOR, BAKERY_CHESSBOARD_PERCENT, BAKERY_CHESSBOARD_SIDE,
  BAKERY_CORNER_SHOP_FACTOR, BAKERY_FULL_LINE_FACTOR, BAKERY_INITIAL_SLOTS, BAKERY_MARKET_KEEPSAKE_SLOTS, BAKERY_MARKET_SHAPES, BAKERY_WREATH_FACTOR,
  BAKERY_RACK_LIMIT, BAKERY_SAMPLER_FACTOR, BAKERY_SHOP_FACTOR, BAKERY_SIDE, BAKERY_TOWER_FACTOR,
  BAKERY_VARIETY_PERCENT, LOAF_KINDS, LOAF_REFUND_FACTOR, LOAF_SIZE_PERCENT_DIVISOR, LOAF_STATS,
  PERCENT_SCALE, VALUE_CAP, type BakeryArrangement, type LoafKind,
} from "./data";
import { assertPlayableState, type GameState, type Loaf, type PermanentProgress } from "./state";
import { encounterStats, moldStats } from "./fridge";
import { updateMilestones } from "./milestones";

type BakeryRewardsState = { permanent: Pick<PermanentProgress, "arrangements"> };

// Slots are row-major from the bottom left, matching their unlock order.
export function bakerySlotLimit(state: { permanent: Pick<PermanentProgress, "bakes"> }): number {
  return Math.min(BAKERY_SIDE ** 2, BAKERY_INITIAL_SLOTS + state.permanent.bakes);
}

export function hasArrangement(state: BakeryRewardsState, name: BakeryArrangement): boolean {
  return state.permanent.arrangements.includes(name);
}

function grid(state: GameState): (Loaf | undefined)[] {
  const cells: (Loaf | undefined)[] = Array(BAKERY_SIDE ** 2).fill(undefined);
  for (const entry of state.permanent.bakeryWindow) cells[entry.slot] = entry.loaf;
  return cells;
}

export function recogniseArrangements(state: GameState): BakeryArrangement[] {
  const cells = grid(state);
  const at = (x: number, y: number) => cells[y * BAKERY_SIDE + x];
  const found = new Set<BakeryArrangement>();
  const lines: Loaf[][] = [];
  for (let i = 0; i < BAKERY_SIDE; i += 1) {
    const row = Array.from({ length: BAKERY_SIDE }, (_, x) => at(x, i));
    const column = Array.from({ length: BAKERY_SIDE }, (_, y) => at(i, y));
    for (const line of [row, column]) {
      if (line.every((loaf): loaf is Loaf => loaf !== undefined)) lines.push(line);
    }
    if (column.every((loaf): loaf is Loaf => loaf !== undefined)
        && column.every((loaf, y) => y === 0 || loaf.size > column[y - 1]!.size)) found.add("The Tower");
  }
  for (const line of lines) {
    if (line.every(loaf => loaf.kind === line[0]!.kind)) {
      found.add("The Bread Line");
      if (state.permanent.breadLineKind === null) state.permanent.breadLineKind = line[0]!.kind;
    }
  }
  for (const [width, height] of BAKERY_MARKET_SHAPES) {
    for (let y = 0; y <= BAKERY_SIDE - height!; y += 1) for (let x = 0; x <= BAKERY_SIDE - width!; x += 1) {
      const block = Array.from({ length: height! }, (_, dy) => Array.from({ length: width! }, (_, dx) => at(x + dx, y + dy))).flat();
      if (block.every(Boolean) && new Set(block.map(loaf => loaf!.kind)).size === width! * height!) found.add("The Market Stall");
    }
  }
  for (let y = 1; y < BAKERY_SIDE - 1; y += 1) for (let x = 1; x < BAKERY_SIDE - 1; x += 1) {
    if (!at(x, y) && [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => (dx === 0 && dy === 0) || at(x + dx, y + dy)))) found.add("The Wreath");
  }
  const corners = [at(0, 0), at(BAKERY_SIDE - 1, 0), at(0, BAKERY_SIDE - 1), at(BAKERY_SIDE - 1, BAKERY_SIDE - 1)];
  if (corners.every(Boolean) && new Set(corners.map(loaf => loaf!.kind)).size === corners.length) found.add("The Corner Shop");
  for (let y = 0; y <= BAKERY_SIDE - BAKERY_CHESSBOARD_SIDE; y += 1) for (let x = 0; x <= BAKERY_SIDE - BAKERY_CHESSBOARD_SIDE; x += 1) {
    const first = at(x, y)?.kind;
    const second = at(x + 1, y)?.kind;
    if (first && second && first !== second && Array.from({ length: BAKERY_CHESSBOARD_SIDE }, (_, dy) =>
      Array.from({ length: BAKERY_CHESSBOARD_SIDE }, (_, dx) => at(x + dx, y + dy)?.kind === ((dx + dy) % 2 === 0 ? first : second))).flat().every(Boolean)) found.add("The Chessboard");
  }
  if (new Set(cells.filter(Boolean).map(loaf => loaf!.kind)).size === LOAF_KINDS.length) found.add("The Sampler");
  if (cells.every(Boolean)) found.add("The Shop Window");
  const added = BAKERY_ARRANGEMENTS.filter(name => found.has(name) && !hasArrangement(state, name));
  state.permanent.arrangements.push(...added);
  if (state.permanent.arrangements.length === BAKERY_ARRANGEMENTS.length && !state.permanent.festivalStarted) {
    state.permanent.festivalStarted = true;
    state.permanent.festivalMode = true;
  }
  updateMilestones(state, ["arrangements"]);
  return added;
}

export function setFestivalMode(state: GameState, enabled: boolean): boolean {
  assertPlayableState(state);
  if (!state.permanent.festivalStarted) return false;
  const wasEnabled = state.permanent.festivalMode;
  const prevMax = encounterStats(state).hp;
  const prevForayMax = state.fridge.foray ? moldStats(state.fridge.foray.shelf, state.fridge.foray.jar, wasEnabled).hp : 0;
  state.permanent.festivalMode = enabled;
  const maxHp = encounterStats(state).hp;
  if (!wasEnabled && enabled) {
    if (state.fridge.moldHp > 0 && prevMax > 0) {
      state.fridge.moldHp = state.fridge.moldHp >= prevMax
        ? maxHp
        : Math.min(maxHp, state.fridge.moldHp * (maxHp / prevMax));
    }
    if (state.fridge.foray && state.fridge.foray.moldHp > 0 && prevForayMax > 0) {
      const forayMax = moldStats(state.fridge.foray.shelf, state.fridge.foray.jar, true).hp;
      state.fridge.foray.moldHp = state.fridge.foray.moldHp >= prevForayMax
        ? forayMax
        : Math.min(forayMax, state.fridge.foray.moldHp * (forayMax / prevForayMax));
    }
  } else {
    if (state.fridge.moldHp > maxHp) state.fridge.moldHp = maxHp;
    if (state.fridge.foray) {
      const forayMax = moldStats(state.fridge.foray.shelf, state.fridge.foray.jar, enabled).hp;
      if (state.fridge.foray.moldHp > forayMax) state.fridge.foray.moldHp = forayMax;
    }
  }
  return true;
}

export function moveLoaf(state: GameState, id: number, slot: number | null): boolean {
  if (!Number.isSafeInteger(id) || (slot !== null && (!Number.isSafeInteger(slot) || slot < 0 || slot >= bakerySlotLimit(state)))) return false;
  const { loaves, bakeryWindow } = state.permanent;
  const rackIndex = loaves.findIndex(loaf => loaf.id === id);
  const windowIndex = bakeryWindow.findIndex(entry => entry.loaf.id === id);
  if (rackIndex < 0 && windowIndex < 0) return false;
  if (slot === null) {
    if (windowIndex < 0 || loaves.length >= BAKERY_RACK_LIMIT) return false;
    loaves.push(bakeryWindow.splice(windowIndex, 1)[0]!.loaf);
    loaves.sort((a, b) => a.id - b.id);
  } else {
    if (bakeryWindow.some(entry => entry.slot === slot)) return false;
    const loaf = rackIndex >= 0 ? loaves.splice(rackIndex, 1)[0]! : bakeryWindow.splice(windowIndex, 1)[0]!.loaf;
    bakeryWindow.push({ slot, loaf });
    bakeryWindow.sort((a, b) => a.slot - b.slot);
  }
  recogniseArrangements(state);
  return true;
}

export function sellLoaf(state: GameState, id: number): { loaf: Loaf; refund: number } | null {
  const rackIndex = state.permanent.loaves.findIndex(loaf => loaf.id === id);
  const windowIndex = state.permanent.bakeryWindow.findIndex(entry => entry.loaf.id === id);
  const loaf = rackIndex >= 0 ? state.permanent.loaves.splice(rackIndex, 1)[0] : windowIndex >= 0 ? state.permanent.bakeryWindow.splice(windowIndex, 1)[0]!.loaf : undefined;
  if (!loaf) return null;
  const refund = loaf.motherClaimed * LOAF_REFUND_FACTOR;
  state.permanent.mother = Math.min(VALUE_CAP, state.permanent.mother + refund);
  return { loaf, refund };
}

export function loafBonuses(state: GameState): { id: number; kind: LoafKind; percent: number }[] {
  const cells = grid(state);
  const variety = hasArrangement(state, "The Chessboard") ? BAKERY_CHESSBOARD_PERCENT : BAKERY_VARIETY_PERCENT;
  return state.permanent.bakeryWindow.map(({ slot, loaf }) => {
    const x = slot % BAKERY_SIDE;
    const y = Math.floor(slot / BAKERY_SIDE);
    const neighbors = [x > 0 ? slot - 1 : -1, x < BAKERY_SIDE - 1 ? slot + 1 : -1, slot - BAKERY_SIDE, slot + BAKERY_SIDE];
    let percent = loaf.size / LOAF_SIZE_PERCENT_DIVISOR;
    for (const neighbor of neighbors) if (cells[neighbor] && cells[neighbor]!.kind !== loaf.kind) percent += variety;
    if (Array.from({ length: BAKERY_SIDE }, (_, column) => cells[y * BAKERY_SIDE + column]).every(Boolean)) percent *= BAKERY_FULL_LINE_FACTOR;
    if (Array.from({ length: BAKERY_SIDE }, (_, row) => cells[row * BAKERY_SIDE + x]).every(Boolean)) percent *= BAKERY_FULL_LINE_FACTOR;
    if (state.permanent.breadLineKind === loaf.kind) percent *= BAKERY_BREAD_LINE_FACTOR;
    if (hasArrangement(state, "The Shop Window")) percent *= BAKERY_SHOP_FACTOR;
    return { id: loaf.id, kind: loaf.kind, percent };
  });
}

export function bakeryFactor(state: GameState, stat: typeof LOAF_STATS[LoafKind]): number {
  return 1 + loafBonuses(state).filter(loaf => LOAF_STATS[loaf.kind] === stat).reduce((sum, loaf) => sum + loaf.percent, 0) / PERCENT_SCALE;
}

export function bakeryJobFactor(state: GameState): number { return hasArrangement(state, "The Sampler") ? BAKERY_SAMPLER_FACTOR : 1; }
export function bakeryMotherFactor(state: GameState): number { return hasArrangement(state, "The Tower") ? BAKERY_TOWER_FACTOR : 1; }
export function bakeryFlavorFactor(state: GameState): number { return hasArrangement(state, "The Wreath") ? BAKERY_WREATH_FACTOR : 1; }
export function bakeryDailyFactor(state: GameState): number { return hasArrangement(state, "The Corner Shop") ? BAKERY_CORNER_SHOP_FACTOR : 1; }
export function bakeryKeepsakeSlots(state: BakeryRewardsState): number { return hasArrangement(state, "The Market Stall") ? BAKERY_MARKET_KEEPSAKE_SLOTS : 0; }
