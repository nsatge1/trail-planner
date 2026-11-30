import { cumulativeDistances } from '../geo/distance';
import { fillMissingElevations } from '../elevation/fill';
import type { Track, TrackPoint, Waypoint } from '../types';

export type GpxErrorCode = 'invalid-xml' | 'not-gpx' | 'no-points';

const MESSAGES: Record<GpxErrorCode, string> = {
  'invalid-xml': "Ce fichier est illisible : ce n'est pas un XML valide.",
  'not-gpx': "Ce fichier n'est pas un GPX.",
  'no-points': 'Ce GPX ne contient aucune trace (ni <trk> ni <rte>).',
};

export class GpxError extends Error {
  constructor(public readonly code: GpxErrorCode) {
    super(MESSAGES[code]);
    this.name = 'GpxError';
  }
}

/** Enfants directs portant ce nom local (insensible au namespace GPX 1.0 / 1.1). */
function children(el: Element, name: string): Element[] {
  return Array.from(el.children).filter((c) => c.localName === name);
}

/** Descendants portant ce nom local. */
function descendants(el: Element, name: string): Element[] {
  return Array.from(el.getElementsByTagName('*')).filter((c) => c.localName === name);
}

function childText(el: Element, name: string): string | null {
  const text = children(el, name)[0]?.textContent?.trim();
  return text ? text : null;
}

function readCoord(el: Element): { lat: number; lon: number } | null {
  const lat = Number.parseFloat(el.getAttribute('lat') ?? '');
  const lon = Number.parseFloat(el.getAttribute('lon') ?? '');
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

function readEle(el: Element): number | null {
  const raw = childText(el, 'ele');
  if (raw === null) return null;
  const v = Number.parseFloat(raw);
  return Number.isFinite(v) ? v : null;
}

/**
 * Lit un fichier GPX. Prend la première source disponible :
 * tous les <trkpt> des <trk> (segments mis bout à bout), sinon les <rtept> des <rte>.
 * Les <wpt> sont renvoyés à part (futurs ravitos).
 */
export function parseGpx(xml: string): Track {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) throw new GpxError('invalid-xml');

  const root = doc.documentElement;
  if (!root || root.localName !== 'gpx') throw new GpxError('not-gpx');

  const trks = children(root, 'trk');
  const rtes = children(root, 'rte');

  let source: Track['source'];
  let pointEls: Element[];
  let name: string | null;

  const trkPts = trks.flatMap((t) => descendants(t, 'trkpt'));
  if (trkPts.length > 0) {
    source = 'trk';
    pointEls = trkPts;
    name = childText(trks[0]!, 'name');
  } else {
    source = 'rte';
    pointEls = rtes.flatMap((r) => children(r, 'rtept'));
    name = rtes[0] ? childText(rtes[0], 'name') : null;
  }

  const raw = pointEls.flatMap((el) => {
    const c = readCoord(el);
    return c ? [{ ...c, ele: readEle(el) }] : [];
  });
  if (raw.length === 0) throw new GpxError('no-points');

  const dists = cumulativeDistances(raw);
  const points: TrackPoint[] = raw.map((p, i) => ({ ...p, dist: dists[i]! }));

  const hasElevation = points.some((p) => p.ele !== null);
  const interpolatedElevations = fillMissingElevations(points);

  const waypoints: Waypoint[] = children(root, 'wpt').flatMap((el) => {
    const c = readCoord(el);
    return c ? [{ ...c, name: childText(el, 'name') ?? 'Point' }] : [];
  });

  const metadata = children(root, 'metadata')[0];
  name ??= metadata ? childText(metadata, 'name') : null;

  return { name, source, points, waypoints, hasElevation, interpolatedElevations };
}
