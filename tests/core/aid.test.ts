import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clampDist, defaultStopMin, placeWaypoints } from '../../src/core/aid/place';
import { passesNear } from '../../src/core/geo/along';
import { cumulativeDistances } from '../../src/core/geo/distance';
import { parseGpx } from '../../src/core/gpx/parse';
import type { TrackPoint } from '../../src/core/types';

/** Construit une trace à partir de [lat, lon]. */
function track(coords: [number, number][]): TrackPoint[] {
  const raw = coords.map(([lat, lon]) => ({ lat, lon, ele: null }));
  const d = cumulativeDistances(raw);
  return raw.map((p, i) => ({ ...p, dist: d[i]! }));
}

/** Ligne plein nord de n points espacés de 0,001° (~111 m). */
const north = (n: number, from = 0): [number, number][] =>
  Array.from({ length: n }, (_, i) => [45 + (from + i) * 0.001, 6]);

/** Aller-retour : 0 → ~2,2 km plein nord, puis retour au départ par le même chemin. */
const outAndBack = track([...north(21), ...north(20).reverse()]);
const turnaround = outAndBack[20]!.dist;

describe('passesNear', () => {
  it('aller-retour : deux passages au même endroit', () => {
    const passes = passesNear(outAndBack, 45.005, 6, 100);
    expect(passes).toHaveLength(2);
    expect(passes[0]!.dist).toBeCloseTo(outAndBack[5]!.dist, 0);
    expect(passes[1]!.dist).toBeCloseTo(2 * turnaround - outAndBack[5]!.dist, 0);
  });

  it('aucun passage si trop loin', () => {
    expect(passesNear(outAndBack, 45.005, 6.01, 100)).toEqual([]);
  });
});

describe('placeWaypoints', () => {
  it('aller-retour : deux waypoints au même endroit → aller puis retour', () => {
    const wpts = [
      { name: 'Ravito aller', lat: 45.005, lon: 6 },
      { name: 'Ravito retour', lat: 45.005, lon: 6 },
    ];
    const [a, b] = placeWaypoints(outAndBack, wpts);
    expect(a!.name).toBe('Ravito aller');
    expect(a!.dist).toBeLessThan(turnaround);
    expect(b!.name).toBe('Ravito retour');
    expect(b!.dist).toBeGreaterThan(turnaround);
  });

  it('retour légèrement plus proche (bruit GPS) : le premier reste à l’aller', () => {
    // Waypoint décalé de ~8 m : quasi-égalité entre aller et retour.
    const [a] = placeWaypoints(outAndBack, [{ name: 'R', lat: 45.005, lon: 6.0001 }]);
    expect(a!.dist).toBeLessThan(turnaround);
  });

  it('waypoints dans le désordre du GPX : chacun garde son meilleur passage', () => {
    const t = track(north(30));
    const placed = placeWaypoints(t, [
      { name: 'Km 2', lat: 45.02, lon: 6 },
      { name: 'Km 1', lat: 45.01, lon: 6 },
    ]);
    expect(placed.map((p) => p.name)).toEqual(['Km 1', 'Km 2']);
    expect(placed.every((p) => p.onTrack)).toBe(true);
  });

  it('waypoint hors trace : placé au plus proche et signalé', () => {
    const [p] = placeWaypoints(track(north(30)), [{ name: 'Loin', lat: 45.01, lon: 6.01 }]);
    expect(p!.onTrack).toBe(false);
    expect(p!.offset).toBeGreaterThan(700);
    expect(p!.dist).toBeCloseTo(1112, -1);
  });

  it('La Thérèse : le ravito tombe au km 14,7, pas aux passages des km 8,5 et 10,6', () => {
    const t = parseGpx(readFileSync('tests/fixtures/la_therese.gpx', 'utf8'));
    const [ravito] = placeWaypoints(t.points, t.waypoints);
    expect(ravito!.name).toBe('Ravitaillement');
    expect(ravito!.dist / 1000).toBeCloseTo(14.7, 1);
    expect(ravito!.offset).toBeLessThan(5);
  });
});

describe('defaultStopMin / clampDist', () => {
  it('2 min jusqu’à 50 km, 5 min au-delà', () => {
    expect(defaultStopMin(22_120)).toBe(2);
    expect(defaultStopMin(50_000)).toBe(2);
    expect(defaultStopMin(50_001)).toBe(5);
  });

  it('borne une distance à la course', () => {
    expect(clampDist(-5, 1000)).toBe(0);
    expect(clampDist(500, 1000)).toBe(500);
    expect(clampDist(2000, 1000)).toBe(1000);
  });
});
