import type { GameState } from "../core/state";

export const JAR_WIDTH = 192;
export const JAR_HEIGHT = 256;

export function makeJarPainter(canvas: HTMLCanvasElement): ((state: GameState) => void) | null {
  let context: CanvasRenderingContext2D | null;
  try {
    context = canvas.getContext("2d");
  } catch {
    return null;
  }
  if (!context) return null;
  const brush = context;
  brush.imageSmoothingEnabled = false;

  return state => {
    const theme = getComputedStyle(canvas);
    const paint = (role: string, x: number, y: number, width: number, height: number) => {
      brush.fillStyle = theme.getPropertyValue(role).trim();
      brush.fillRect(x, y, width, height);
    };
    const level = Math.round(174 - 23 * Math.min(4, Math.log10(1 + state.cells)));
    paint("--jar-wall", 0, 0, JAR_WIDTH, JAR_HEIGHT);
    paint("--jar-shelf", 0, 208, JAR_WIDTH, 48);
    paint("--jar-shadow", 35, 211, 123, 6);
    paint("--jar-rim", 48, 65, 96, 12);
    paint("--jar-glass", 44, 77, 104, 123);
    paint("--jar-glass", 51, 200, 90, 8);
    paint("--jar-inside", 51, 85, 90, 110);
    paint("--jar-dough", 53, level, 86, 45 + 150 - level);
    paint("--jar-dough", 60, level - 4, 70, 4);
    paint("--jar-crust", 53, 190, 86, 5);
    paint("--jar-rim", 44, 65, 104, 8);
    paint("--jar-band", 43, 164, 106, 4);
    paint("--jar-light", 56, 90, 4, 58);
    paint("--jar-light", 63, 91, 2, 35);
    for (const [x, y, size] of [[75, 156, 5], [118, 173, 6], [94, 184, 4], [103, 150, 3], [65, 179, 3]] as const) {
      if (y >= level) paint("--jar-dough-mark", x, y, size, size);
    }
    if (state.tallies.devotion > 0) {
      for (const [x, y] of [[79, level - 14], [96, level - 24], [106, level - 12]] as const) {
        paint("--jar-flour", x, y, 3, 3);
      }
    }
  };
}
