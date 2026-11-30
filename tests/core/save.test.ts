import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeStats } from '../../src/core/elevation/stats';
import { parseGpx } from '../../src/core/gpx/parse';
import {
  deserializeAids,
  deserializeTrack,
  serializeAids,
  serializeTrack,
} from '../../src/core/save';
import type { AidStation } from '../../src/core/types';

const track = parseGpx(readFileSync('tests/fixtures/la_therese.gpx', 'utf8'));

describe('trace sauvegardée', () => {
  it('aller-retour : mêmes points et mêmes stats', () => {
    const back = deserializeTrack(serializeTrack('la_therese.gpx', track))!;
    expect(back.fileName).toBe('la_therese.gpx');
    expect(back.track.name).toBe(track.name);
    expect(back.track.points).toHaveLength(track.points.length);
    expect(back.track.points.at(-1)!.dist).toBeCloseTo(track.points.at(-1)!.dist, 0);
    expect(computeStats(back.track)).toEqual(computeStats(track));
  });

  it('reste compacte (< 30 octets par point)', () => {
    expect(serializeTrack('x.gpx', track).length / track.points.length).toBeLessThan(30);
  });

  it('trace sans altitude', () => {
    const noEle = {
      ...track,
      hasElevation: false,
      points: track.points.map((p) => ({ ...p, ele: null })),
    };
    const back = deserializeTrack(serializeTrack('x.gpx', noEle))!;
    expect(back.track.hasElevation).toBe(false);
    expect(back.track.points.every((p) => p.ele === null)).toBe(true);
  });

  it.each([
    ['vide', null],
    ['pas du JSON', '{oups'],
    ['autre version', JSON.stringify({ v: 999, ll: [1, 2], ele: [3] })],
    ['tableaux incohérents', JSON.stringify({ v: 1, source: 'trk', ll: [1, 2, 3], ele: [3] })],
    ['valeurs non numériques', JSON.stringify({ v: 1, source: 'trk', ll: ['a', 2], ele: [3] })],
  ])('ignore une sauvegarde invalide : %s', (_, text) => {
    expect(deserializeTrack(text)).toBeNull();
  });
});

describe('ravitos sauvegardés', () => {
  const aids: AidStation[] = [
    {
      id: 'a',
      name: 'Ravito 1',
      dist: 14_676,
      stopMin: 2,
      cutoff: '11:30',
      source: 'gpx',
      offset: 0,
    },
    { id: 'b', name: 'Eau', dist: 5000, stopMin: 0, cutoff: null, source: 'manual', offset: 0 },
  ];

  it('aller-retour', () => {
    expect(deserializeAids(serializeAids(aids))).toEqual(aids);
  });

  it('ignore les entrées invalides et garde les bonnes', () => {
    const text = JSON.stringify({
      v: 1,
      aids: [aids[0], { id: 'x', name: 3 }, { ...aids[1], cutoff: '25:00' }],
    });
    expect(deserializeAids(text)).toEqual([aids[0]]);
  });

  it('null si absent ou corrompu', () => {
    expect(deserializeAids(null)).toBeNull();
    expect(deserializeAids('nope')).toBeNull();
  });
});
