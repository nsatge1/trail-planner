import type { Track, TrackStats } from '../types';
import { DEFAULT_SMOOTHING_WINDOW, smoothElevations } from './smooth';

/**
 * Seuil d'hystérésis par défaut (m).
 * Avec la moyenne glissante de 200 m : La Thérèse donne 399 / 395 m pour 387 m officiels.
 */
export const DEFAULT_HYSTERESIS = 5;

export interface StatsOptions {
  /** Largeur de la moyenne glissante (m). 0 = altitudes brutes. */
  window?: number;
  /** Seuil d'hystérésis (m). 0 = toutes les variations comptent. */
  threshold?: number;
}

/**
 * D+ / D- par hystérésis sur les extrêmes : on suit le sommet (en montée) ou
 * le creux (en descente) courant, et on ne change de sens que lorsque l'altitude
 * s'en éloigne d'au moins `threshold`. Chaque montée compte alors en entier,
 * de son creux à son sommet. Élimine le bruit du GPS / MNT, qui gonfle le D+ brut.
 */
export function gainLoss(
  elevations: readonly number[],
  threshold = DEFAULT_HYSTERESIS,
): { gain: number; loss: number } {
  let gain = 0;
  let loss = 0;
  if (elevations.length === 0) return { gain, loss };

  let dir: -1 | 0 | 1 = 0; // 0 : sens pas encore établi
  let valley = elevations[0]!;
  let peak = elevations[0]!;

  for (const e of elevations) {
    if (dir === 1) {
      if (e > peak) peak = e;
      else if (peak - e >= threshold) {
        gain += peak - valley;
        valley = e;
        dir = -1;
      }
    } else if (dir === -1) {
      if (e < valley) valley = e;
      else if (e - valley >= threshold) {
        loss += peak - valley;
        peak = e;
        dir = 1;
      }
    } else {
      if (e < valley) valley = e;
      if (e > peak) peak = e;
      if (e - valley >= threshold && e === peak) dir = 1;
      else if (peak - e >= threshold && e === valley) dir = -1;
    }
  }

  // Dernière montée / descente en cours.
  if (dir === 1) gain += peak - valley;
  else if (dir === -1) loss += peak - valley;
  return { gain, loss };
}

/**
 * Statistiques de la trace : distance, D+, D-, altitudes min/max.
 * D+/D- : moyenne glissante puis hystérésis. Min/max : altitudes du GPX (non lissées).
 */
export function computeStats(
  track: Track,
  { window = DEFAULT_SMOOTHING_WINDOW, threshold = DEFAULT_HYSTERESIS }: StatsOptions = {},
): TrackStats {
  const distance = track.points.at(-1)?.dist ?? 0;
  const withEle = track.points.flatMap((p) =>
    p.ele === null ? [] : [{ ele: p.ele, dist: p.dist }],
  );

  if (!track.hasElevation || withEle.length === 0) {
    return { distance, gain: null, loss: null, minEle: null, maxEle: null };
  }

  const elevations = withEle.map((p) => p.ele);
  const { gain, loss } = gainLoss(smoothElevations(withEle, window), threshold);
  let minEle = Infinity;
  let maxEle = -Infinity;
  for (const e of elevations) {
    if (e < minEle) minEle = e;
    if (e > maxEle) maxEle = e;
  }
  return { distance, gain, loss, minEle, maxEle };
}
