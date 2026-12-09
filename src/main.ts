import { MILLISECONDS_PER_SECOND, STEP_SECONDS } from "./core/data";
import { newGame } from "./core/state";
import { activeClock } from "./ui/clock";
import { mountGame, type Appearance } from "./ui/view";
import "./ui/theme.css";
import "./ui/game.css";

const APPEARANCE_KEY = "levain.appearance";

function readAppearance(): Appearance {
  try {
    const stored = localStorage.getItem(APPEARANCE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // The current visit can still use the system appearance.
  }
  return "system";
}

const app = document.getElementById("app");
if (app) {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const game = mountGame(app, {
    state: newGame(seed),
    now: () => Math.floor(performance.timeOrigin + performance.now()),
    appearance: readAppearance(),
    saveAppearance: choice => localStorage.setItem(APPEARANCE_KEY, choice),
    sceneMode: () => ({ hidden: document.hidden, reduced: motion.matches }),
  });
  const clock = activeClock(() => performance.now(), () => document.hidden, game.advance);
  document.addEventListener("visibilitychange", clock.reset);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", game.redrawScene);
  setInterval(clock.tick, STEP_SECONDS * MILLISECONDS_PER_SECOND);
  if (game.hasCanvas) {
    const draw = (time: number) => {
      game.sceneFrame(time);
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }
}
