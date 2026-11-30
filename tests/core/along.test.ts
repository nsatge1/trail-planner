import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kmMarkers, nearestOnTrack, pointAtDistance } from '../../src/core/geo/along';
import { cumulativeDistances } from '../../src/core/geo/distance';
import { parseGpx } from '../../src/core/gpx/parse';
import type { TrackPoint } from '../../src/core/types';

/** Ligne droite plein nord, un point tous les 0,001° (~111 m), altitude +10 m par point. */
function straight(n: number): TrackPoint[] {
  const raw = Array.from({ length: n }, (_, i) => ({
    lat: 45 + i * 0.001,
    lon: 6,
    ele: 100 + i * 10,
  }));
  const d = cumulativeDistances(raw);
  return raw.map((p, i) => ({ ...p, dist: d[i]! }));
}

describe('pointAtDistance', () => {
  const pts = straight(3);
  const seg = pts[1]!.dist;

  it('interpole au milieu d’un segment', () => {
    const p = pointAtDistance(pts, seg / 2);
    expect(p.lat).toBeCloseTo(45.0005, 6);
    expect(p.ele).toBeCloseTo(105, 6);
  });

  it('tombe exactement sur un point', () => {
    expect(pointAtDistance(pts, seg)).toMatchObject({ lat: 45.001, ele: 110 });
  });

  it('borne aux extrémités', () => {
    expect(pointAtDistance(pts, -50)).toMatchObject({ lat: 45, dist: 0 });
    expect(pointAtDistance(pts, 1e9)).toMatchObject({ lat: 45.002, dist: pts[2]!.dist });
  });

  it('altitude null si inconnue', () => {
    const noEle = pts.map((p) => ({ ...p, ele: null }));
    expect(pointAtDistance(noEle, seg / 2).ele).toBeNull();
  });
});

describe('kmMarkers', () => {
  it('un repère tous les 5 km, rien près de l’arrivée', () => {
    const pts = straight(100); // ~11 km
    expect(kmMarkers(pts).map((m) => m.km)).toEqual([5, 10]);
  });

  it('pas de repère si l’arrivée est à moins de 500 m', () => {
    // ~10,2 km : le repère 10 serait à ~200 m de l'arrivée.
    const pts = straight(93);
    expect(pts.at(-1)!.dist).toBeGreaterThan(10_000);
    expect(kmMarkers(pts).map((m) => m.km)).toEqual([5]);
  });

  it('La Thérèse (22,1 km) : 5, 10, 15, 20', () => {
    const t = parseGpx(readFileSync('tests/fixtures/la_therese.gpx', 'utf8'));
    expect(kmMarkers(t.points).map((m) => m.km)).toEqual([5, 10, 15, 20]);
  });
});

describe('nearestOnTrack', () => {
  const pts = straight(3);

  it('projette sur le segment', () => {
    // À l'est de la trace, au niveau du milieu du premier segment.
    const n = nearestOnTrack(pts, 45.0005, 6.0005);
    expect(n.dist).toBeCloseTo(pts[1]!.dist / 2, 0);
    expect(n.offset).toBeCloseTo(39.4, 0); // 0,0005° de longitude à 45° N
  });

  it('point sur la trace : écart nul', () => {
    const n = nearestOnTrack(pts, 45.001, 6);
    expect(n.dist).toBeCloseTo(pts[1]!.dist, 3);
    expect(n.offset).toBeCloseTo(0, 6);
  });

  it('au-delà de l’arrivée : se colle à l’arrivée', () => {
    expect(nearestOnTrack(pts, 46, 6).dist).toBe(pts[2]!.dist);
  });

  it('aller-retour avec pointAtDistance', () => {
    const t = parseGpx(readFileSync('tests/fixtures/la_therese.gpx', 'utf8'));
    for (const d of [1234, 8000, 15_500]) {
      const p = pointAtDistance(t.points, d);
      const n = nearestOnTrack(t.points, p.lat, p.lon);
      expect(n.offset).toBeLessThan(1);
      // Boucle : un autre passage peut être aussi proche ; ici les passages sont distincts.
      expect(Math.abs(n.dist - d)).toBeLessThan(5);
    }
  });
});
