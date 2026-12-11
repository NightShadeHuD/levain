import { afterEach, expect, test, vi } from "vitest";
import { JARS_PER_SHELF, MONARCH_SHELF_INTERVAL } from "../src/core/data";
import { newGame } from "../src/core/state";
import { fridgeEncounter, hitPaintedCell, jarTimeline, makeJarPainter, paintedCells } from "../src/ui/scene";
import { drawSprite, MONARCH_SPRITES, PALETTE } from "../src/ui/sprites";

afterEach(() => vi.unstubAllGlobals());

test("scene: sprites come from code and draw counts are capped", () => {
  expect(new Set(PALETTE).size).toBe(16);
  const point = vi.fn();
  drawSprite(point, [".C", "F."], 4, 9);
  expect(point.mock.calls).toEqual([[12, 5, 9], [15, 4, 10]]);

  const brush = {
    fillStyle: "", imageSmoothingEnabled: true,
    fillRect: vi.fn(function (this: { fillStyle: string }, _x: number, _y: number, width: number) {
      return { color: this.fillStyle, width };
    }),
  };
  const theme = vi.fn((role: string) => role);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: theme }));
  const canvas = { getContext: () => brush } as unknown as HTMLCanvasElement;
  const paint = makeJarPainter(canvas)!;
  const state = newGame(2);
  state.cells = 1000;
  state.housing = 1000;
  state.buildings.Bubble = 50;
  expect(paint(state, 1750, true, 50)).toEqual({ cells: 300, particles: 60 });
  expect(brush.fillRect.mock.results.some(({ value }) => value.color === "--jar-dough" && value.width === 86)).toBe(true);
  expect(paint(state, 1750, false, 50)).toEqual({ cells: 300, particles: 0 });
  expect(brush.imageSmoothingEnabled).toBe(false);
  expect(theme.mock.calls.map(([role]) => role).slice(0, 16)).toEqual(PALETTE);
  brush.fillRect.mockClear();
  state.cells = 0;
  paint(state, 1750, false, 0);
  expect(brush.fillRect.mock.results.some(({ value }) => value.color === "--jar-dough" && value.width === 86)).toBe(false);
});

test("scene: cell hits use the painted job coordinates and include a small allowance", () => {
  const state = newGame(23);
  state.cells = 25;
  state.jobs.miller = 10;
  state.jobs.ponderer = 15;
  const cells = paintedCells(state, 0, false);
  expect(cells[0]?.job).toBe("miller");
  expect(cells.at(-1)?.job).toBe("ponderer");
  expect(hitPaintedCell(state, 0, false, cells[10]!.x + 2, cells[10]!.y)).toEqual(cells[10]);
  expect(hitPaintedCell(state, 0, false, 0, 0)).toBeNull();
});

test("scene: draws at most 30 frames a second and skips hidden tabs", () => {
  const paint = vi.fn(() => ({ cells: 0, particles: 0 }));
  const player = jarTimeline(paint);
  const state = newGame(5);
  for (let frame = 0; frame < 120; frame += 1) player.frame(state, frame * 1000 / 120, false, false);
  expect(paint).toHaveBeenCalled();
  expect(paint.mock.calls.length).toBeLessThanOrEqual(30);
  const before = paint.mock.calls.length;
  player.frame(state, 2000, true, false);
  player.invalidate();
  player.frame(state, 2100, true, true);
  expect(paint.mock.calls).toHaveLength(before);
  player.frame(state, 2200, false, false);
  expect(paint.mock.calls).toHaveLength(before + 1);
  state.tallies.devotion = 1;
  player.frame(state, 2300, false, false);
  expect(paint).toHaveBeenLastCalledWith(state, 2300, true, 1);
  player.frame(state, 3100, false, false);
  expect(paint).toHaveBeenLastCalledWith(state, 3100, true, 0);
});

test("ui: reduced motion stops the animation", () => {
  const paint = vi.fn(() => ({ cells: 0, particles: 0 }));
  const player = jarTimeline(paint);
  const state = newGame(7);
  player.frame(state, 0, false, true);
  player.frame(state, 80, false, true);
  expect(paint.mock.calls).toHaveLength(1);
  player.invalidate();
  player.frame(state, 120, false, true);
  expect(paint).toHaveBeenLastCalledWith(state, 120, false, 0);
  player.frame(state, 200, false, false);
  expect(paint).toHaveBeenLastCalledWith(state, 200, true, 0);
  player.frame(state, 240, false, true);
  player.frame(state, 400, false, true);
  expect(paint).toHaveBeenLastCalledWith(state, 240, false, 0);
  expect(paint.mock.calls).toHaveLength(4);
});

function canvasPainter() {
  const brush = {
    fillStyle: "", imageSmoothingEnabled: true,
    fillRect: vi.fn(function (this: { fillStyle: string }, x: number, y: number, width: number, height: number) {
      return [this.fillStyle, x, y, width, height] as const;
    }),
  };
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: (role: string) => role }));
  const canvas = { getContext: () => brush } as unknown as HTMLCanvasElement;
  return { brush, paint: makeJarPainter(canvas)! };
}

