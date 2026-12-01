/**
 * Sérialisation compacte de la course pour la sauvegarde locale (navigateur).
 * Pur : aucun accès à localStorage ici, seulement texte ↔ objets, avec validation.
 */
import { cumulativeDistances } from './geo/distance';
import { normalizeClock } from './format/time';
import { MAX_COST_FLOOR, MIN_COST_FLOOR } from './time/cost';
import { DEFAULT_PACE_SETTINGS, MAX_FATIGUE, type PaceSettings } from './time/plan';
import type { AidStation, Track } from './types';

/** À incrémenter si le format change : les anciennes sauvegardes sont alors ignorées. */
export const SAVE_VERSION = 1;

interface SavedTrack {
  v: number;
  fileName: string;
  name: string | null;
  source: Track['source'];
  hasElevation: boolean;
  interpolatedElevations: number;
  /** Coordonnées à plat : [lat0, lon0, lat1, lon1, …] (6 décimales ≈ 0,1 m). */
  ll: number[];
  /** Altitudes (0,1 m) ; null si inconnues. */
  ele: (number | null)[];
}

interface SavedAids {
  v: number;
  aids: AidStation[];
}

const round = (x: number, digits: number) => Math.round(x * 10 ** digits) / 10 ** digits;

export function serializeTrack(fileName: string, track: Track): string {
  const saved: SavedTrack = {
    v: SAVE_VERSION,
    fileName,
    name: track.name,
    source: track.source,
    hasElevation: track.hasElevation,
    interpolatedElevations: track.interpolatedElevations,
    ll: track.points.flatMap((p) => [round(p.lat, 6), round(p.lon, 6)]),
    ele: track.points.map((p) => (p.ele === null ? null : round(p.ele, 1))),
  };
  return JSON.stringify(saved);
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Relit une trace sauvegardée. null si absente, corrompue ou d'une autre version. */
export function deserializeTrack(text: string | null): { fileName: string; track: Track } | null {
  if (!text) return null;
  try {
    const s = JSON.parse(text) as Partial<SavedTrack>;
    if (s.v !== SAVE_VERSION || !Array.isArray(s.ll) || !Array.isArray(s.ele)) return null;
    if (s.ll.length !== s.ele.length * 2 || s.ele.length === 0) return null;
    if (!s.ll.every(isNum) || !s.ele.every((e) => e === null || isNum(e))) return null;
    if (s.source !== 'trk' && s.source !== 'rte') return null;

    const ll = s.ll;
    const raw = s.ele.map((ele, i) => ({ lat: ll[2 * i]!, lon: ll[2 * i + 1]!, ele }));
    const dists = cumulativeDistances(raw);
    return {
      fileName: typeof s.fileName === 'string' ? s.fileName : 'course.gpx',
      track: {
        name: typeof s.name === 'string' ? s.name : null,
        source: s.source,
        points: raw.map((p, i) => ({ ...p, dist: dists[i]! })),
        waypoints: [],
        hasElevation: s.hasElevation === true,
        interpolatedElevations: isNum(s.interpolatedElevations) ? s.interpolatedElevations : 0,
      },
    };
  } catch {
    return null;
  }
}

export function serializeAids(aids: readonly AidStation[]): string {
  const saved: SavedAids = { v: SAVE_VERSION, aids: [...aids] };
  return JSON.stringify(saved);
}

function isAid(a: unknown): a is AidStation {
  if (typeof a !== 'object' || a === null) return false;
  const x = a as Record<string, unknown>;
  return (
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    isNum(x.dist) &&
    isNum(x.stopMin) &&
    (x.cutoff === null || (typeof x.cutoff === 'string' && normalizeClock(x.cutoff) !== null)) &&
    (x.source === 'gpx' || x.source === 'manual') &&
    isNum(x.offset)
  );
}

/** Relit les ravitos sauvegardés. Les entrées invalides sont ignorées. */
export function deserializeAids(text: string | null): AidStation[] | null {
  if (!text) return null;
  try {
    const s = JSON.parse(text) as Partial<SavedAids>;
    if (s.v !== SAVE_VERSION || !Array.isArray(s.aids)) return null;
    return s.aids.filter(isAid);
  } catch {
    return null;
  }
}

/** Réglages d'allure : validés champ par champ, les valeurs invalides reprennent leur défaut. */
export function serializeSettings(s: PaceSettings): string {
  return JSON.stringify({ v: SAVE_VERSION, ...s });
}

export function deserializeSettings(text: string | null): PaceSettings | null {
  if (!text) return null;
  try {
    const s = JSON.parse(text) as Partial<PaceSettings> & { v?: number };
    if (s.v !== SAVE_VERSION) return null;
    const d = DEFAULT_PACE_SETTINGS;
    const positive = (x: unknown) => (isNum(x) && x > 0 ? x : null);
    const within = (x: unknown, min: number, max: number, fallback: number) =>
      isNum(x) && x >= min && x <= max ? x : fallback;
    return {
      startTime: (typeof s.startTime === 'string' && normalizeClock(s.startTime)) || d.startTime,
      flatPace: positive(s.flatPace),
      targetMin: positive(s.targetMin),
      costFloor: within(s.costFloor, MIN_COST_FLOOR, MAX_COST_FLOOR, d.costFloor),
      fatigue: within(s.fatigue, 0, MAX_FATIGUE, d.fatigue),
    };
  } catch {
    return null;
  }
}

/** Nom et date de la course (en-tête d'impression). */
export interface RaceInfo {
  name: string;
  /** Date "AAAA-MM-JJ" ; null si non saisie. */
  date: string | null;
}

export function serializeRaceInfo(info: RaceInfo): string {
  return JSON.stringify({ v: SAVE_VERSION, ...info });
}

export function deserializeRaceInfo(text: string | null): RaceInfo | null {
  if (!text) return null;
  try {
    const s = JSON.parse(text) as Partial<RaceInfo> & { v?: number };
    if (s.v !== SAVE_VERSION || typeof s.name !== 'string') return null;
    const date = typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : null;
    return { name: s.name, date };
  } catch {
    return null;
  }
}
