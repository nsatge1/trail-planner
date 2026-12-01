import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeStats } from '../../src/core/elevation/stats';
import {
  formatClock,
  formatSignedDuration,
  parseClock,
  parseDuration,
} from '../../src/core/format/time';
import { parseGpx } from '../../src/core/gpx/parse';
import { FLAT_COST, minetti, segmentCost } from '../../src/core/time/cost';
import { effortKm, estimateMinutes } from '../../src/core/time/estimate';
import {
  aidSchedule,
  computePlan,
  DEFAULT_PACE_SETTINGS,
  elapsedAt,
  finishClock,
  marginLevel,
  runTimeAt,
  type PaceSettings,
  type RacePlan,
} from '../../src/core/time/plan';
import { buildSegments, gradeAt, type Segments } from '../../src/core/time/segments';
import type { AidStation, Track } from '../../src/core/types';

const therese = parseGpx(readFileSync('tests/fixtures/la_therese.gpx', 'utf8'));

/** Trace synthétique en ligne droite vers le nord, altitude donnée par fonction de la distance. */
function synthTrack(totalM: number, ele: ((d: number) => number) | null, step = 10): Track {
  const points = [];
  for (let d = 0; d <= totalM; d += step) {
    points.push({ lat: 45 + d / 111_195, lon: 6, ele: ele ? ele(d) : null, dist: d });
  }
  return {
    name: null,
    source: 'trk',
    points,
    waypoints: [],
    hasElevation: ele !== null,
    interpolatedElevations: 0,
  };
}

const aid = (id: string, dist: number, stopMin = 0, cutoff: string | null = null): AidStation => ({
  id,
  name: id,
  dist,
  stopMin,
  cutoff,
  source: 'manual',
  offset: 0,
});

const settings = (patch: Partial<PaceSettings>): PaceSettings => ({
  ...DEFAULT_PACE_SETTINGS,
  ...patch,
});

function planOf(segments: Segments, s: Partial<PaceSettings>, aids: AidStation[] = [], gain = 0) {
  const r = computePlan({ segments, gain, aids }, settings(s));
  if (!r.ok) throw new Error(`plan attendu : ${r.error}`);
  return r.plan;
}

describe('temps estimé (km-effort)', () => {
  it('42 km, 2000 D+, 6:00/km → 6 h 06', () => {
    expect(effortKm(42_000, 2000)).toBe(62);
    expect(estimateMinutes(42_000, 2000, 6)).toBeCloseTo(365.8, 6);
  });

  it('sans altitude : la distance seule', () => {
    expect(estimateMinutes(10_000, null, 5.1)).toBeCloseTo(50, 6);
  });

  it('refuse une allure trop rapide pour l’ajustement', () => {
    expect(() => estimateMinutes(10_000, 0, 0.1)).toThrow(RangeError);
  });
});

describe('coût Minetti', () => {
  it('C(0) = 3,6 et minimum vers −20 %', () => {
    expect(FLAT_COST).toBeCloseTo(3.6, 9);
    const at = (g: number) => minetti(g);
    expect(at(-0.2)).toBeLessThan(at(-0.15));
    expect(at(-0.2)).toBeLessThan(at(-0.25));
    expect(at(-0.2) / FLAT_COST).toBeCloseTo(0.47, 1);
  });

  it('pente bornée à ±45 %', () => {
    expect(minetti(0.8)).toBe(minetti(0.45));
    expect(minetti(-0.8)).toBe(minetti(-0.45));
  });

  it('plancher : une descente coûte au moins 75 % du plat par défaut', () => {
    expect(segmentCost(-0.2)).toBeCloseTo(0.75 * 3.6, 9);
    expect(segmentCost(-0.2, 0.5)).toBeCloseTo(minetti(-0.2), 9); // plancher sous Minetti : sans effet
    expect(segmentCost(0.1)).toBe(minetti(0.1));
  });
});

