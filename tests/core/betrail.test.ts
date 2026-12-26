import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  adjustTime,
  compareTime,
  deserializeBetrail,
  distanceOptions,
  editionsToLoad,
  indexFor,
  indexPoints,
  parseResults,
  parseSearch,
  parseTrail,
  pickRace,
  resultsUrl,
  serializeBetrail,
  summarizeEdition,
  type BetrailTrail,
} from '../../src/core/betrail/model';
import { formatHms } from '../../src/core/format/time';

// Réponses réelles de l'API Betrail (La Sans Raison 2026), noms remplacés.
const json = (name: string): unknown =>
  JSON.parse(readFileSync(`tests/fixtures/betrail/${name}.json`, 'utf8'));

const trail = parseTrail(json('trail')) as BetrailTrail;
const results = parseResults(json('results'));

describe('Betrail : lecture des réponses', () => {
  it('recherche : courses seules, une par alias, édition la plus récente', () => {
    const hits = parseSearch(json('search'));
    expect(hits.map((h) => h.alias)).toEqual(['la.sans.raison', 'trail.sans.nom']);
    expect(hits[0]).toEqual({
      alias: 'la.sans.raison',
      title: 'LA SANS RAISON',
      place: 'Vélizy',
      lastDate: 1795305600, // millisecondes → secondes
    });
  });

  it('recherche : réponse vide ou inattendue → aucune course', () => {
    expect(parseSearch(null)).toEqual([]);
    expect(parseSearch({ body: 'x' })).toEqual([]);
    expect(parseSearch({ body: [{ close_events: [{ hide: 0 }] }] })).toEqual([]);
  });

  it('course : éditions de la plus récente à la plus ancienne, sans les annulées', () => {
    expect(trail.title).toBe('La Sans Raison');
    expect(trail.editions.map((e) => e.alias)).toEqual(['2027', '2026', '2025']);
    const r2026 = trail.editions[1]!.races;
    expect(r2026.map((r) => [r.alias, r.distanceKm, r.elevation, r.finishers])).toEqual([
      ['10km', 10, 180, 206],
      ['22km', 22, 450, 510],
    ]);
    expect(parseTrail({ body: {} })).toBeNull();
  });

  it('résultats : chrono, place et indice du top 10, total des finishers', () => {
    expect(results.count).toBe(510);
    expect(results.top).toHaveLength(10);
    expect(results.top[0]).toEqual({ position: 1, seconds: 5520, performance: 64.59 }); // indice d4
    expect(parseResults({ body: [{ result_seconds: 0, position: 1 }] }).top).toEqual([]);
  });
});

