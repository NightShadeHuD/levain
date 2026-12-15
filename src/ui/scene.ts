import { GREAT_RISING_SECONDS, MILLISECONDS_PER_SECOND, WORKER_JOBS } from "../core/data";
import { encounterStats, moldStats, monarchIndex } from "../core/fridge";
import type { GameState } from "../core/state";
import { ARCH_SPRITE, BUBBLE_SPRITE, CELL_SPRITES, DAMAGE_GLYPHS, drawSprite, FLOUR_SPRITE, GUARD_SPRITE,
  MOLD_SPRITES, MONARCH_SPRITES, PALETTE, ROOM_SPRITE, SPARKLE_SPRITE, SPIRE_SPRITE } from "./sprites";

export const JAR_WIDTH = 192;
export const JAR_HEIGHT = 256;
export const MAX_SCENE_CELLS = 300;
export const MAX_SCENE_PARTICLES = 60;
export const BUILD_MS = 650;
const FRAME_MS = MILLISECONDS_PER_SECOND / 30;
const PUFF_MS = 700;
const DAMAGE_MS = 600;
export const DEFEAT_MS = 650;
const RISING_MS = GREAT_RISING_SECONDS * MILLISECONDS_PER_SECOND;
const VICTORY_SPARKLES = [[-12, -10], [0, -16], [12, -9], [-14, 3], [14, 2], [0, 9]] as const;

export function fridgeEncounter(state: GameState) {
  const { fridge } = state;
  const { foray } = fridge;
  const { shelf, jar, moldHp } = foray ?? fridge;
  return {
    key: `${foray ? "foray" : "shelf"}/${shelf}/${jar}`,
    enemy: foray ? moldStats(shelf, jar, state.permanent.festivalMode) : encounterStats(state),
    monarch: foray || moldHp === 0 ? null : monarchIndex(fridge),
    moldHp,
    guards: fridge.squad?.guards ?? 0,
  };
}

type FridgeEncounter = ReturnType<typeof fridgeEncounter>;
type Scene = { kind: "fridge"; encounter: FridgeEncounter; damage?: { value: number; age: number }; defeat?: { age: number } }
  | { kind: "rising"; progress: number }
  | { kind: "jar"; buildAge: number };
type PaintRect = (color: number, x: number, y: number, width: number, height: number) => void;
export interface PaintedCell { id: number; job: string; x: number; y: number }

export function isPaintedCellHit(cell: Pick<PaintedCell, "x" | "y">, x: number, y: number): boolean {
  return x >= cell.x - 2 && x <= cell.x + 7 && y >= cell.y - 2 && y <= cell.y + 8;
}

export function paintedCells(state: GameState, time: number, animated: boolean): PaintedCell[] {
  const count = Math.min(MAX_SCENE_CELLS, Math.floor(state.cells));
  const cells: PaintedCell[] = [];
  const sprites = [...WORKER_JOBS, "idle"] as const;
  let jobIndex = 0;
  let limit = state.jobs.miller;
  const drift = animated ? Math.round(Math.sin(time / 750)) : 0;
  const level = Math.round(176 - 19 * Math.min(4, Math.log10(1 + state.cells))) + drift;
  for (let index = 0; index < count; index += 1) {
    const representedCell = index / count * state.cells;
    while (jobIndex < WORKER_JOBS.length && representedCell >= limit) {
      jobIndex += 1;
      const job = WORKER_JOBS[jobIndex];
      if (job) limit += state.jobs[job];
    }
    const sway = animated ? Math.round(Math.sin(time / 950 + index)) : 0;
    cells.push({ id: index, job: sprites[jobIndex]!, x: 57 + (index * 37) % 76 + sway,
      y: level + 5 + (index * 13) % (184 - level) });
  }
  return cells;
}

export function hitPaintedCell(state: GameState, time: number, animated: boolean, x: number, y: number): PaintedCell | null {
  return paintedCells(state, time, animated).find(cell => isPaintedCellHit(cell, x, y)) ?? null;
}
export type JarPainter = (state: GameState, time: number, animated: boolean, feeds: number, scene?: Scene) =>
  { cells: number; particles: number };