describe('tronçons de 100 m', () => {
  it('bornes régulières, dernier tronçon plus court', () => {
    const s = buildSegments(synthTrack(1050, (d) => d * 0.1));
    expect(s.dists).toHaveLength(12);
    expect(s.dists.slice(0, 3)).toEqual([0, 100, 200]);
    expect(s.dists.at(-1)).toBe(1050);
    expect(s.grades).toHaveLength(11);
  });

  it('pente calculée sur l’altitude lissée', () => {
    const s = buildSegments(synthTrack(2000, (d) => d * 0.1));
    // Au milieu, loin des bords où la moyenne glissante est tronquée : 10 %.
    expect(gradeAt(s, 1000)).toBeCloseTo(0.1, 6);
  });

  it('sans altitude : pente nulle partout', () => {
    const s = buildSegments(synthTrack(1000, null));
    expect(s.grades.every((g) => g === 0)).toBe(true);
  });

  it('La Thérèse : ~222 tronçons', () => {
    const s = buildSegments(therese);
    expect(s.grades).toHaveLength(Math.ceil(therese.points.at(-1)!.dist / 100));
  });
});

describe('répartition du temps', () => {
  const flat = buildSegments(synthTrack(10_000, null));

  it('le temps cible fixe le plan ; l’estimation reste affichée', () => {
    const p = planOf(flat, { targetMin: 60, flatPace: 6 });
    expect(p.basis).toBe('target');
    expect(p.totalMin).toBe(60);
    expect(p.estimateMin).toBeCloseTo(59, 6); // 10 × 5,90
  });

  it('sans cible : l’estimation fixe le plan', () => {
    const p = planOf(flat, { flatPace: 6 });
    expect(p.basis).toBe('estimate');
    expect(p.totalMin).toBeCloseTo(59, 6);
  });

  it('rien de saisi : pas de plan, pas d’erreur', () => {
    expect(computePlan({ segments: flat, gain: 0, aids: [] }, DEFAULT_PACE_SETTINGS)).toEqual({
      ok: false,
      error: null,
    });
  });

  it('les arrêts sont retirés du temps de course', () => {
    const p = planOf(flat, { targetMin: 60 }, [aid('a', 5000, 4), aid('b', 8000, 6)]);
    expect(p.stopsMin).toBe(10);
    expect(p.runMin).toBe(50);
    expect(runTimeAt(p, 10_000)).toBe(50);
  });

  it('erreur si les arrêts mangent tout le temps', () => {
    const r = computePlan(
      { segments: flat, gain: 0, aids: [aid('a', 5000, 90)] },
      settings({ targetMin: 60 }),
    );
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain('90 min');
  });

  it('course plate : temps proportionnel à la distance', () => {
    const p = planOf(flat, { targetMin: 60 });
    expect(runTimeAt(p, 2500)).toBeCloseTo(15, 6);
    expect(runTimeAt(p, 7350)).toBeCloseTo(44.1, 6);
  });

  it('la montée coûte plus que la descente, plancher compris', () => {
    // 2 km de montée à 10 % puis 2 km de descente à 10 %.
    const t = synthTrack(4000, (d) => (d <= 2000 ? d * 0.1 : 400 - d * 0.1));
    const p = planOf(buildSegments(t), { targetMin: 40 });
    const up = runTimeAt(p, 1500) - runTimeAt(p, 500);
    const down = runTimeAt(p, 3500) - runTimeAt(p, 2500);
    expect(up / down).toBeCloseTo(minetti(0.1) / segmentCost(-0.1), 2);
  });

  it('plancher plus bas : descentes plus rapides', () => {
    const t = synthTrack(4000, (d) => (d <= 2000 ? d * 0.2 : 800 - d * 0.2));
    const segs = buildSegments(t);
    const down = (p: RacePlan) => runTimeAt(p, 3500) - runTimeAt(p, 2500);
    const strict = planOf(segs, { targetMin: 60, costFloor: 1 });
    const loose = planOf(segs, { targetMin: 60, costFloor: 0.5 });
    expect(down(loose)).toBeLessThan(down(strict));
  });

  it('fatigue : deuxième moitié plus lente, même total', () => {
    const p = planOf(flat, { targetMin: 60, fatigue: 0.1 });
    const first = runTimeAt(p, 5000);
    expect(first).toBeLessThan(30);
    expect(60 - first).toBeGreaterThan(30);
    expect(runTimeAt(p, 10_000)).toBe(60);
    // Ratio allure fin / début ≈ 1,1.
    const pace = (d: number) => runTimeAt(p, d + 100) - runTimeAt(p, d);
    expect(pace(9900) / pace(0)).toBeCloseTo(1.1, 2);
  });

  it('La Thérèse à 6:00/km : temps croissant, total = estimation', () => {
    const stats = computeStats(therese);
    const segs = buildSegments(therese);
    const r = computePlan(
      { segments: segs, gain: stats.gain, aids: [] },
      settings({ flatPace: 6 }),
    );
    expect(r.ok).toBe(true);
    const p = (r as { ok: true; plan: RacePlan }).plan;
    expect(p.totalMin).toBeCloseTo((22.118 + stats.gain! / 100) * 5.9, 0);
    expect(p.times.every((t, k) => k === 0 || t > p.times[k - 1]!)).toBe(true);
  });
});

