/** Rayon terrestre moyen (m), WGS84. */
const EARTH_RADIUS = 6_371_008.8;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Distance orthodromique entre deux points (m), formule de haversine. */
export function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distances cumulées (m) le long d'une suite de points. Le premier vaut 0. */
export function cumulativeDistances(points: ReadonlyArray<{ lat: number; lon: number }>): number[] {
  const out: number[] = [];
  let total = 0;
  points.forEach((p, i) => {
    if (i > 0) {
      const prev = points[i - 1]!;
      total += haversine(prev.lat, prev.lon, p.lat, p.lon);
    }
    out.push(total);
  });
  return out;
}
