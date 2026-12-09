import { AWAY_GAP_SECONDS, MILLISECONDS_PER_SECOND } from "../core/data";

export function activeClock(now: () => number, isHidden: () => boolean, advance: (seconds: number) => void, resume?: () => void) {
  let last = now();
  return {
    reset: () => { last = now(); },
    tick: () => {
      const time = now();
      const seconds = (time - last) / MILLISECONDS_PER_SECOND;
      last = time;
      if (!isHidden() && seconds > 0 && seconds < AWAY_GAP_SECONDS) advance(seconds);
      else if (!isHidden() && seconds >= AWAY_GAP_SECONDS) resume?.();
    },
  };
}
