/**
 * Complète les altitudes manquantes par interpolation linéaire sur la distance.
 * Les trous en début/fin prennent l'altitude connue la plus proche.
 * Si aucune altitude n'est connue, rien n'est inventé : tout reste null.
 *
 * @returns le nombre de points complétés.
 */
export function fillMissingElevations(points: { ele: number | null; dist: number }[]): number {
  const known = points.flatMap((p, i) => (p.ele === null ? [] : [i]));
  if (known.length === 0 || known.length === points.length) return 0;

  let filled = 0;
  let k = 0; // index dans known du prochain point connu
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    while (k < known.length && known[k]! < i) k++;
    if (p.ele !== null) continue;

    const nextIdx = known[k];
    const prevIdx = k > 0 ? known[k - 1] : undefined;
    const next = nextIdx === undefined ? undefined : points[nextIdx]!;
    const prev = prevIdx === undefined ? undefined : points[prevIdx]!;

    if (prev && next) {
      const span = next.dist - prev.dist;
      const t = span > 0 ? (p.dist - prev.dist) / span : 0;
      p.ele = prev.ele! + t * (next.ele! - prev.ele!);
    } else {
      p.ele = (prev ?? next)!.ele;
    }
    filled++;
  }
  return filled;
}