function paintFridge(paint: PaintRect, scene: Extract<Scene, { kind: "fridge" }>, time: number, animated: boolean) {
  const { encounter, damage, defeat } = scene;
  const { monarch, moldHp, enemy } = encounter;
  const drift = animated ? Math.round(Math.sin(time / 400)) : 0;

  paint(3, 0, 0, JAR_WIDTH, JAR_HEIGHT);
  paint(4, 8, 11, 176, 226);
  paint(1, 13, 16, 166, 215);
  paint(8, 19, 23, 154, 181);
  paint(5, 25, 30, 142, 153);
  paint(2, 26, 32, 140, 3);
  for (const [x, y, size] of [[33, 53, 31], [80, 57, 27], [121, 49, 35]] as const) {
    paint(4, x, y + 5, 27, size - 4);
    paint(5, x + 3, y + 8, 21, size - 8);
    paint(12, x + 3, y + size - 8, 21, 8);
    paint(3, x + 2, y, 23, 5);
    paint(10, x + 5, y + 10, 2, 9);
  }
  paint(4, 19, 85, 154, 6);
  paint(10, 21, 85, 150, 1);
  paint(1, 19, 153, 154, 40);
  paint(4, 19, 193, 154, 11);
  paint(2, 19, 194, 154, 3);
  paint(10, 21, 193, 150, 1);
  paint(3, 19, 210, 154, 17);
  paint(2, 37, 216, 118, 3);

  const dot = (color: number, x: number, y: number) => paint(color, x, y, 1, 1);
  const tile = (color: number, x: number, y: number) => paint(color, x, y, 2, 2);
  const cells = Math.min(MAX_SCENE_CELLS, Math.floor(encounter.guards));
  for (let index = 0; index < cells; index += 1) {
    const y = 188 - Math.floor(index / 25) * 5;
    const x = 115 - index % 25 * 4 + drift;
    drawSprite(dot, GUARD_SPRITE, x, y);
  }
  if (moldHp > 0) {
    paint(2, 123, 190, 39, 3);
    if (monarch !== null) drawSprite(tile, MONARCH_SPRITES[monarch]!, 126, 158, 2);
    else {
      const mold = MOLD_SPRITES[enemy.kind];
      drawSprite(tile, mold, 128, 177 + drift, 2);
      drawSprite(dot, MOLD_SPRITES.Jar, 122 - drift, 185);
      drawSprite(dot, MOLD_SPRITES.Jar, 151 + drift, 185);
    }
  }
  const damageCount = animated && damage ? 1 : 0;
  const victoryCount = animated && (moldHp === 0 || defeat)
    ? Math.min(MAX_SCENE_PARTICLES - damageCount, VICTORY_SPARKLES.length) : 0;
  if (victoryCount > 0) {
    const rise = defeat ? Math.round(defeat.age / DEFEAT_MS * 10) : Math.round(Math.sin(time / 500));
    for (let index = 0; index < victoryCount; index += 1) {
      const [ox, oy] = VICTORY_SPARKLES[index]!;
      drawSprite(dot, SPARKLE_SPRITE, 140 + ox, 174 + oy - rise - (index % 2) * 2);
    }
  }
  if (damageCount > 0 && damage) {
    const value = damage.value >= 1000 || damage.value < 0.1
      ? damage.value.toExponential(1) : String(Number(damage.value.toPrecision(3)));
    const x = 142 - value.length * 2;
    const y = 149 - Math.floor(damage.age / DAMAGE_MS * 23);
    paint(3, x - 2, y - 2, value.length * 4 + 3, 9);
    for (const [index, digit] of [...value].entries()) drawSprite(dot, DAMAGE_GLYPHS[digit]!, x + index * 4, y);
  }
  return { cells, particles: damageCount + victoryCount };
}

