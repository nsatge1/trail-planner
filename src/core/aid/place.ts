import { nearestOnTrack, passesNear } from '../geo/along';
import type { TrackPoint, Waypoint } from '../types';

/** Au-delà de cet écart (m), un waypoint est considéré hors trace. */
export const MAX_AID_OFFSET = 300;

/**
 * Deux passages dont les écarts diffèrent de moins de ça (m) sont jugés aussi
 * proches : on garde le plus tôt (bruit GPS, trace aller/retour de part et d'autre).
 */
const TIE_TOLERANCE = 25;

/** Seuil de distance de course au-delà duquel l'arrêt par défaut passe à 5 min. */
const LONG_RACE = 50_000;

/** Durée d'arrêt par défaut (min) : 2 min sur un trail court, 5 min au-delà de 50 km. */
export function defaultStopMin(totalDist: number): number {
  return totalDist > LONG_RACE ? 5 : 2;
}

export interface PlacedWaypoint {
  name: string;
  /** Position le long de la trace (m). */
  dist: number;
  /** Écart entre le waypoint et la trace (m). */
  offset: number;
  /** false si le waypoint est à plus de MAX_AID_OFFSET de la trace. */
  onTrack: boolean;
}

/** Meilleur passage : le plus proche, le plus tôt en cas de quasi-égalité. */
function bestPass(passes: { dist: number; offset: number }[]) {
  let best = passes[0];
  for (const p of passes) {
    if (best && p.offset < best.offset - TIE_TOLERANCE) best = p;
  }
  return best;
}

/**
 * Place les waypoints du GPX sur la trace, dans leur ordre du fichier, chacun
 * **après le précédent** : gère les boucles et les allers-retours, où un ravito
 * est proche de plusieurs passages.
 *
 * - On cherche les passages à moins de MAX_AID_OFFSET après le ravito précédent.
 * - S'il n'y en a pas (ordre du GPX incohérent), on prend tous les passages.
 * - S'il n'y en a aucun, on prend le point le plus proche et on signale `onTrack: false`.
 *
 * Résultat trié par distance.
 */
export function placeWaypoints(
  points: readonly TrackPoint[],
  waypoints: readonly Waypoint[],
): PlacedWaypoint[] {
  const placed: PlacedWaypoint[] = [];
  let cursor = -Infinity; // distance du ravito précédent

  for (const w of waypoints) {
    const passes = passesNear(points, w.lat, w.lon, MAX_AID_OFFSET);
    const pass = bestPass(passes.filter((p) => p.dist > cursor)) ?? bestPass(passes);

    if (pass) {
      placed.push({ name: w.name, dist: pass.dist, offset: pass.offset, onTrack: true });
      cursor = Math.max(cursor, pass.dist);
    } else {
      const n = nearestOnTrack(points, w.lat, w.lon);
      placed.push({ name: w.name, dist: n.dist, offset: n.offset, onTrack: false });
    }
  }
  return placed.sort((a, b) => a.dist - b.dist);
}

/** Borne une distance saisie à la course : [0, distance totale]. */
export function clampDist(dist: number, totalDist: number): number {
  return Math.min(Math.max(dist, 0), totalDist);
}
