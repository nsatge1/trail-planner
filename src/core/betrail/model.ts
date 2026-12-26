/**
 * Betrail : lecture des réponses de l'API (non officielle) et comparaison avec le chrono prévu.
 * Pur : aucun appel réseau ici (voir api.ts), seulement JSON → objets et calculs.
 * Seuls les chronos et indices sont gardés, jamais les noms des coureurs.
 */
import { effortKm } from '../time/estimate';

export const BETRAIL_SITE = 'https://www.betrail.run';

/** Éditions comparées au plus (une requête de résultats chacune). */
export const MAX_EDITIONS = 5;

/** Course trouvée par la recherche. */
export interface TrailHit {
  alias: string;
  title: string;
  place: string | null;
  /** Date de l'édition la plus récente trouvée (secondes Unix). */
  lastDate: number | null;
}

/** Une distance d'une édition (« race » chez Betrail). */
export interface BetrailRace {
  id: number;
  alias: string;
  name: string;
  distanceKm: number | null;
  elevation: number | null;
  finishers: number | null;
}

/** Une édition (une année). */
export interface BetrailEdition {
  id: number;
  alias: string;
  date: number | null;
  races: BetrailRace[];
}

export interface BetrailTrail {
  alias: string;
  title: string;
  place: string | null;
  /** Plus récente d'abord ; éditions annulées ou sans distance retirées. */
  editions: BetrailEdition[];
}

export interface TopResult {
  position: number;
  seconds: number;
  /** Indice Betrail affiché (`d4.performance`, sinon `performance`). */
  performance: number | null;
}

export interface RaceResults {
  /** Nombre total de finishers. */
  count: number;
  /** Premiers du classement (10 sans compte), triés. */
  top: TopResult[];
}

/** Résumé d'une édition, ce qui est affiché et sauvegardé. */
export interface EditionSummary {
  year: string;
  date: number | null;
  raceId: number;
  raceName: string;
  distanceKm: number | null;
  elevation: number | null;
  finishers: number;
  winnerSec: number;
  /** Chronos du top connu, triés. */
  topSecs: number[];
  /** Chronos (s) et indices connus, triés par chrono. Vide si aucun indice. */
  indexPoints: IndexPoint[];
  url: string;
}

/** [chrono en secondes, indice Betrail]. */
export type IndexPoint = [number, number];

export interface Comparison {
  /** Écart au vainqueur : 0,4 = 40 % plus lent. */
  gap: number;
  /** Place dans le top connu, ou null si au-delà. */
  rank: number | null;
  /** Indice Betrail estimé, ou null. */
  index: number | null;
}

/* ── Lecture défensive ─────────────────────────────────────── */

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown): number | null => {
  const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const str = (x: unknown): string | null =>
  typeof x === 'string' && x.trim() !== '' ? x.trim() : null;
const body = (json: unknown): unknown => (isObj(json) ? json.body : undefined);
/** Dates de l'API : secondes, parfois millisecondes (recherche). */
const unixSeconds = (x: unknown): number | null => {
  const n = num(x);
  if (n === null || n <= 0) return null;
  return n > 1e11 ? Math.round(n / 1000) : n;
};

/* ── Réponses de l'API ─────────────────────────────────────── */

/** /api/runner/search : garde les courses (une par `trail_alias`, la plus récente). */
export function parseSearch(json: unknown): TrailHit[] {
  const groups = body(json);
  if (!Array.isArray(groups)) return [];
  const byAlias = new Map<string, TrailHit>();
  for (const g of groups) {
    if (!isObj(g)) continue;
    for (const [key, list] of Object.entries(g)) {
      if (!key.includes('event') || !Array.isArray(list)) continue;
      for (const raw of list) {
        const e = isObj(raw) && isObj(raw._source) ? raw._source : raw;
        if (!isObj(e) || num(e.hide) === 1) continue;
        const alias = str(e.trail_alias);
        if (!alias) continue;
        const hit: TrailHit = {
          alias,
          title: str(e.trail_title) ?? str(e.event_title) ?? alias,
          place: str(e.place),
          lastDate: unixSeconds(e.date),
        };
        const prev = byAlias.get(alias);
        if (!prev || (hit.lastDate ?? 0) > (prev.lastDate ?? 0)) byAlias.set(alias, hit);
      }
    }
  }
  return [...byAlias.values()];
}

/** /api/trail/{alias} : la course et ses éditions. null si la réponse est inutilisable. */
export function parseTrail(json: unknown): BetrailTrail | null {
  const t = body(json);
  if (!isObj(t)) return null;
  const alias = str(t.alias);
  if (!alias) return null;

  const editions: BetrailEdition[] = [];
  for (const e of Array.isArray(t.events) ? t.events : []) {
    if (!isObj(e) || num(e.canceled) === 1) continue;
    const id = num(e.id);
    if (id === null) continue;
    const races: BetrailRace[] = [];
    for (const r of Array.isArray(e.races) ? e.races : []) {
      if (!isObj(r) || num(r.canceled) === 1) continue;
      const rid = num(r.id);
      const ralias = str(r.alias);
      if (rid === null || !ralias) continue;
      races.push({
        id: rid,
        alias: ralias,
        name: str(r.race_name) ?? str(r.title) ?? ralias,
        distanceKm: num(r.distance),
        elevation: num(r.elevation),
        finishers: num(r.finishers),
      });
    }
    if (races.length === 0) continue;
    const date = unixSeconds(e.date);
    editions.push({ id, alias: str(e.alias) ?? String(id), date, races });
  }
  editions.sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
  return { alias, title: str(t.title) ?? alias, place: str(t.place), editions };
}

/** /api/race/{id}/results : chronos et indices du top. */
export function parseResults(json: unknown): RaceResults {
  const rows = body(json);
  const top: TopResult[] = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!isObj(r)) continue;
    const seconds = num(r.result_seconds);
    const position = num(r.position);
    if (seconds === null || seconds <= 0 || position === null) continue;
    // Betrail affiche l'indice « d4 » (ex. 64,59) ; l'ancien `performance` (60,15) en secours.
    const perf = (isObj(r.d4) ? num(r.d4.performance) : null) ?? num(r.performance);
    top.push({ position, seconds, performance: perf !== null && perf > 0 ? perf : null });
  }
  top.sort((a, b) => a.position - b.position);
  const count = isObj(json) ? num(json.count) : null;
  return { count: count ?? top.length, top };
}