function paintRising(paint: PaintRect, progress: number) {
  const browning = progress >= 0.5;
  const reserveMother = progress >= 0.65;
  const unload = Math.min(1, Math.max(0, (progress - 0.77) / 0.21));
  paint(0, 0, 0, JAR_WIDTH, JAR_HEIGHT);
  paint(1, 0, 209, JAR_WIDTH, 47);
  paint(2, 0, 208, JAR_WIDTH, 5);
  paint(4, 18, 63, 113, 125);
  paint(3, 22, 59, 105, 128);
  paint(2, 29, 68, 91, 16);
  paint(8, 33, 73, 31, 6);
  paint(15, 98, 73, 6, 6);
  paint(4, 109, 73, 6, 6);
  paint(4, 29, 91, 91, 86);
  paint(9, 38, 102, 73, 61);
  paint(3, 42, 106, 65, 53);
  paint(9, 44, 150, 61, 3);
  paint(2, 24, 187, 14, 5);
  paint(2, 112, 187, 14, 5);
  paint(3, 105, 197, 75, 5);
  paint(4, 110, 202, 3, 6);
  paint(4, 172, 202, 3, 6);

  const growth = Math.min(1, progress * 2.5);
  const height = 8 + Math.round(growth * 15);
  const width = 27 + Math.round(growth * 25);
  const entering = Math.max(0, 1 - progress / 0.18);
  const x = Math.round(74 - width / 2 - entering * 34 + unload * 68);
  const y = 149 - height + Math.round(unload * 48);
  const crust = browning ? 9 : 7;
  const crumb = browning ? 15 : 6;
  paint(crust, x + 8, y, width - 16, 3);
  paint(crust, x + 3, y + 3, width - 6, 5);
  paint(crust, x, y + 8, width, Math.max(1, height - 8));
  paint(crumb, x + 3, y + 8, width - 6, Math.max(1, height - 11));
  if (browning) {
    for (const cut of [8, 20, 32]) {
      paint(6, x + cut + 3, y + 5, 5, 2);
      paint(6, x + cut, y + 7, 4, 2);
    }
  }
  if (reserveMother) {
    paint(4, 150, 112, 23, 30);
    paint(5, 153, 115, 17, 25);
    paint(6, 153, 128, 17, 12);
    paint(10, 155, 119, 2, 15);
    paint(3, 149, 108, 25, 5);
    paint(2, 147, 142, 29, 3);
  }
  return { cells: 0, particles: 0 };
}