test("scene: every Monarch has its own 32 pixel portrait and a Foray shows its own mold", () => {
  const { brush, paint } = canvasPainter();
  const state = newGame(5);
  const portraits = [];
  for (let index = 0; index < 8; index += 1) {
    Object.assign(state.fridge, { shelf: (index + 1) * MONARCH_SHELF_INTERVAL, jar: JARS_PER_SHELF, moldHp: 5 });
    const encounter = fridgeEncounter(state);
    expect(encounter.monarch).toBe(index);
    brush.fillRect.mockClear();
    paint(state, 0, false, 0, { kind: "fridge", encounter });
    const actual = brush.fillRect.mock.results.map(({ value }) => value).filter(([, , y, w, h]) => y < 190 && w === 2 && h === 2);
    const expected: unknown[] = [];
    const sprite = MONARCH_SPRITES[index]!;
    expect(sprite).toHaveLength(16);
    expect(Math.max(...sprite.map(row => row.length))).toBe(16);
    drawSprite((color, x, y) => expected.push([PALETTE[color], x, y, 2, 2]), sprite, 126, 158, 2);
    expect(actual).toEqual(expected);
    portraits.push(JSON.stringify(actual));
  }
  expect(new Set(portraits).size).toBe(8);
  state.fridge.foray = { shelf: 2, jar: 1, moldHp: 4 };
  const encounter = fridgeEncounter(state);
  expect(encounter).toMatchObject({ key: "foray/2/1", monarch: null, moldHp: 4, enemy: { kind: "Jar" } });
  brush.fillRect.mockClear();
  paint(state, 0, false, 0, { kind: "fridge", encounter });
  expect(brush.fillRect).toHaveBeenCalledWith(134, 177, 2, 2);
  expect(brush.fillRect).not.toHaveBeenCalledWith(126, 188, 2, 2);
});

test("scene: fridge caps guards and damage rises only for adjacent observations of the same foe", () => {
  const { brush, paint } = canvasPainter();
  const player = jarTimeline(paint);
  const state = newGame(5);
  state.fridge.squad = { guards: 1000, hp: 10, maxHp: 10, attack: 1 };
  const frame = (time: number) => player.frame(state, time, false, false, fridgeEncounter(state));
  const boxes = () => brush.fillRect.mock.results.map(({ value }) => value)
    .filter(([color, , y, , h]) => color === "--jar-rim" && y < 150 && h === 9);
  expect(frame(0)).toEqual({ cells: 300, particles: 0 });
  expect(brush.fillRect.mock.results.filter(({ value }) => value[0] === "--scene-ponderer" && value[3] === 1)).toHaveLength(600);
  state.fridge.moldHp -= 5;
  expect(frame(100)).toEqual({ cells: 300, particles: 1 });
  brush.fillRect.mockClear();
  expect(frame(300)).toEqual({ cells: 300, particles: 1 });
  expect(boxes()).toEqual([["--jar-rim", 138, 140, 7, 9]]);
  expect(frame(700)).toEqual({ cells: 300, particles: 0 });
  state.fridge.moldHp -= 5;
  state.fridge.jar += 1;
  expect(frame(800)).toEqual({ cells: 300, particles: 0 });
  state.fridge.foray = { shelf: state.fridge.shelf, jar: state.fridge.jar, moldHp: 1 };
  expect(frame(900)).toEqual({ cells: 300, particles: 0 });
});

test("scene: reduced motion draws still frames", () => {
  const { brush, paint } = canvasPainter();
  const player = jarTimeline(paint);
  const state = newGame(5);
  const frame = (time: number) => player.frame(state, time, false, true, fridgeEncounter(state));
  expect(frame(0)).toEqual({ cells: 0, particles: 0 });
  state.fridge.moldHp -= 5;
  expect(frame(50)).toEqual({ cells: 0, particles: 0 });
  expect(frame(100)).toBeUndefined();
  player.startRising(150);
  brush.fillRect.mockClear();
  expect(frame(150)).toEqual({ cells: 0, particles: 0 });
  expect(brush.fillRect).toHaveBeenCalledWith(150, 112, 23, 30);
  expect(brush.fillRect).toHaveBeenCalledWith(116, 182, 52, 15);
  brush.fillRect.mockClear();
  state.cells += 50;
  expect(frame(200)).toBeUndefined();
  expect(frame(4149)).toBeUndefined();
  expect(brush.fillRect).not.toHaveBeenCalled();
  expect(frame(4150)).toEqual({ cells: 0, particles: 0 });
  expect(brush.fillRect).toHaveBeenCalledWith(8, 11, 176, 226);
});

test("scene: the Great Rising advances through the oven and ends at four seconds even when hidden", () => {
  const { brush, paint } = canvasPainter();
  const player = jarTimeline(paint);
  const state = newGame(5);
  const frame = (time: number, hidden = false) => {
    brush.fillRect.mockClear();
    player.frame(state, time, hidden, false);
    return brush.fillRect.mock.results.map(({ value }) => value);
  };
  player.startRising(100);
  expect(frame(100)).toContainEqual(["--jar-rim", 22, 59, 105, 128]);
  expect(frame(110)).toEqual([]);
  expect(frame(1100)).toContainEqual(["--jar-dough-mark", 53, 140, 43, 9]);
  expect(frame(2100)).toContainEqual(["--jar-band", 48, 134, 52, 15]);
  expect(frame(2900)).toContainEqual(["--jar-glass", 150, 112, 23, 30]);
  expect(frame(4099)).toContainEqual(["--jar-band", 116, 182, 52, 15]);
  expect(frame(4100, true)).toEqual([]);
  expect(player.isRising()).toBe(false);
  expect(frame(4200)).toContainEqual(["--jar-glass", 54, 71, 84, 13]);
});