/* ── Choix et calculs ──────────────────────────────────────── */

/** Distance la plus proche de `km` (celle du GPX). Sans `km` : la première. */
export function pickRace(races: readonly BetrailRace[], km: number | null): BetrailRace | null {
  if (races.length === 0) return null;
  if (km === null) return races[0] ?? null;
  let best: BetrailRace | null = null;
  let bestDiff = Infinity;
  for (const r of races) {
    const diff = r.distanceKm === null ? Infinity : Math.abs(r.distanceKm - km);
    if (best === null || diff < bestDiff) {
      best = r;
      bestDiff = diff;
    }
  }
  return best;
}

/**
 * Distances proposées, toutes éditions confondues (nom de la plus récente),
 * de la plus longue à la plus courte.
 */
export function distanceOptions(trail: BetrailTrail): { km: number; label: string }[] {
  const seen = new Set<number>();
  const out: { km: number; label: string }[] = [];
  for (const r of trail.editions.flatMap((e) => e.races)) {
    if (r.distanceKm === null || seen.has(r.distanceKm)) continue;
    seen.add(r.distanceKm);
    out.push({ km: r.distanceKm, label: `${r.name} · ${formatKmShort(r.distanceKm)} km` });
  }
  return out.sort((a, b) => b.km - a.km);
}

const formatKmShort = (km: number) => String(Math.round(km * 10) / 10).replace('.', ',');

/** Éditions à charger : la distance la plus proche de `km` pour chacune, sans les éditions à venir. */
export function editionsToLoad(
  trail: BetrailTrail,
  km: number | null,
  max = MAX_EDITIONS,
): { edition: BetrailEdition; race: BetrailRace }[] {
  const out: { edition: BetrailEdition; race: BetrailRace }[] = [];
  for (const edition of trail.editions) {
    const race = pickRace(edition.races, km);
    if (!race || race.finishers === 0) continue;
    out.push({ edition, race });
    if (out.length >= max) break;
  }
  return out;
}

/** Lien vers les résultats sur Betrail. */
export function resultsUrl(trailAlias: string, editionAlias: string, raceAlias: string): string {
  const seg = (s: string) => encodeURIComponent(s);
  return `${BETRAIL_SITE}/race/${seg(trailAlias)}/${seg(editionAlias)}/${seg(raceAlias)}/results`;
}

/** Points (chrono, indice) du top, triés par chrono, un par chrono. */
export function indexPoints(top: readonly TopResult[]): IndexPoint[] {
  const bySec = new Map<number, number>();
  for (const r of top) if (r.performance !== null) bySec.set(r.seconds, r.performance);
  return [...bySec.entries()].sort((a, b) => a[0] - b[0]);
}

/**
 * Indice estimé pour un chrono.
 * - Dans le top connu : interpolation entre les deux coureurs voisins (exact sur leurs chronos).
 * - Au-delà : pente moyenne du top (moindres carrés en temps), prolongée depuis le dernier.
 *   L'indice d4 n'a pas de formule simple (sa pente varie le long du classement) ;
 *   sur l'Ecotrail 35 km, les places 11 à 28 tombent à moins de 0,7 point.
 * - Un seul point : proportionnel au chrono.
 */
