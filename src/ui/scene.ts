import { MILLISECONDS_PER_SECOND, WORKER_JOBS } from "../core/data";
import type { GameState } from "../core/state";
import { ARCH_SPRITE, BUBBLE_SPRITE, CELL_SPRITES, drawSprite, FLOUR_SPRITE, PALETTE, ROOM_SPRITE, SPIRE_SPRITE } from "./sprites";

export const JAR_WIDTH = 192;
export const JAR_HEIGHT = 256;
export const MAX_SCENE_CELLS = 300;
export const MAX_SCENE_PARTICLES = 60;
const FRAME_MS = MILLISECONDS_PER_SECOND / 30;
const PUFF_MS = 700;

export type JarPainter = (state: GameState, time: number, animated: boolean, feeds: number) => { cells: number; particles: number };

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

  return (state, time, animated, feeds) => {
    const theme = getComputedStyle(canvas);
    const colors = PALETTE.map(role => theme.getPropertyValue(role).trim());
    const paint = (color: number, x: number, y: number, width: number, height: number) => {
      brush.fillStyle = colors[color]!;
      brush.fillRect(x, y, width, height);
    };
    const pixel = (color: number, x: number, y: number) => paint(color, x, y, 1, 1);
    const drift = animated ? Math.round(Math.sin(time / 750)) : 0;
    const level = Math.round(176 - 19 * Math.min(4, Math.log10(1 + state.cells))) + drift;

    paint(0, 0, 0, JAR_WIDTH, JAR_HEIGHT);
    paint(1, 0, 209, JAR_WIDTH, 47);
    paint(2, 32, 210, 128, 5);
    paint(4, 54, 71, 84, 13);
    paint(4, 46, 84, 100, 113);
    paint(4, 53, 197, 86, 8);
    paint(5, 51, 89, 90, 106);
    paint(3, 47, 65, 98, 8);
    paint(2, 48, 73, 96, 3);
    paint(1, 52, 68, 88, 2);
    for (const height of [101, 114, 127, 140, 153]) paint(7, 131, height, 7, 1);

    if (state.cells > 0) {
      const dough = (state.resources.tang >= 100 ? 14 : 6);
      paint(dough, 53, level, 86, 195 - level);
      paint(dough, 61, level - 3, 70, 3);
      paint(8, 53, 191, 86, 4);
      if (state.hydration >= 1) paint(10, 68, level + 1, Math.round(28 * state.hydration), 1);
      else for (const x of [67, 77, 96, 112, 126]) paint(7, x, level + x % 4, 2, 2);
    }

    const rooms = Math.min(4, state.buildings.Bubble);
    for (let index = 0; index < rooms; index += 1) drawSprite(pixel, ROOM_SPRITE, 64 + index * 17, 185);
    if (state.buildings["Gluten Hall"]) drawSprite(pixel, ARCH_SPRITE, 78, 176);
    if (state.buildings["Crumb Cathedral"]) drawSprite(pixel, SPIRE_SPRITE, 103, 176);

    const cells = Math.min(MAX_SCENE_CELLS, Math.floor(state.cells));
    const sprites = [...WORKER_JOBS, "idle"] as const;
    let jobIndex = 0;
    let limit = state.jobs.miller;
    for (let index = 0; index < cells; index += 1) {
      const representedCell = index / cells * state.cells;
      while (jobIndex < WORKER_JOBS.length && representedCell >= limit) {
        jobIndex += 1;
        const job = WORKER_JOBS[jobIndex];
        if (job) limit += state.jobs[job];
      }
      const sway = animated ? Math.round(Math.sin(time / 950 + index)) : 0;
      const x = 57 + (index * 37) % 77 + sway;
      const y = level + 5 + (index * 13) % (185 - level);
      drawSprite(pixel, CELL_SPRITES[sprites[jobIndex]!], x, y);
    }

    const dust = animated ? Math.min(MAX_SCENE_PARTICLES, feeds * 6) : 0;
    const bubbles = animated ? Math.min(MAX_SCENE_PARTICLES - dust, Math.ceil(cells / 4) + rooms * 2) : 0;
    for (let index = 0; index < bubbles; index += 1) {
      const height = Math.floor(time / 75 + index * 11) % 32;
      drawSprite(pixel, BUBBLE_SPRITE, 59 + index * 17 % 74, level + 13 - height);
    }
    for (let index = 0; index < dust; index += 1) {
      const fall = Math.floor(time / 48 + index * 5) % 43;
      drawSprite(pixel, FLOUR_SPRITE, 70 + index * 11 % 49, level - 45 + fall);
    }

    paint(9, 45, 167, 102, 3);
    paint(10, 55, 96, 3, 59);
    paint(10, 60, 98, 1, 30);
    return { cells, particles: dust + bubbles };
  };
}

export function jarTimeline(paint: JarPainter) {
  let lastFrame = -Infinity;
  let dirty = true;
  let previousMotion = false;
  let game: GameState | undefined;
  let feeds = 0;
  let devotion = 0;
  let puffAt = 0;

  return {
    invalidate: () => { dirty = true; },
    frame(state: GameState, time: number, hidden: boolean, reduce: boolean) {
      if (hidden || time - lastFrame < FRAME_MS) return;
      const animated = !reduce;
      if (game !== state) {
        game = state;
        devotion = state.tallies.devotion;
        feeds = 0;
        dirty = true;
      } else if (state.tallies.devotion > devotion) {
        feeds = state.tallies.devotion - devotion;
        devotion = state.tallies.devotion;
        puffAt = time;
      }
      if (animated || dirty || previousMotion !== animated) {
        previousMotion = animated;
        dirty = false;
        lastFrame = time;
        return paint(state, time, animated, time - puffAt < PUFF_MS ? feeds : 0);
      }
      return undefined;
    },
  };
}