export function makeJarPainter(canvas: HTMLCanvasElement): JarPainter | null {
  let context: CanvasRenderingContext2D | null;
  try {
    context = canvas.getContext("2d");
  } catch {
    return null;
  }
  if (!context) return null;
  const brush = context;
  brush.imageSmoothingEnabled = false;

  return (state, time, animated, feeds, scene) => {
    const theme = getComputedStyle(canvas);
    const colors = PALETTE.map(role => theme.getPropertyValue(role).trim());
    const paint = (color: number, x: number, y: number, width: number, height: number) => {
      brush.fillStyle = colors[color]!;
      brush.fillRect(x, y, width, height);
    };
    if (scene?.kind === "fridge") return paintFridge(paint, scene, time, animated);
    if (scene?.kind === "rising") return paintRising(paint, scene.progress);
    const pixel = (color: number, x: number, y: number) => paint(color, x, y, 1, 1);
    const drift = animated ? Math.round(Math.sin(time / 750)) : 0;
    const level = Math.round(176 - 19 * Math.min(4, Math.log10(1 + state.cells))) + drift;

    paint(0, 0, 0, JAR_WIDTH, JAR_HEIGHT);
    for (let y = 28; y < 208; y += 28) paint(1, 0, y, JAR_WIDTH, 1);
    for (let row = 0; row * 28 < 208; row += 1) {
      const top = row * 28;
      const height = Math.min(28, 208 - top);
      for (let x = row % 2 === 1 ? 16 : 0; x < JAR_WIDTH; x += 32) paint(1, x, top, 1, height);
    }
    paint(2, 0, 207, JAR_WIDTH, 2);
    paint(1, 0, 209, JAR_WIDTH, 47);
    paint(7, 0, 210, JAR_WIDTH, 1);
    paint(2, 0, 223, JAR_WIDTH, 1);
    paint(2, 0, 239, JAR_WIDTH, 1);
    for (const [gx, gy, gw] of [[14, 215, 18], [110, 217, 14], [156, 215, 22], [28, 230, 24], [84, 232, 19], [142, 229, 26], [8, 246, 22], [68, 245, 28], [130, 247, 20]] as const) {
      paint(2, gx, gy, gw, 1);
    }
    paint(2, 28, 211, 136, 3);
    paint(2, 32, 210, 128, 5);
    paint(3, 48, 209, 96, 3);

    paint(4, 54, 71, 84, 13);
    paint(4, 46, 84, 100, 113);
    paint(4, 53, 197, 86, 8);
    paint(5, 51, 89, 90, 106);
    paint(5, 53, 195, 86, 2);
    paint(10, 50, 86, 12, 1);
    paint(10, 48, 88, 2, 8);
    paint(10, 56, 198, 80, 1);

    paint(4, 78, 57, 36, 2);
    paint(10, 82, 57, 28, 1);
    paint(3, 76, 59, 2, 7);
    paint(3, 114, 59, 2, 7);
    paint(3, 47, 65, 98, 8);
    paint(7, 50, 65, 92, 1);
    paint(10, 56, 65, 20, 1);
    paint(2, 49, 67, 94, 1);
    paint(1, 52, 68, 88, 2);
    paint(2, 48, 73, 96, 3);
    paint(9, 50, 73, 92, 2);
    paint(3, 93, 62, 6, 13);
    paint(10, 94, 63, 2, 8);
    paint(10, 56, 75, 2, 8);
    paint(10, 133, 75, 1, 7);

    for (const height of [101, 114, 127, 140, 153]) paint(7, 131, height, 7, 1);
    for (const height of [107, 120, 133, 146]) paint(7, 134, height, 4, 1);

    if (state.cells > 0) {
      const dough = (state.resources.tang >= 100 ? 14 : 6);
      paint(dough, 53, level, 86, 195 - level);
      paint(dough, 56, level - 1, 80, 1);
      paint(dough, 61, level - 3, 70, 3);
      paint(8, 53, 191, 86, 4);
      if (187 > level + 3) paint(7, 53, 187, 86, 4);
      const pocket = dough === 14 ? 8 : 7;
      for (const [px, py, pw, ph] of [[63, 170, 4, 2], [82, 162, 5, 3], [108, 175, 4, 2], [74, 148, 3, 2], [98, 153, 4, 2], [118, 159, 3, 2], [69, 134, 4, 2], [93, 126, 5, 3], [114, 138, 3, 2]] as const) {
        if (py > level + 5 && py + ph < 187) paint(pocket, px, py, pw, ph);
      }
      if (state.hydration >= 1) paint(10, 68, level + 1, Math.round(28 * state.hydration), 1);
      else for (const x of [67, 77, 96, 112, 126]) paint(7, x, level + x % 4, 2, 2);
      for (const [fx, fy] of [[63, level - 2], [75, level - 2], [89, level - 3], [104, level - 2], [119, level - 1]] as const) {
        paint(10, fx, fy, 3, 1);
      }
      for (const [fx, fy] of [[60, level + 2], [85, level + 2], [103, level + 1], [122, level + 2]] as const) {
        paint(7, fx, fy, 3, 2);
      }
    }

    const rooms = Math.min(4, state.buildings.Bubble);
    for (let index = 0; index < rooms; index += 1) drawSprite(pixel, ROOM_SPRITE, 64 + index * 17, 185);
    if (state.buildings["Gluten Hall"]) drawSprite(pixel, ARCH_SPRITE, 78, 176);
    if (state.buildings["Crumb Cathedral"]) drawSprite(pixel, SPIRE_SPRITE, 103, 176);

    const painted = paintedCells(state, time, animated);
    const cells = painted.length;
    for (let index = 0; index < cells; index += 1) {
      const cell = painted[index]!;
      drawSprite(pixel, CELL_SPRITES[cell.job as keyof typeof CELL_SPRITES], cell.x, cell.y);
    }

    const dust = animated ? Math.min(MAX_SCENE_PARTICLES, feeds * 6 + (state.resources.flour > 0 ? 3 : 0)) : 0;
    const buildBurst = animated && scene?.kind === "jar" ? Math.min(MAX_SCENE_PARTICLES - dust, 8) : 0;
    const bubbles = animated ? Math.min(MAX_SCENE_PARTICLES - dust - buildBurst, Math.ceil(cells / 3) + rooms * 2 + (state.cells > 0 ? 3 : 0)) : 0;
    for (let index = 0; index < bubbles; index += 1) {
      const height = Math.floor(time / 75 + index * 11) % 32;
      const sway = Math.round(Math.sin(time / 500 + index));
      drawSprite(pixel, BUBBLE_SPRITE, 59 + index * 17 % 74 + sway, level + 13 - height);
    }
    for (let index = 0; index < dust; index += 1) {
      const fall = Math.floor(time / 48 + index * 5) % 43;
      const sway = Math.round(Math.cos(time / 650 + index));
      drawSprite(pixel, FLOUR_SPRITE, 70 + index * 11 % 49 + sway, level - 45 + fall);
    }
    if (buildBurst > 0 && scene?.kind === "jar") {
      const rise = Math.round(scene.buildAge / BUILD_MS * 38);
      for (let index = 0; index < buildBurst; index += 1) {
        drawSprite(pixel, SPARKLE_SPRITE, 60 + index * 19 % 69, 190 - rise - (index % 3) * 4);
      }
    }

    paint(9, 45, 167, 102, 3);
    paint(10, 54, 168, 6, 1);
    paint(2, 46, 170, 100, 1);
    paint(10, 55, 96, 3, 59);
    paint(10, 60, 98, 1, 30);
    paint(10, 55, 172, 2, 18);
    paint(10, 135, 94, 2, 66);
    paint(10, 133, 104, 1, 24);
    paint(10, 135, 172, 1, 16);
    return { cells, particles: dust + bubbles + buildBurst };
  };
}