describe('heures de passage et barrières', () => {
  const flat = buildSegments(synthTrack(20_000, null));

  it('arrivée, départ et arrêts cumulés', () => {
    const aids = [aid('a', 5000, 2), aid('b', 10_000, 5)];
    const p = planOf(flat, { targetMin: 127 }, aids); // 120 min de course
    const [a, b] = aidSchedule(p, aids, '08:00');
    expect(a!.arrival).toBeCloseTo(8 * 60 + 30, 6);
    expect(a!.departure).toBeCloseTo(8 * 60 + 32, 6);
    expect(b!.arrival).toBeCloseTo(8 * 60 + 62, 6); // 60 min de course + 2 min d'arrêt
    expect(elapsedAt(p, aids, 10_000)).toBeCloseTo(62, 6);
    expect(elapsedAt(p, aids, 20_000)).toBeCloseTo(127, 6);
    expect(finishClock(p, '08:00')).toBe(8 * 60 + 127);
  });

  it('marge = barrière − arrivée', () => {
    const aids = [aid('a', 10_000, 0, '09:15')];
    const p = planOf(flat, { targetMin: 120 }, aids);
    const [a] = aidSchedule(p, aids, '08:00'); // arrivée 09:00
    expect(a!.margin).toBeCloseTo(15, 6);
    expect(marginLevel(a!.margin!)).toBe('tight');
    expect(marginLevel(45)).toBe('ok');
    expect(marginLevel(-1)).toBe('late');
  });

  it('barrière avant l’heure de départ → lendemain', () => {
    const aids = [aid('a', 10_000, 0, '01:00')];
    const p = planOf(flat, { targetMin: 600 }, aids);
    const [a] = aidSchedule(p, aids, '20:00'); // arrivée 01:00 le lendemain
    expect(a!.cutoff).toBe(24 * 60 + 60);
    expect(a!.margin).toBeCloseTo(0, 6);
  });

  it('course sur plusieurs jours : chaque barrière après la précédente', () => {
    const aids = [
      aid('a', 5000, 0, '22:00'),
      aid('b', 10_000, 0, '06:00'),
      aid('c', 15_000, 0, '20:00'),
    ];
    const p = planOf(flat, { targetMin: 2400 }, aids);
    const cutoffs = aidSchedule(p, aids, '18:00').map((t) => t.cutoff);
    expect(cutoffs).toEqual([22 * 60, 30 * 60, 44 * 60]);
  });

  it('sans barrière : marge null', () => {
    const aids = [aid('a', 5000)];
    const [a] = aidSchedule(planOf(flat, { targetMin: 60 }, aids), aids, '08:00');
    expect(a!.cutoff).toBeNull();
    expect(a!.margin).toBeNull();
  });
});

describe('formats horaires', () => {
  it('parseClock / formatClock', () => {
    expect(parseClock('08:30')).toBe(510);
    expect(parseClock('8h')).toBe(480);
    expect(parseClock('25:00')).toBeNull();
    expect(formatClock(510.4)).toEqual({ time: '08:30', day: 0 });
    expect(formatClock(1530)).toEqual({ time: '01:30', day: 1 });
    expect(formatClock(1439.6)).toEqual({ time: '00:00', day: 1 });
  });

  it.each([
    ['4:30', 270],
    ['4h30', 270],
    ['4 h 30', 270],
    ['4h', 240],
    ['4', 240],
    ['2,5', 150],
    ['12:30:30', 750.5],
    ['36h', 2160],
  ])('parseDuration(%s) = %d', (input, minutes) => {
    expect(parseDuration(input)).toBeCloseTo(minutes, 6);
  });

  it.each(['', 'abc', '4:75', '0', '0:00', '-2'])('parseDuration refuse %j', (input) => {
    expect(parseDuration(input)).toBeNull();
  });

  it('formatSignedDuration', () => {
    expect(formatSignedDuration(12.2)).toBe('+12 min');
    expect(formatSignedDuration(-65)).toBe('−1 h 05');
    expect(formatSignedDuration(0.3)).toBe('0 min');
  });
});
