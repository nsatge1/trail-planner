/**
 * Tableau du plan : départ, ravitos, arrivée. Pur, sans interface.
 * Temps en minutes ; heures en « minutes depuis minuit du jour de départ ».
 */
import { DEFAULT_HYSTERESIS, gainLoss } from '../elevation/stats';
import { DEFAULT_SMOOTHING_WINDOW, smoothElevations } from '../elevation/smooth';
import { parseClock } from '../format/time';
import { aidSchedule, type RacePlan } from '../time/plan';
import type { AidStation, Track } from '../types';

export interface PlanRow {
  kind: 'start' | 'aid' | 'finish';
  /** id du ravito ; 'start' / 'finish' sinon. */
  id: string;
  name: string;
  dist: number;
  /** D+ / D- depuis la ligne précédente (m). null sans altitude ou au départ. */
  gain: number | null;
  loss: number | null;
  /** Temps de course depuis la ligne précédente, hors arrêts (min). null au départ. */
  legMin: number | null;
  /** Temps écoulé à l'arrivée sur ce point, arrêts précédents compris (min). */
  elapsed: number;
  /** Heure d'arrivée sur ce point. */
  arrival: number;
  stopMin: number;
  /** Heure de départ du point (arrivée + arrêt). */
  departure: number;
  cutoff: number | null;
  margin: number | null;
}

export const START_LABEL = 'Départ';
export const FINISH_LABEL = 'Arrivée';

/**
 * Altitudes lissées (comme pour le D+ total), interpolées en `dist`.
 * Sert à découper le D+ par tronçon avec la même méthode que les statistiques.
 */
function smoothedProfile(track: Track): { dists: number[]; eles: number[] } | null {
  if (!track.hasElevation) return null;
  const pts = track.points.map((p) => ({ ele: p.ele ?? 0, dist: p.dist }));
  return { dists: pts.map((p) => p.dist), eles: smoothElevations(pts, DEFAULT_SMOOTHING_WINDOW) };
}

function eleAt(profile: { dists: number[]; eles: number[] }, d: number): number {
  const { dists, eles } = profile;
  let lo = 0;
  let hi = dists.length - 1;
  if (d <= dists[0]!) return eles[0]!;
  if (d >= dists[hi]!) return eles[hi]!;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (dists[mid]! <= d) lo = mid;
    else hi = mid;
  }
  const span = dists[hi]! - dists[lo]!;
  const t = span > 0 ? (d - dists[lo]!) / span : 0;
  return eles[lo]! + t * (eles[hi]! - eles[lo]!);
}

/** D+ / D- entre deux distances : tranche de l'altitude lissée, puis hystérésis. */
function legGainLoss(
  profile: { dists: number[]; eles: number[] },
  from: number,
  to: number,
): { gain: number; loss: number } {
  const slice = [eleAt(profile, from)];
  for (let i = 0; i < profile.dists.length; i++) {
    const d = profile.dists[i]!;
    if (d > from && d < to) slice.push(profile.eles[i]!);
  }
  slice.push(eleAt(profile, to));
  return gainLoss(slice, DEFAULT_HYSTERESIS);
}

export function buildPlanTable(
  track: Track,
  plan: RacePlan,
  aids: readonly AidStation[],
  startTime: string,
): PlanRow[] {
  const start = parseClock(startTime) ?? 0;
  const total = track.points.at(-1)?.dist ?? 0;
  const profile = smoothedProfile(track);
  const timings = aidSchedule(plan, aids, startTime);

  const rows: PlanRow[] = [
    {
      kind: 'start',
      id: 'start',
      name: START_LABEL,
      dist: 0,
      gain: null,
      loss: null,
      legMin: null,
      elapsed: 0,
      arrival: start,
      stopMin: 0,
      departure: start,
      cutoff: null,
      margin: null,
    },
  ];

  let prev = rows[0]!;
  const push = (row: Omit<PlanRow, 'gain' | 'loss' | 'legMin'>) => {
    const gl = profile ? legGainLoss(profile, prev.dist, row.dist) : null;
    const full: PlanRow = {
      ...row,
      gain: gl?.gain ?? null,
      loss: gl?.loss ?? null,
      legMin: row.arrival - prev.departure,
    };
    rows.push(full);
    prev = full;
  };

  aids.forEach((a, k) => {
    const t = timings[k]!;
    push({
      kind: 'aid',
      id: a.id,
      name: a.name,
      dist: a.dist,
      elapsed: t.elapsed,
      arrival: t.arrival,
      stopMin: a.stopMin,
      departure: t.departure,
      cutoff: t.cutoff,
      margin: t.margin,
    });
  });

  push({
    kind: 'finish',
    id: 'finish',
    name: FINISH_LABEL,
    dist: total,
    elapsed: plan.totalMin,
    arrival: start + plan.totalMin,
    stopMin: 0,
    departure: start + plan.totalMin,
    cutoff: null,
    margin: null,
  });

  return rows;
}

/** Découpe en bandes de bracelet (≤ `perBand` lignes chacune). */
export function chunkRows<T>(rows: readonly T[], perBand: number): T[][] {
  const bands: T[][] = [];
  for (let i = 0; i < rows.length; i += perBand) bands.push(rows.slice(i, i + perBand));
  return bands;
}

/** Nom court (bracelet, profil) : `max` caractères, points de suspension compris. */
export function shortName(name: string, max = 10): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}
