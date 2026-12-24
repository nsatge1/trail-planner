/**
 * Betrail : lecture des réponses de l'API (non officielle) et comparaison avec le chrono prévu.
 * Pur : aucun appel réseau ici (voir api.ts), seulement JSON → objets et calculs.
 * Seuls les chronos et indices sont gardés, jamais les noms des coureurs.
 */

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
  /** Indice Betrail obtenu sur cette course. */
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
  /** indice × chrono (s) : constant sur une course. null si aucun indice connu. */
  indexK: number | null;
  url: string;
}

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
    const perf = num(r.performance);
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

const median = (xs: number[]): number | null => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

/**
 * Sur une course, l'indice Betrail est inversement proportionnel au chrono :
 * indice × secondes ≈ constante (ex. 60,15 × 5520 ≈ 53,87 × 6164 ≈ 332 000).
 * Médiane sur le top pour écarter une valeur isolée.
 */
export function indexConstant(top: readonly TopResult[]): number | null {
  return median(top.flatMap((r) => (r.performance === null ? [] : [r.performance * r.seconds])));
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
    indexK: indexConstant(results.top),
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
    index: summary.indexK === null || plannedSec <= 0 ? null : summary.indexK / plannedSec,
  };
}

/* ── Sauvegarde locale ─────────────────────────────────────── */

export interface SavedBetrail {
  trail: BetrailTrail;
  distanceKm: number | null;
  editions: EditionSummary[];
}

const BETRAIL_SAVE_VERSION = 1;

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
