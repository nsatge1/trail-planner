/** Largeur par défaut de la moyenne glissante (m de distance). Calée sur La Thérèse. */
export const DEFAULT_SMOOTHING_WINDOW = 200;

/**
 * Moyenne glissante de l'altitude sur une fenêtre de distance centrée
 * [d − w/2, d + w/2]. Indépendante de la densité de points du GPX.
 * Les points doivent être triés par distance cumulée croissante. O(n).
 *
 * Sert au D+ (avant l'hystérésis) et aux pentes du modèle de temps.
 */
export function smoothElevations(
  points: ReadonlyArray<{ ele: number; dist: number }>,
  window = DEFAULT_SMOOTHING_WINDOW,
): number[] {
  const n = points.length;
  if (window <= 0) return points.map((p) => p.ele);

  const half = window / 2;
  const out: number[] = new Array(n);
  let lo = 0; // premier index dans la fenêtre
  let hi = 0; // premier index hors fenêtre (à droite)
  let sum = 0;

  for (let i = 0; i < n; i++) {
    const d = points[i]!.dist;
    while (hi < n && points[hi]!.dist <= d + half) sum += points[hi++]!.ele;
    while (points[lo]!.dist < d - half) sum -= points[lo++]!.ele;
    out[i] = sum / (hi - lo);
  }
  return out;
}
