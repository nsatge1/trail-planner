import type { TrackPoint } from '../types';

export interface PointAt {
  lat: number;
  lon: number;
  ele: number | null;
  /** Distance cumulée (m), bornée à [0, distance totale]. */
  dist: number;
}

/** Index du dernier point dont la distance est ≤ d (recherche dichotomique). */
function indexBefore(points: readonly TrackPoint[], d: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid]!.dist <= d) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Position et altitude interpolées à la distance d (m) le long de la trace. */
export function pointAtDistance(points: readonly TrackPoint[], d: number): PointAt {
  if (points.length === 0) throw new RangeError('Trace vide');
  const total = points.at(-1)!.dist;
  const dist = Math.min(Math.max(d, 0), total);

  const i = indexBefore(points, dist);
  const a = points[i]!;
  const b = points[i + 1];
  if (!b || b.dist === a.dist) return { lat: a.lat, lon: a.lon, ele: a.ele, dist };

  const t = (dist - a.dist) / (b.dist - a.dist);
  const lerp = (x: number, y: number) => x + t * (y - x);
  return {
    lat: lerp(a.lat, b.lat),
    lon: lerp(a.lon, b.lon),
    ele: a.ele === null || b.ele === null ? null : lerp(a.ele, b.ele),
    dist,
  };
}

export interface KmMarker extends PointAt {
  km: number;
}

/**
 * Repères tous les `step` mètres (5 km par défaut).
 * Pas de repère à moins de `minGapToEnd` de l'arrivée (il se confondrait avec elle).
 */
export function kmMarkers(
  points: readonly TrackPoint[],
  step = 5000,
  minGapToEnd = 500,
): KmMarker[] {
  const total = points.at(-1)?.dist ?? 0;
  const out: KmMarker[] = [];
  for (let d = step; d <= total - minGapToEnd; d += step) {
    out.push({ ...pointAtDistance(points, d), km: d / 1000 });
  }
  return out;
}

export interface Nearest {
  /** Distance le long de la trace (m) du point projeté. */
  dist: number;
  /** Écart entre le point donné et la trace (m). */
  offset: number;
}

const M_PER_DEG_LAT = 111_320;

/**
 * Projection du point (lat, lon) sur chaque segment de la trace.
 * Approximation plane locale (équirectangulaire), précise à quelques mètres près
 * à l'échelle d'un segment GPX. Appelle `visit` avec la projection de chaque segment.
 */
function forEachProjection(
  points: readonly TrackPoint[],
  lat: number,
  lon: number,
  visit: (n: Nearest) => void,
): void {
  const kx = M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
  const ky = M_PER_DEG_LAT;
  // Coordonnées locales (m) relatives au point cherché.
  const x = (p: TrackPoint) => (p.lon - lon) * kx;
  const y = (p: TrackPoint) => (p.lat - lat) * ky;

  if (points.length === 1) {
    const p = points[0]!;
    visit({ dist: 0, offset: Math.hypot(x(p), y(p)) });
    return;
  }
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const ax = x(a);
    const ay = y(a);
    const dx = x(b) - ax;
    const dy = y(b) - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2));
    visit({ dist: a.dist + t * (b.dist - a.dist), offset: Math.hypot(ax + t * dx, ay + t * dy) });
  }
}

/** Point de la trace le plus proche (segments compris). */
export function nearestOnTrack(points: readonly TrackPoint[], lat: number, lon: number): Nearest {
  if (points.length === 0) throw new RangeError('Trace vide');
  let best: Nearest = { dist: 0, offset: Infinity };
  forEachProjection(points, lat, lon, (n) => {
    if (n.offset < best.offset) best = n;
  });
  return best;
}

/**
 * Passages de la trace à moins de `radius` mètres du point : un passage est une suite
 * continue de segments dans le rayon ; on renvoie le point le plus proche de chacun.
 * Une boucle ou un aller-retour donne plusieurs passages, triés par distance.
 */
export function passesNear(
  points: readonly TrackPoint[],
  lat: number,
  lon: number,
  radius: number,
): Nearest[] {
  const passes: Nearest[] = [];
  let current: Nearest | null = null;
  forEachProjection(points, lat, lon, (n) => {
    if (n.offset <= radius) {
      if (!current || n.offset < current.offset) current = n;
    } else if (current) {
      passes.push(current);
      current = null;
    }
  });
  if (current) passes.push(current);
  return passes;
}
