import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  compareTime,
  deserializeBetrail,
  distanceOptions,
  editionsToLoad,
  indexConstant,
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
    expect(results.top[0]).toEqual({ position: 1, seconds: 5520, performance: 60.15 });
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

  it('indice × chrono ≈ constante sur une course', () => {
    const k = indexConstant(results.top)!;
    expect(k).toBeGreaterThan(331_900);
    expect(k).toBeLessThan(332_100);
    // Chaque ligne du top retombe sur son indice à 0,05 près.
    for (const r of results.top) expect(k / r.seconds).toBeCloseTo(r.performance!, 1);
    expect(indexConstant([{ position: 1, seconds: 100, performance: null }])).toBeNull();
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

    // 2 h 34 : 67 % plus lent que le vainqueur, hors top 10, indice ≈ 36.
    const slow = compareTime(s, 154 * 60);
    expect(slow.gap).toBeCloseTo(0.674, 3);
    expect(slow.rank).toBeNull();
    expect(slow.index).toBeCloseTo(35.9, 1);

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
