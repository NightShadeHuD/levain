import { afterEach, expect, test, vi } from "vitest";
import { JARS_PER_SHELF, MONARCH_SHELF_INTERVAL } from "../src/core/data";
import { newGame } from "../src/core/state";
import { BUILD_MS, DEFEAT_MS, fridgeEncounter, hitPaintedCell, jarTimeline, makeJarPainter, MAX_SCENE_PARTICLES, paintedCells } from "../src/ui/scene";
import { ARCH_SPRITE, CELL_SPRITES, drawSprite, MONARCH_SPRITES, PALETTE, ROOM_SPRITE, SPIRE_SPRITE } from "../src/ui/sprites";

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

test("scene: regular jar draws kitchen backsplash, lid clasp, crumb pockets, and animated particles only with cells", () => {
  const { brush, paint } = canvasPainter();
  const state = newGame(5);
  state.cells = 1000;
  state.housing = 1000;
  paint(state, 0, false, 0);
  const drawn = brush.fillRect.mock.results.map(({ value }) => value);
  expect(drawn).toContainEqual(["--jar-shelf", 0, 28, 192, 1]);
  expect(drawn).toContainEqual(["--jar-rim", 93, 62, 6, 13]);
  expect(drawn).toContainEqual(["--jar-dough-mark", 63, 170, 4, 2]);

  const empty = newGame(5);
  empty.cells = 0;
  empty.resources.flour = 0;
  expect(paint(empty, 1750, true, 0)).toEqual({ cells: 0, particles: 0 });
  empty.cells = 1;
  expect(paint(empty, 1750, true, 0)).toEqual({ cells: 1, particles: 4 });
});

test("scene: cell sprites are distinct 6x7 silhouettes with rim outlines and hit box matches 6x7 bounds", () => {
  const jobs = Object.keys(CELL_SPRITES) as (keyof typeof CELL_SPRITES)[];
  expect(jobs).toEqual(["idle", "miller", "ponderer", "enzymer", "fermenter", "sourer"]);
  const serialized = new Set<string>();
  for (const job of jobs) {
    const rows = CELL_SPRITES[job];
    expect(rows).toHaveLength(7);
    for (const row of rows) expect(row).toHaveLength(6);
    const joined = rows.join("\n");
    expect(joined).toContain("3");
    serialized.add(joined);
  }
  expect(serialized.size).toBe(jobs.length);

  for (const arch of [ROOM_SPRITE, ARCH_SPRITE, SPIRE_SPRITE]) {
    expect(arch.join("\n")).toContain("3");
  }

  const state = newGame(23);
  state.cells = 1;
  const [cell] = paintedCells(state, 0, false);
  expect(hitPaintedCell(state, 0, false, cell!.x + 5, cell!.y + 6)).toEqual(cell);
  expect(hitPaintedCell(state, 0, false, cell!.x + 12, cell!.y)).toBeNull();

  const crowded = newGame(23);
  crowded.cells = 1000;
  crowded.housing = 1000;
  for (const time of [0, 1500, 3000, 4500]) {
    const painted = paintedCells(crowded, time, true);
    expect(painted).toHaveLength(300);
    for (const c of painted) {
      expect(c.x).toBeGreaterThanOrEqual(53);
      expect(c.x + 5).toBeLessThanOrEqual(138);
      expect(c.y + 6).toBeLessThanOrEqual(194);
    }
  }
});

test("scene: building purchases and fridge defeats emit non-flashing sparkles capped at 60 and 0 in reduced motion", () => {
  const { brush, paint } = canvasPainter();
  const player = jarTimeline(paint);
  const state = newGame(11);
  state.cells = 0;
  state.resources.flour = 0;

  expect(player.frame(state, 0, false, false)).toEqual({ cells: 0, particles: 0 });
  state.buildings.Pantry += 1;
  brush.fillRect.mockClear();
  const buildFrame = player.frame(state, 100, false, false);
  expect(buildFrame).toEqual({ cells: 0, particles: 8 });
  expect(brush.fillRect.mock.results.some(({ value }) => value[0] === "--scene-honey")).toBe(true);
  expect(player.frame(state, 100 + BUILD_MS, false, false)).toEqual({ cells: 0, particles: 0 });

  // Reduced motion suppresses build sparkles.
  state.buildings.Pantry += 1;
  expect(player.frame(state, 1000, false, true)).toEqual({ cells: 0, particles: 0 });

  // Defeating hit (tallies.wins increment) and cleared shelf (moldHp === 0) emit fridge victory sparkles when animated.
  const fridgeState = newGame(11);
  fridgeState.fridge.moldHp = 0;
  expect(paint(fridgeState, 200, false, 0, { kind: "fridge", encounter: fridgeEncounter(fridgeState) }))
    .toEqual({ cells: 0, particles: 0 });
  brush.fillRect.mockClear();
  const clearedFrame = paint(fridgeState, 200, true, 0, { kind: "fridge", encounter: fridgeEncounter(fridgeState) });
  expect(clearedFrame!.particles).toBeGreaterThan(0);
  expect(clearedFrame!.particles).toBeLessThanOrEqual(MAX_SCENE_PARTICLES);
  expect(brush.fillRect.mock.results.some(({ value }) => value[0] === "--scene-honey")).toBe(true);

  const combatState = newGame(12);
  const combatPlayer = jarTimeline(paint);
  expect(combatPlayer.frame(combatState, 0, false, false, fridgeEncounter(combatState))).toEqual({ cells: 0, particles: 0 });
  combatState.milestones.counts.wins += 1;
  combatState.fridge.jar += 1;
  const winFrame = combatPlayer.frame(combatState, 100, false, false, fridgeEncounter(combatState));
  expect(winFrame!.particles).toBeGreaterThan(0);
  expect(winFrame!.particles).toBeLessThanOrEqual(MAX_SCENE_PARTICLES);
  expect(combatPlayer.frame(combatState, 100 + DEFEAT_MS, false, false, fridgeEncounter(combatState)))
    .toEqual({ cells: 0, particles: 0 });
});