function totalBuildings(state: GameState): number {
  let sum = 0;
  for (const count of Object.values(state.buildings)) sum += count;
  return sum;
}

export function jarTimeline(paint: JarPainter) {
  let lastFrame = -Infinity;
  let dirty = true;
  let previousMotion = false;
  let game: GameState | undefined;
  let feeds = 0;
  let devotion = 0;
  let puffAt = 0;
  let buildings = 0;
  let buildAt = -Infinity;
  let wins = 0;
  let defeatAt = -Infinity;
  let risingAt: number | null = null;
  let previousFridge: FridgeEncounter | null = null;
  let damage: { value: number; at: number } | undefined;

  function skipRising() {
    risingAt = null;
    dirty = true;
  }

  return {
    invalidate: () => { dirty = true; },
    startRising(time: number) {
      risingAt = time;
      dirty = true;
    },
    skipRising,
    isRising: () => risingAt !== null,
    frame(state: GameState, time: number, hidden: boolean, reduce: boolean, fridge: FridgeEncounter | null = null) {
      if (risingAt !== null && time - risingAt >= RISING_MS) skipRising();
      const encounter = hidden || risingAt !== null ? null : fridge;
      const sameFoe = game === state && encounter && previousFridge?.key === encounter.key;
      if (!sameFoe || reduce) damage = undefined;
      if (sameFoe && !reduce && encounter.moldHp < previousFridge!.moldHp) {
        damage = { value: previousFridge!.moldHp - encounter.moldHp, at: time };
      }
      if (encounter?.key !== previousFridge?.key || encounter?.guards !== previousFridge?.guards
        || encounter?.monarch !== previousFridge?.monarch || encounter?.moldHp !== previousFridge?.moldHp) {
        // An isolated reduced-motion Great Rising still ignores changes to the next batch underneath it.
        if (risingAt === null) dirty = true;
      }
      previousFridge = encounter;
      if (hidden || time - lastFrame < FRAME_MS) return;
      const animated = !reduce;
      if (reduce) {
        buildAt = -Infinity;
        defeatAt = -Infinity;
      }
      if (game !== state) {
        game = state;
        devotion = state.tallies.devotion;
        feeds = 0;
        buildings = totalBuildings(state);
        buildAt = -Infinity;
        wins = state.milestones.counts.wins;
        defeatAt = -Infinity;
        if (risingAt === null) dirty = true;
      } else {
        if (state.tallies.devotion > devotion) {
          feeds = state.tallies.devotion - devotion;
          devotion = state.tallies.devotion;
          puffAt = time;
        }
        const nextBuildings = totalBuildings(state);
        if (nextBuildings > buildings && !reduce) {
          buildAt = time;
          dirty = true;
        }
        buildings = nextBuildings;
        if (state.milestones.counts.wins > wins) {
          wins = state.milestones.counts.wins;
          if (!reduce && encounter) {
            defeatAt = time;
            dirty = true;
          }
        }
      }
      if (animated || dirty || previousMotion !== animated) {
        previousMotion = animated;
        dirty = false;
        lastFrame = time;
        if (risingAt !== null) {
          const progress = reduce ? 1 : Math.max(0, (time - risingAt) / RISING_MS);
          return paint(state, time, animated, 0, { kind: "rising", progress });
        }
        if (encounter) {
          const activeDamage = damage && time - damage.at < DAMAGE_MS
            ? { value: damage.value, age: time - damage.at } : undefined;
          const activeDefeat = animated && time - defeatAt < DEFEAT_MS
            ? { age: time - defeatAt } : undefined;
          return paint(state, time, animated, 0, { kind: "fridge", encounter, damage: activeDamage, defeat: activeDefeat });
        }
        const activeFeeds = time - puffAt < PUFF_MS ? feeds : 0;
        if (animated && time - buildAt < BUILD_MS) {
          return paint(state, time, animated, activeFeeds, { kind: "jar", buildAge: time - buildAt });
        }
        return paint(state, time, animated, activeFeeds);
      }
      return undefined;
    },
  };
}
