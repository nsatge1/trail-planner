import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeStats, gainLoss } from '../../src/core/elevation/stats';
import { smoothElevations } from '../../src/core/elevation/smooth';
import { parseGpx } from '../../src/core/gpx/parse';
import type { Track } from '../../src/core/types';

const track = (eles: (number | null)[]): Track => ({
  name: null,
  source: 'trk',
  points: eles.map((ele, i) => ({ lat: 45, lon: 6, ele, dist: i * 100 })),
  waypoints: [],
  hasElevation: eles.some((e) => e !== null),
  interpolatedElevations: 0,
});

describe('gainLoss (hystérésis)', () => {
  it('compte une montée franche puis une descente', () => {
    expect(gainLoss([100, 150, 200, 120], 5)).toEqual({ gain: 100, loss: 80 });
  });

  it('ignore le bruit sous le seuil', () => {
    // Le D+ brut ferait 4 × 3 = 12 m, alors qu'on est sur le plat.
    expect(gainLoss([100, 103, 100, 103, 100, 103, 100, 103, 100], 5)).toEqual({
      gain: 0,
      loss: 0,
    });
  });

  it('compte une montée régulière en entier, du creux au sommet', () => {
    expect(gainLoss([100, 102, 104, 106, 108, 110], 5)).toEqual({ gain: 10, loss: 0 });
  });

  it('ignore un petit replat dans une montée', () => {
    // 100 → 130, petit creux de 3 m (sous le seuil), puis 150.
    expect(gainLoss([100, 130, 127, 150], 5)).toEqual({ gain: 50, loss: 0 });
  });

  it('enchaîne montée, descente, montée', () => {
    expect(gainLoss([100, 120, 90, 140], 5)).toEqual({ gain: 70, loss: 30 });
  });

  it('seuil 0 = D+ brut', () => {
    expect(gainLoss([100, 103, 100, 103], 0)).toEqual({ gain: 6, loss: 3 });
  });

  it('liste vide', () => {
    expect(gainLoss([])).toEqual({ gain: 0, loss: 0 });
  });
});

describe('smoothElevations', () => {
  const pts = (eles: number[], step = 50) => eles.map((ele, i) => ({ ele, dist: i * step }));

  it('fenêtre 0 = altitudes inchangées', () => {
    expect(smoothElevations(pts([1, 5, 2]), 0)).toEqual([1, 5, 2]);
  });

  it('conserve une pente régulière (hors bords)', () => {
    const slope = Array.from({ length: 21 }, (_, i) => 100 + i * 5); // 10 %
    const s = smoothElevations(pts(slope), 200);
    for (let i = 2; i <= 18; i++) expect(s[i]).toBeCloseTo(slope[i]!, 6);
  });

  it('écrase un pic isolé', () => {
    const s = smoothElevations(pts([100, 100, 100, 120, 100, 100, 100]), 200);
    expect(s[3]).toBeCloseTo(104, 6); // (4 × 100 + 120) / 5
  });

  it('se base sur la distance, pas sur le nombre de points', () => {
    // Points serrés au début, espacés ensuite : la fenêtre de 100 m ne prend que les voisins proches.
    const p = [
      { ele: 0, dist: 0 },
      { ele: 10, dist: 10 },
      { ele: 20, dist: 20 },
      { ele: 1000, dist: 500 },
    ];
    expect(smoothElevations(p, 100)[1]).toBeCloseTo(10, 6);
    expect(smoothElevations(p, 100)[3]).toBe(1000);
  });
});

describe('computeStats', () => {
  it('distance, D+, D-, min, max (sans moyenne glissante)', () => {
    expect(computeStats(track([100, 150, 200, 120]), { window: 0 })).toEqual({
      distance: 300,
      gain: 100,
      loss: 80,
      minEle: 100,
      maxEle: 200,
    });
  });

  it('sans altitude : pas de D+ inventé', () => {
    expect(computeStats(track([null, null, null]))).toEqual({
      distance: 200,
      gain: null,
      loss: null,
      minEle: null,
      maxEle: null,
    });
  });
});

describe('La Thérèse : comparaison au D+ officiel', () => {
  const OFFICIAL = { distanceKm: 22.12, gain: 387, loss: 387 };
  const TOLERANCE = 0.05;
  const stats = computeStats(parseGpx(readFileSync('tests/fixtures/la_therese.gpx', 'utf8')));

  it(`D+ à ±${TOLERANCE * 100} % de ${OFFICIAL.gain} m`, () => {
    expect(Math.abs(stats.gain! - OFFICIAL.gain) / OFFICIAL.gain).toBeLessThan(TOLERANCE);
  });

  it(`D- à ±${TOLERANCE * 100} % de ${OFFICIAL.loss} m`, () => {
    expect(Math.abs(stats.loss! - OFFICIAL.loss) / OFFICIAL.loss).toBeLessThan(TOLERANCE);
  });

  it('altitudes min / max', () => {
    expect(stats.minEle).toBe(109);
    expect(stats.maxEle).toBe(187);
  });

  it.each([
    ['D+ brut', { window: 0, threshold: 0 }],
    ['hystérésis 5 m seule', { window: 0, threshold: 5 }],
  ])('%s : hors tolérance (justifie la moyenne glissante)', (_, opts) => {
    const s = computeStats(parseGpx(readFileSync('tests/fixtures/la_therese.gpx', 'utf8')), opts);
    expect(Math.abs(s.gain! - OFFICIAL.gain) / OFFICIAL.gain).toBeGreaterThan(TOLERANCE);
  });
});
