/**
 * Répartition du temps de course le long de la trace et heures de passage aux ravitos.
 * Temps en minutes. Heures d'horloge en « minutes depuis minuit du jour de départ »
 * (> 1440 = lendemain).
 */
import { parseClock } from '../format/time';
import type { AidStation } from '../types';
import { DEFAULT_COST_FLOOR, segmentCost } from './cost';
import { estimateMinutes } from './estimate';
import { upperIndex, type Segments } from './segments';

export interface PaceSettings {
  /** Heure de départ "HH:MM". */
  startTime: string;
  /** Allure tenue sur le plat (min/km décimales). null = non saisie. */
  flatPace: number | null;
  /** Temps cible, arrêts compris (min). null = pas de cible. */
  targetMin: number | null;
  /** Plancher de coût (fraction du coût sur le plat), 0,5 à 1. */
  costFloor: number;
  /** Fatigue : allure plus lente de ce facteur à l'arrivée (0,05 = +5 %). 0 = désactivée. */
  fatigue: number;
}

export const DEFAULT_PACE_SETTINGS: PaceSettings = {
  startTime: '08:00',
  flatPace: null,
  targetMin: null,
  costFloor: DEFAULT_COST_FLOOR,
  fatigue: 0,
};

export const MAX_FATIGUE = 0.2;

export interface RacePlan {
  /** Ce qui fixe le plan : le temps cible s'il est saisi, sinon le temps estimé. */
  basis: 'target' | 'estimate';
  /** Temps total, arrêts compris (min). */
  totalMin: number;
  stopsMin: number;
  /** Temps en mouvement = total − arrêts. */
  runMin: number;
  /** Temps estimé par l'allure sur le plat ; null si l'allure n'est pas saisie. */
  estimateMin: number | null;
  targetMin: number | null;
  /** Bornes des tronçons (m) et temps en mouvement cumulé à chaque borne (min). */
  dists: number[];
  times: number[];
}

export type PlanResult =
  | { ok: true; plan: RacePlan }
  /** error null : rien de saisi pour l'instant (pas une erreur à afficher). */
  | { ok: false; error: string | null };

export interface CourseInput {
  segments: Segments;
  /** D+ (m) ; null sans altitude. */
  gain: number | null;
  aids: readonly AidStation[];
}

export function computePlan(course: CourseInput, s: PaceSettings): PlanResult {
  const { segments, gain, aids } = course;
  const totalDist = segments.dists.at(-1) ?? 0;
  if (totalDist <= 0) return { ok: false, error: 'Trace vide.' };

  const estimateMin = s.flatPace === null ? null : estimateMinutes(totalDist, gain, s.flatPace);
  const totalMin = s.targetMin ?? estimateMin;
  if (totalMin === null) return { ok: false, error: null };

  const stopsMin = aids.reduce((sum, a) => sum + a.stopMin, 0);
  const runMin = totalMin - stopsMin;
  if (runMin <= 0) {
    return {
      ok: false,
      error: `Les arrêts aux ravitos (${Math.round(stopsMin)} min) dépassent le temps visé : il ne reste rien pour courir.`,
    };
  }

  // Poids de chaque tronçon = coût au mètre × longueur × fatigue (linéaire avec la distance).
  const { dists, grades } = segments;
  const weights = grades.map((g, k) => {
    const a = dists[k]!;
    const b = dists[k + 1]!;
    const fatigue = 1 + s.fatigue * ((a + b) / 2 / totalDist);
    return segmentCost(g, s.costFloor) * (b - a) * fatigue;
  });
  const sum = weights.reduce((x, y) => x + y, 0);

  const times = [0];
  let acc = 0;
  for (const w of weights) {
    acc += w;
    times.push((runMin * acc) / sum);
  }
  times[times.length - 1] = runMin; // pas de dérive d'arrondi à l'arrivée

  return {
    ok: true,
    plan: {
      basis: s.targetMin === null ? 'estimate' : 'target',
      totalMin,
      stopsMin,
      runMin,
      estimateMin,
      targetMin: s.targetMin,
      dists,
      times,
    },
  };
}

/** Temps en mouvement (min) pour atteindre `dist` (interpolé dans le tronçon). */
export function runTimeAt(plan: RacePlan, dist: number): number {
  const { dists, times } = plan;
  if (dist <= 0) return 0;
  if (dist >= dists.at(-1)!) return times.at(-1)!;
  const k = upperIndex(dists, dist);
  const a = dists[k]!;
  const b = dists[k + 1]!;
  return times[k]! + ((dist - a) / (b - a)) * (times[k + 1]! - times[k]!);
}

/** Temps écoulé depuis le départ (min) en passant à `dist`, arrêts des ravitos précédents compris. */
export function elapsedAt(plan: RacePlan, aids: readonly AidStation[], dist: number): number {
  const stops = aids.reduce((sum, a) => (a.dist < dist ? sum + a.stopMin : sum), 0);
  return runTimeAt(plan, dist) + stops;
}

/** Marge confortable à partir de 30 min (design.md §5.6). */
export const TIGHT_MARGIN = 30;
export type MarginLevel = 'ok' | 'tight' | 'late';

export function marginLevel(margin: number): MarginLevel {
  if (margin < 0) return 'late';
  return margin < TIGHT_MARGIN ? 'tight' : 'ok';
}

export interface AidTiming {
  id: string;
  /** Temps écoulé à l'arrivée au ravito (min). */
  elapsed: number;
  /** Heures d'arrivée et de départ (min depuis minuit du jour de départ). */
  arrival: number;
  departure: number;
  /** Barrière (même repère), null si aucune. */
  cutoff: number | null;
  /** Barrière − arrivée (min). Négatif = hors délai. */
  margin: number | null;
}

/**
 * Heures de passage aux ravitos (triés par distance).
 * Barrière : première occurrence de l'heure ≥ départ et ≥ barrière précédente
 * (une barrière « avant » l'heure de départ tombe donc le lendemain ; les courses
 * sur plusieurs jours enchaînent les jours).
 */
export function aidSchedule(
  plan: RacePlan,
  aids: readonly AidStation[],
  startTime: string,
): AidTiming[] {
  const start = parseClock(startTime) ?? 0;
  let stops = 0;
  let lastCutoff = start;
  return aids.map((a) => {
    const elapsed = runTimeAt(plan, a.dist) + stops;
    stops += a.stopMin;
    const arrival = start + elapsed;

    let cutoff: number | null = null;
    const clock = a.cutoff === null ? null : parseClock(a.cutoff);
    if (clock !== null) {
      cutoff = clock;
      while (cutoff < lastCutoff) cutoff += 1440;
      lastCutoff = cutoff;
    }

    return {
      id: a.id,
      elapsed,
      arrival,
      departure: arrival + a.stopMin,
      cutoff,
      margin: cutoff === null ? null : cutoff - arrival,
    };
  });
}

/** Heure d'arrivée à la ligne (min depuis minuit du jour de départ). */
export function finishClock(plan: RacePlan, startTime: string): number {
  return (parseClock(startTime) ?? 0) + plan.totalMin;
}