describe('Betrail : choix et comparaison', () => {
  it('distance la plus proche du GPX', () => {
    const races = trail.editions[1]!.races;
    expect(pickRace(races, 22.1)?.alias).toBe('22km');
    expect(pickRace(races, 12)?.alias).toBe('10km');
    expect(pickRace(races, null)?.alias).toBe('10km');
    expect(pickRace([], 22)).toBeNull();
  });

  it('distances proposées : toutes éditions confondues, la plus longue d’abord', () => {
    expect(distanceOptions(trail)).toEqual([
      { km: 22, label: 'La Sans Raison · 22 km' },
      { km: 10, label: 'La Laise · 10 km' },
    ]);
  });

  it('éditions à charger : sans l’édition à venir (0 finisher), limitées', () => {
    expect(editionsToLoad(trail, 22).map((x) => [x.edition.alias, x.race.id])).toEqual([
      ['2026', 15752883],
      ['2025', 14000002],
    ]);
    expect(editionsToLoad(trail, 22, 1)).toHaveLength(1);
  });

  it('indice d4 : exact sur les chronos du top, interpolé entre deux voisins', () => {
    const pts = indexPoints(results.top);
    for (const r of results.top) expect(indexFor(pts, r.seconds)).toBeCloseTo(r.performance!, 6);
    // 3e (1:32:50 → 63,92) et 4e (1:33:27 → 63,43) : à mi-chemin, la moyenne.
    expect(indexFor(pts, (5570 + 5607) / 2)).toBeCloseTo((63.92 + 63.43) / 2, 6);
    // Ancien indice repris si d4 absent.
    expect(
      parseResults({ body: [{ result_seconds: 100, position: 1, performance: 50 }] }).top[0],
    ).toMatchObject({ performance: 50 });
    // Un seul point : proportionnel. Aucun : null.
    expect(indexFor([[100, 50]], 200)).toBe(25);
    expect(indexFor([], 100)).toBeNull();
  });

  it('indice d4 au-delà du top 10 : vrai classement Ecotrail 35 km 2026', () => {
    // Top 10 réel (chrono, indice d4), comme le renvoie l'API sans compte.
    const top10: [string, number][] = [
      ['2:16:05', 76.66],
      ['2:17:47', 75.65],
      ['2:22:01', 73.25],
      ['2:23:09', 72.63],
      ['2:23:24', 72.5],
      ['2:23:29', 72.45],
      ['2:24:44', 71.79],
      ['2:25:30', 71.39],
      ['2:26:27', 70.89],
      ['2:28:41', 69.65],
    ];
    const sec = (t: string) => t.split(':').reduce((acc, x) => acc * 60 + Number(x), 0);
    const pts = top10.map(([t, p]) => [sec(t), p] as [number, number]);
    // Places 11 à 28, visibles connecté : l'estimation reste à moins de 0,7 point.
    const beyond: [string, number][] = [
      ['2:29:31', 69.11],
      ['2:31:52', 67.63],
      ['2:35:24', 65.51],
      ['2:36:11', 65.06],
      ['2:37:21', 64.46],
      ['2:38:25', 63.98],
      ['2:40:14', 63.19],
    ];
    for (const [t, p] of beyond) expect(Math.abs(indexFor(pts, sec(t))! - p)).toBeLessThan(0.7);
    // Plus rapide que le vainqueur : au-dessus de son indice.
    expect(indexFor(pts, sec('2:10:00'))!).toBeGreaterThan(76.66);
  });

  it('résumé d’édition et comparaison avec le chrono prévu', () => {
    const [{ edition, race }] = editionsToLoad(trail, 22) as [
      ReturnType<typeof editionsToLoad>[number],
    ];
    const s = summarizeEdition(trail.alias, edition, race, results)!;
    expect(s).toMatchObject({
      year: '2026',
      finishers: 510,
      winnerSec: 5520,
      raceName: 'La Sans Raison',
    });
    expect(s.url).toBe('https://www.betrail.run/race/la.sans.raison/2026/22km/results');

    // Même chrono que le 3e : son indice exact. 2 h 34 : +67 %, hors top 10.
    const slow = compareTime(s, 154 * 60);
    expect(slow.gap).toBeCloseTo(0.674, 3);
    expect(slow.rank).toBeNull();
    expect(compareTime(s, 5570).index).toBeCloseTo(63.92, 6);
    expect(slow.index).toBeGreaterThan(0);

    // 1:33:00 : 4e (3 chronos plus rapides).
    expect(compareTime(s, 5580).rank).toBe(4);
    expect(compareTime(s, 5000).rank).toBe(1);

    expect(summarizeEdition(trail.alias, edition, race, { count: 0, top: [] })).toBeNull();
  });

  it('lien Betrail encodé', () => {
    expect(resultsUrl('a b', '2026', '22km')).toBe(
      'https://www.betrail.run/race/a%20b/2026/22km/results',
    );
  });

  it('sauvegarde : aller-retour, et rejet des données abîmées', () => {
    const [{ edition, race }] = editionsToLoad(trail, 22) as [
      ReturnType<typeof editionsToLoad>[number],
    ];
    const saved = {
      trail,
      distanceKm: 22,
      editions: [summarizeEdition(trail.alias, edition, race, results)!],
    };
    expect(deserializeBetrail(serializeBetrail(saved))).toEqual(saved);
    expect(deserializeBetrail(null)).toBeNull();
    expect(deserializeBetrail('{')).toBeNull();
    expect(deserializeBetrail('{"v":99}')).toBeNull();
  });

  it('chrono au format des classements', () => {
    expect(formatHms(5520)).toBe('1:32:00');
    expect(formatHms(9240.4)).toBe('2:34:00');
    expect(formatHms(59)).toBe('0:00:59');
  });
});

describe('Betrail : chrono adapté au parcours de chaque édition', () => {
  const gpx = { distanceKm: 22.1, gain: 399 };

  it('même parcours (écart de km-effort < 3 %) : chrono inchangé', () => {
    // 22 km / 450 m sur Betrail ↔ 22,1 km / 399 m lissés du GPX : 26,5 vs 26,1 km-effort.
    expect(adjustTime(9240, gpx, { distanceKm: 22, gain: 450 })).toEqual({
      seconds: 9240,
      adjusted: false,
    });
  });

  it('parcours différent : temps × km-effort de l’édition ÷ km-effort du GPX', () => {
    // 24 km / 600 m = 30 km-effort ; GPX 26,09 km-effort.
    const t = adjustTime(9240, gpx, { distanceKm: 24, gain: 600 });
    expect(t.adjusted).toBe(true);
    expect(t.seconds).toBeCloseTo((9240 * 30) / 26.09, 6);
    // Plus court : plus rapide.
    expect(adjustTime(9240, gpx, { distanceKm: 10, gain: 180 }).seconds).toBeLessThan(9240);
  });

  it('D+ inconnu d’un côté : distance seule', () => {
    const t = adjustTime(3600, { distanceKm: 20, gain: null }, { distanceKm: 25, gain: 900 });
    expect(t).toEqual({ seconds: 4500, adjusted: true });
  });

  it('distance inconnue : chrono inchangé', () => {
    expect(adjustTime(3600, gpx, { distanceKm: null, gain: 500 }).adjusted).toBe(false);
    expect(adjustTime(3600, { distanceKm: null, gain: null }, gpx).adjusted).toBe(false);
  });
});
