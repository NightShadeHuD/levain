import { DOCTRINE_FACTORS, DOCTRINE_FINISH_TICK, DOCTRINE_LEAD_FACTOR, type Doctrine, type DoctrineEffect } from "./data";
import type { GameState } from "./state";

export function projectedDoctrine(state: GameState): Doctrine {
  const { thought, valour } = state.tallies;
  const devotion = state.devotionBursts;
  if (devotion > Math.max(thought, valour) * DOCTRINE_LEAD_FACTOR) return "The Hand Provides";
  if (thought > Math.max(devotion, valour) * DOCTRINE_LEAD_FACTOR) return "Glass Philosophy";
  if (valour > Math.max(thought, devotion) * DOCTRINE_LEAD_FACTOR) return "The Acid Creed";
  return "The Middle Rise";
}

export function settleDoctrine(state: GameState): void {
  if (state.doctrine === null && state.ticks >= DOCTRINE_FINISH_TICK) state.doctrine = projectedDoctrine(state);
}

export function doctrineFactor(state: GameState, effect: DoctrineEffect): number {
  return state.doctrine ? (DOCTRINE_FACTORS[state.doctrine][effect] ?? 1) : 1;
}
