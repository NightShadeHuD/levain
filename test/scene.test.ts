import { afterEach, expect, test, vi } from "vitest";
import { newGame } from "../src/core/state";
import { jarTimeline, makeJarPainter } from "../src/ui/scene";
import { drawSprite, PALETTE } from "../src/ui/sprites";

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
