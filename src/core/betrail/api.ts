/**
 * Appels à l'API Betrail (non officielle, sans compte : top 10 seulement).
 * Isolé ici : si Betrail change, seule la section Betrail casse.
 */
import {
  BETRAIL_SITE,
  parseResults,
  parseSearch,
  parseTrail,
  type BetrailTrail,
  type RaceResults,
  type TrailHit,
} from './model';

const API = `${BETRAIL_SITE}/api`;
const TIMEOUT_MS = 10_000;

/** Erreur avec un message lisible, prêt à afficher. */
export class BetrailError extends Error {}

async function getJson(path: string): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API}${path}`, { signal: ctrl.signal });
    if (res.status === 404) throw new BetrailError('Course introuvable sur Betrail.');
    if (!res.ok) throw new BetrailError(`Betrail refuse la demande (erreur ${res.status}).`);
    return await res.json();
  } catch (e) {
    if (e instanceof BetrailError) throw e;
    throw new BetrailError(
      globalThis.navigator?.onLine === false
        ? 'Pas de réseau : Betrail a besoin d’internet.'
        : 'Betrail ne répond pas. Réessaie plus tard.',
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function searchTrails(query: string): Promise<TrailHit[]> {
  return parseSearch(await getJson(`/runner/search?queryString=${encodeURIComponent(query)}`));
}

export async function fetchTrail(alias: string): Promise<BetrailTrail> {
  const trail = parseTrail(await getJson(`/trail/${encodeURIComponent(alias)}`));
  if (!trail) throw new BetrailError('Réponse Betrail inattendue pour cette course.');
  return trail;
}

export async function fetchResults(raceId: number): Promise<RaceResults> {
  return parseResults(await getJson(`/race/${raceId}/results`));
}
