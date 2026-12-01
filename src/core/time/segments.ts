import { DEFAULT_SMOOTHING_WINDOW, smoothElevations } from '../elevation/smooth';
import type { Track } from '../types';

/** Longueur des tronçons du modèle de temps (m). */
export const SEGMENT_LENGTH = 100;

/** Trace découpée en tronçons réguliers, avec leur pente (calculée sur l'altitude lissée). */
export interface Segments {
  /** Bornes des tronçons (m) : 0, 100, 200, …, distance totale. Longueur n + 1. */
  dists: number[];
  /** Pente de chaque tronçon (fraction : 0,10 = 10 %). Longueur n. 0 partout sans altitude. */
  grades: number[];
}

/**
 * Découpe la trace en tronçons de `length` m (le dernier peut être plus court).
 * L'altitude est d'abord lissée (moyenne glissante 200 m, comme pour le D+),
 * puis interpolée aux bornes : la pente ne dépend pas de la densité de points du GPX.
 */
export function buildSegments(track: Track, length = SEGMENT_LENGTH): Segments {
  const pts = track.points;
  const total = pts.at(-1)?.dist ?? 0;

  const dists: number[] = [];
  for (let d = 0; d < total; d += length) dists.push(d);
  dists.push(total);
  if (total === 0) return { dists: [0], grades: [] };

  if (!track.hasElevation) {
    return { dists, grades: new Array<number>(dists.length - 1).fill(0) };
  }

  const smooth = smoothElevations(
    pts.map((p) => ({ ele: p.ele ?? 0, dist: p.dist })),
    DEFAULT_SMOOTHING_WINDOW,
  );

  // Altitude lissée interpolée à chaque borne (les bornes sont croissantes : un seul parcours).
  const eles: number[] = [];
  let j = 0;
  for (const d of dists) {
    while (j < pts.length - 2 && pts[j + 1]!.dist <= d) j++;
    const a = pts[j]!;
    const b = pts[j + 1] ?? a;
    const span = b.dist - a.dist;
    const t = span > 0 ? Math.min(Math.max((d - a.dist) / span, 0), 1) : 0;
    eles.push(smooth[j]! + t * ((smooth[j + 1] ?? smooth[j]!) - smooth[j]!));
  }

  const grades: number[] = [];
  for (let k = 0; k < dists.length - 1; k++) {
    const run = dists[k + 1]! - dists[k]!;
    grades.push(run > 0 ? (eles[k + 1]! - eles[k]!) / run : 0);
  }
  return { dists, grades };
}

/** Pente (fraction) du tronçon qui contient `dist`. */
export function gradeAt(segments: Segments, dist: number): number {
  const n = segments.grades.length;
  if (n === 0) return 0;
  const k = upperIndex(segments.dists, dist);
  return segments.grades[Math.min(Math.max(k, 0), n - 1)]!;
}

/** Index k du tronçon tel que dists[k] ≤ d < dists[k + 1] (recherche dichotomique). */
export function upperIndex(dists: readonly number[], d: number): number {
  let lo = 0;
  let hi = dists.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (dists[mid]! <= d) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
