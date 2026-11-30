import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GpxError, parseGpx } from '../../src/core/gpx/parse';
import { haversine } from '../../src/core/geo/distance';

const gpx = (body: string, ns = 'http://www.topografix.com/GPX/1/1') =>
  `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="test" xmlns="${ns}">${body}</gpx>`;

const pt = (tag: string, lat: number, lon: number, ele?: number | string) =>
  `<${tag} lat="${lat}" lon="${lon}">${ele === undefined ? '' : `<ele>${ele}</ele>`}</${tag}>`;

describe('haversine', () => {
  it('1° de latitude ≈ 111,2 km', () => {
    expect(haversine(45, 6, 46, 6)).toBeCloseTo(111_195, -1);
  });

  it('vaut 0 pour un même point', () => {
    expect(haversine(45.1, 6.2, 45.1, 6.2)).toBe(0);
  });
});

describe('parseGpx', () => {
  it('lit un <trk> avec altitudes et distances cumulées', () => {
    const t = parseGpx(
      gpx(
        `<trk><name>Test</name><trkseg>${pt('trkpt', 45, 6, 100)}${pt('trkpt', 45.001, 6, 110)}${pt('trkpt', 45.002, 6, 105)}</trkseg></trk>`,
      ),
    );
    expect(t.name).toBe('Test');
    expect(t.source).toBe('trk');
    expect(t.points).toHaveLength(3);
    expect(t.points.map((p) => p.ele)).toEqual([100, 110, 105]);
    expect(t.points[0]!.dist).toBe(0);
    expect(t.points[2]!.dist).toBeCloseTo(222.4, 0);
    expect(t.hasElevation).toBe(true);
  });

  it('met bout à bout plusieurs <trkseg>', () => {
    const t = parseGpx(
      gpx(
        `<trk><trkseg>${pt('trkpt', 45, 6, 1)}</trkseg><trkseg>${pt('trkpt', 45.001, 6, 2)}</trkseg></trk>`,
      ),
    );
    expect(t.points).toHaveLength(2);
    expect(t.points[1]!.dist).toBeGreaterThan(100);
  });

  it('lit un <rte> quand il n’y a pas de <trk>', () => {
    const t = parseGpx(
      gpx(`<rte><name>Route</name>${pt('rtept', 45, 6, 10)}${pt('rtept', 45.001, 6, 20)}</rte>`),
    );
    expect(t.source).toBe('rte');
    expect(t.name).toBe('Route');
    expect(t.points).toHaveLength(2);
  });

  it('accepte le namespace GPX 1.0', () => {
    const t = parseGpx(
      gpx(
        `<trk><trkseg>${pt('trkpt', 45, 6, 1)}</trkseg></trk>`,
        'http://www.topografix.com/GPX/1/0',
      ),
    );
    expect(t.points).toHaveLength(1);
  });

  it('sans altitude : hasElevation false, aucune altitude inventée', () => {
    const t = parseGpx(
      gpx(`<trk><trkseg>${pt('trkpt', 45, 6)}${pt('trkpt', 45.001, 6)}</trkseg></trk>`),
    );
    expect(t.hasElevation).toBe(false);
    expect(t.points.every((p) => p.ele === null)).toBe(true);
    expect(t.interpolatedElevations).toBe(0);
  });

  it('altitudes partielles : interpolation sur la distance, bords recopiés', () => {
    const t = parseGpx(
      gpx(
        `<trk><trkseg>${pt('trkpt', 45, 6)}${pt('trkpt', 45.001, 6, 100)}${pt('trkpt', 45.002, 6, '')}${pt('trkpt', 45.003, 6, 120)}${pt('trkpt', 45.004, 6, 'abc')}</trkseg></trk>`,
      ),
    );
    expect(t.hasElevation).toBe(true);
    expect(t.interpolatedElevations).toBe(3);
    const ele = t.points.map((p) => p.ele!);
    expect(ele[0]).toBe(100);
    expect(ele[2]).toBeCloseTo(110, 5);
    expect(ele[4]).toBe(120);
  });

  it('lit les <wpt> à part et ignore les coordonnées invalides', () => {
    const t = parseGpx(
      gpx(
        `<wpt lat="45.0005" lon="6"><name><![CDATA[Ravito 1]]></name></wpt><wpt lat="x" lon="6"/>` +
          `<trk><trkseg>${pt('trkpt', 45, 6, 1)}<trkpt lat="999" lon="6"/>${pt('trkpt', 45.001, 6, 2)}</trkseg></trk>`,
      ),
    );
    expect(t.waypoints).toEqual([{ name: 'Ravito 1', lat: 45.0005, lon: 6 }]);
    expect(t.points).toHaveLength(2);
  });

  it.each([
    ['XML invalide', '<gpx><trk>', 'invalid-xml'],
    ['pas un GPX', '<?xml version="1.0"?><kml></kml>', 'not-gpx'],
    ['GPX vide', gpx(''), 'no-points'],
  ])('erreur claire : %s', (_, xml, code) => {
    expect(() => parseGpx(xml)).toThrow(GpxError);
    try {
      parseGpx(xml);
    } catch (e) {
      expect((e as GpxError).code).toBe(code);
      expect((e as GpxError).message).toMatch(/\S/);
    }
  });
});

describe('fixture la_therese.gpx', () => {
  const t = parseGpx(readFileSync('tests/fixtures/la_therese.gpx', 'utf8'));

  it('lit la trace Openrunner et son ravito', () => {
    expect(t.source).toBe('trk');
    expect(t.points).toHaveLength(582);
    expect(t.hasElevation).toBe(true);
    expect(t.waypoints.map((w) => w.name)).toEqual(['Ravitaillement']);
  });

  it('distance ≈ 22,12 km officiels (±1 %)', () => {
    const km = t.points.at(-1)!.dist / 1000;
    expect(Math.abs(km - 22.12) / 22.12).toBeLessThan(0.01);
  });
});
