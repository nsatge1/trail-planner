import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeStats } from '../../src/core/elevation/stats';
import { parseGpx } from '../../src/core/gpx/parse';
import { csvCell, csvFileName, planToCsv } from '../../src/core/plan/csv';
import { profilePath } from '../../src/core/plan/profile-svg';
import { buildPlanTable, chunkRows, shortName } from '../../src/core/plan/table';
import { computePlan, DEFAULT_PACE_SETTINGS, type RacePlan } from '../../src/core/time/plan';
import { buildSegments } from '../../src/core/time/segments';
import type { AidStation, Track } from '../../src/core/types';

const therese = parseGpx(readFileSync('tests/fixtures/la_therese.gpx', 'utf8'));
const stats = computeStats(therese);

const aid = (id: string, dist: number, stopMin = 2, cutoff: string | null = null): AidStation => ({
  id,
  name: id,
  dist,
  stopMin,
  cutoff,
  source: 'manual',
  offset: 0,
});

function planFor(track: Track, aids: AidStation[], targetMin: number, gain: number | null) {
  const r = computePlan(
    { segments: buildSegments(track), gain, aids },
    { ...DEFAULT_PACE_SETTINGS, targetMin },
  );
  if (!r.ok) throw new Error(String(r.error));
  return r.plan as RacePlan;
}

describe('tableau du plan', () => {
  const aids = [aid('Eau', 7000, 1), aid('Ravito', 14_676, 3, '09:30')];
  const plan = planFor(therese, aids, 150, stats.gain);
  const rows = buildPlanTable(therese, plan, aids, '08:00');

  it('départ, ravitos, arrivée', () => {
    expect(rows.map((r) => r.kind)).toEqual(['start', 'aid', 'aid', 'finish']);
    expect(rows.map((r) => r.name)).toEqual(['Départ', 'Eau', 'Ravito', 'Arrivée']);
    expect(rows[0]).toMatchObject({ dist: 0, elapsed: 0, arrival: 480, legMin: null, gain: null });
    expect(rows.at(-1)).toMatchObject({ elapsed: 150, arrival: 630 });
  });

  it('les tronçons s’additionnent : temps de course + arrêts = total', () => {
    const legs = rows.reduce((s, r) => s + (r.legMin ?? 0), 0);
    expect(legs + plan.stopsMin).toBeCloseTo(150, 6);
    for (const r of rows.slice(1)) expect(r.legMin).toBeGreaterThan(0);
  });

  it('D+ / D- par tronçon ≈ total des statistiques (à quelques mètres)', () => {
    const gain = rows.reduce((s, r) => s + (r.gain ?? 0), 0);
    const loss = rows.reduce((s, r) => s + (r.loss ?? 0), 0);
    expect(Math.abs(gain - stats.gain!)).toBeLessThan(10);
    expect(Math.abs(loss - stats.loss!)).toBeLessThan(10);
  });

  it('barrière et marge reprises du calcul des passages', () => {
    const r = rows[2]!;
    expect(r.cutoff).toBe(570);
    expect(r.margin).toBeCloseTo(570 - r.arrival, 6);
    expect(r.departure).toBeCloseTo(r.arrival + 3, 6);
  });

  it('sans altitude : D+ / D- inconnus', () => {
    const flat: Track = {
      ...therese,
      hasElevation: false,
      points: therese.points.map((p) => ({ ...p, ele: null })),
    };
    const t = buildPlanTable(flat, planFor(flat, [], 120, null), [], '08:00');
    expect(t.every((r) => r.gain === null && r.loss === null)).toBe(true);
  });
});

describe('export CSV', () => {
  const aids = [aid('Col; "haut"', 10_000, 2, '01:00')];
  const plan = planFor(therese, aids, 600, stats.gain);
  const csv = planToCsv(buildPlanTable(therese, plan, aids, '20:00'));
  const lines = csv.trimEnd().split('\r\n');

  it('en-tête, une ligne par point, séparateur ;', () => {
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(
      'Point;Km;D+ (m);D- (m);Tronçon;Cumul;Heure;Arrêt (min);Repart;Barrière;Marge (min)',
    );
    expect(lines[1]).toBe('Départ;0,00;;;;0:00;20:00;;;;');
    expect(lines[3]).toMatch(/^Arrivée;22,12;\d+;\d+;\d+:\d\d;10:00;06:00 \(J\+1\);;;;$/);
  });

  it('nom échappé, virgule décimale, barrière le lendemain', () => {
    expect(lines[2]).toMatch(/^"Col; ""haut""";10,00;/);
    expect(lines[2]).toContain('01:00 (J+1)');
  });

  it('csvCell et nom de fichier', () => {
    expect(csvCell('simple')).toBe('simple');
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvFileName('La Thérèse 2026')).toBe('plan-la-therese-2026.csv');
    expect(csvFileName('la_therese.gpx')).toBe('plan-la-therese.csv');
    expect(csvFileName('!!!')).toBe('plan-course.csv');
  });
});

describe('impression', () => {
  it('profil SVG : tracé dans la boîte', () => {
    const svg = profilePath(therese, 1000, 100)!;
    const nums = svg.path.match(/-?\d+(\.\d+)?/g)!.map(Number);
    expect(svg.path.startsWith('M0.0 ')).toBe(true);
    expect(Math.max(...nums)).toBeLessThanOrEqual(1000);
    expect(Math.min(...nums)).toBeGreaterThanOrEqual(0);
    expect(svg.maxEle).toBeGreaterThan(svg.minEle);
  });

  it('profil SVG : null sans altitude', () => {
    expect(profilePath({ ...therese, hasElevation: false }, 100, 10)).toBeNull();
  });

  it('bandes de bracelet et noms courts', () => {
    expect(chunkRows([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(shortName('Ravitaillement')).toBe('Ravitaill…');
    expect(shortName('Ravitaillement')).toHaveLength(10);
    expect(shortName('Col')).toBe('Col');
  });
});