export function indexFor(points: readonly IndexPoint[], seconds: number): number | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || seconds <= 0) return null;
  if (points.length === 1) return (first[1] * first[0]) / seconds;

  if (seconds >= first[0] && seconds <= last[0]) {
    for (let i = 1; i < points.length; i++) {
      const [s0, p0] = points[i - 1]!;
      const [s1, p1] = points[i]!;
      if (seconds <= s1) return p0 + ((p1 - p0) * (seconds - s0)) / (s1 - s0);
    }
  }

  const n = points.length;
  const mx = points.reduce((t, [x]) => t + x, 0) / n;
  const my = points.reduce((t, [, y]) => t + y, 0) / n;
  const slope =
    points.reduce((t, [x, y]) => t + (x - mx) * (y - my), 0) /
    points.reduce((t, [x]) => t + (x - mx) ** 2, 0);
  // Plus rapide que le vainqueur : on prolonge la tendance.
  if (seconds < first[0]) return first[1] + slope * (seconds - first[0]);
  // Plus lent : courbe en a ÷ chrono + b, raccordée au dernier du top avec la même pente.
  // Proche du top, c'est la tendance ; loin, l'indice baisse de moins en moins (il suit la
  // vitesse) au lieu de tomber à zéro.
  const a = -slope * last[0] ** 2;
  return Math.max(0, last[1] + a / seconds - a / last[0]);
}

/** Résumé affichable d'une édition. null si aucun résultat. */
export function summarizeEdition(
  trailAlias: string,
  edition: BetrailEdition,
  race: BetrailRace,
  results: RaceResults,
): EditionSummary | null {
  const topSecs = results.top.map((r) => r.seconds);
  const winnerSec = topSecs[0];
  if (winnerSec === undefined) return null;
  return {
    year: edition.alias,
    date: edition.date,
    raceId: race.id,
    raceName: race.name,
    distanceKm: race.distanceKm,
    elevation: race.elevation,
    finishers: Math.max(results.count, race.finishers ?? 0, topSecs.length),
    winnerSec,
    topSecs,
    indexPoints: indexPoints(results.top),
    url: resultsUrl(trailAlias, edition.alias, race.alias),
  };
}

/** Compare le chrono prévu (secondes) à une édition. */
export function compareTime(summary: EditionSummary, plannedSec: number): Comparison {
  const last = summary.topSecs.at(-1);
  const rank =
    last !== undefined && plannedSec <= last
      ? summary.topSecs.filter((s) => s < plannedSec).length + 1
      : null;
  return {
    gap: plannedSec / summary.winnerSec - 1,
    rank,
    index: indexFor(summary.indexPoints, plannedSec),
  };
}

/* ── Chrono adapté à chaque édition ────────────────────────── */

/**
 * Écart de km-effort sous lequel une édition est considérée comme le même parcours que le GPX :
 * distances arrondies sur Betrail (22 au lieu de 22,1), D+ officiel ≠ D+ lissé du GPX.
 */
export const SAME_COURSE_TOLERANCE = 0.03;

export interface CourseSize {
  distanceKm: number | null;
  /** D+ en m ; null si inconnu. */
  gain: number | null;
}

export interface AdjustedTime {
  seconds: number;
  /** true si le parcours de l'édition diffère du GPX et que le chrono a été recalculé. */
  adjusted: boolean;
}

/**
 * Chrono prévu ramené au parcours d'une édition, avec la règle du km-effort
 * (distance + D+ ÷ 100) : temps × km-effort de l'édition ÷ km-effort du GPX.
 * D+ compté seulement s'il est connu des deux côtés, sinon distance seule.
 */
export function adjustTime(plannedSec: number, gpx: CourseSize, edition: CourseSize): AdjustedTime {
  if (gpx.distanceKm === null || edition.distanceKm === null || gpx.distanceKm <= 0) {
    return { seconds: plannedSec, adjusted: false };
  }
  const withGain = gpx.gain !== null && edition.gain !== null;
  const ratio =
    effortKm(edition.distanceKm * 1000, withGain ? edition.gain : null) /
    effortKm(gpx.distanceKm * 1000, withGain ? gpx.gain : null);
  if (!Number.isFinite(ratio) || ratio <= 0 || Math.abs(ratio - 1) < SAME_COURSE_TOLERANCE) {
    return { seconds: plannedSec, adjusted: false };
  }
  return { seconds: plannedSec * ratio, adjusted: true };
}

/* ── Sauvegarde locale ─────────────────────────────────────── */

export interface SavedBetrail {
  trail: BetrailTrail;
  distanceKm: number | null;
  editions: EditionSummary[];
}

/** v3 : points d'indice d4 (les sauvegardes plus anciennes sont ignorées). */
const BETRAIL_SAVE_VERSION = 3;

export function serializeBetrail(s: SavedBetrail): string {
  return JSON.stringify({ v: BETRAIL_SAVE_VERSION, ...s });
}

/** null si absent, corrompu ou d'une autre version. */
export function deserializeBetrail(text: string | null): SavedBetrail | null {
  if (!text) return null;
  try {
    const s = JSON.parse(text) as Obj;
    if (s.v !== BETRAIL_SAVE_VERSION || !isObj(s.trail) || !Array.isArray(s.editions)) return null;
    const trail = s.trail as unknown as BetrailTrail;
    if (typeof trail.alias !== 'string' || !Array.isArray(trail.editions)) return null;
    const editions = (s.editions as unknown[]).filter(
      (e): e is EditionSummary =>
        isObj(e) &&
        typeof e.year === 'string' &&
        num(e.winnerSec) !== null &&
        Array.isArray(e.topSecs) &&
        typeof e.url === 'string',
    );
    return { trail, distanceKm: num(s.distanceKm), editions };
  } catch {
    return null;
  }
}
