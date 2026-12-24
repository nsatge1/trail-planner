import { BetrailError, fetchResults, fetchTrail, searchTrails } from '../core/betrail/api';
import {
  deserializeBetrail,
  editionsToLoad,
  serializeBetrail,
  summarizeEdition,
  type BetrailTrail,
  type EditionSummary,
  type TrailHit,
} from '../core/betrail/model';

const STORAGE_BETRAIL = 'trailplan:betrail';

const message = (e: unknown) =>
  e instanceof BetrailError ? e.message : 'Betrail ne répond pas. Réessaie plus tard.';

/** Comparaison Betrail : recherche, course choisie, éditions chargées. */
class BetrailState {
  /** Résultats de la dernière recherche ; null = pas encore cherché. */
  hits = $state.raw<TrailHit[] | null>(null);
  trail = $state.raw<BetrailTrail | null>(null);
  /** Distance visée (km) pour choisir la course de chaque édition. */
  distanceKm = $state<number | null>(null);
  editions = $state.raw<EditionSummary[]>([]);
  status = $state<'idle' | 'searching' | 'loading'>('idle');
  error = $state<string | null>(null);

  /** Ignore les réponses d'une demande dépassée par une plus récente. */
  private request = 0;

  async search(query: string): Promise<void> {
    const q = query.trim();
    if (q.length < 2) {
      this.error = 'Tape au moins 2 lettres du nom de la course.';
      return;
    }
    const id = ++this.request;
    this.status = 'searching';
    this.error = null;
    try {
      const hits = await searchTrails(q);
      if (id !== this.request) return;
      this.hits = hits;
    } catch (e) {
      if (id === this.request) this.error = message(e);
    } finally {
      if (id === this.request) this.status = 'idle';
    }
  }

  /** Choisit une course : charge ses éditions, puis les résultats de la distance la plus proche. */
  async choose(alias: string, gpxKm: number | null): Promise<void> {
    const id = ++this.request;
    this.status = 'loading';
    this.error = null;
    try {
      const trail = await fetchTrail(alias);
      if (id !== this.request) return;
      this.trail = trail;
      this.hits = null;
      await this.loadEditions(id, gpxKm);
    } catch (e) {
      if (id === this.request) this.error = message(e);
    } finally {
      if (id === this.request) this.status = 'idle';
    }
  }

  /** Change la distance comparée (et recharge les éditions). */
  async setDistance(km: number): Promise<void> {
    if (!this.trail) return;
    const id = ++this.request;
    this.status = 'loading';
    this.error = null;
    try {
      await this.loadEditions(id, km);
    } catch (e) {
      if (id === this.request) this.error = message(e);
    } finally {
      if (id === this.request) this.status = 'idle';
    }
  }

  /** Revient à la recherche et efface la comparaison sauvegardée. */
  clear(): void {
    this.request++;
    this.hits = null;
    this.trail = null;
    this.distanceKm = null;
    this.editions = [];
    this.status = 'idle';
    this.error = null;
    try {
      globalThis.localStorage?.removeItem(STORAGE_BETRAIL);
    } catch {
      // stockage bloqué : rien à effacer
    }
  }

  restore(): void {
    let text: string | null;
    try {
      text = globalThis.localStorage?.getItem(STORAGE_BETRAIL) ?? null;
    } catch {
      return;
    }
    const saved = deserializeBetrail(text);
    if (!saved) return;
    this.trail = saved.trail;
    this.distanceKm = saved.distanceKm;
    this.editions = saved.editions;
  }

  private async loadEditions(id: number, km: number | null): Promise<void> {
    const trail = this.trail;
    if (!trail) return;
    const picks = editionsToLoad(trail, km);
    const loaded = await Promise.all(
      picks.map(async ({ edition, race }) =>
        summarizeEdition(trail.alias, edition, race, await fetchResults(race.id)),
      ),
    );
    if (id !== this.request) return;
    // Distance réellement retenue (22 pour un GPX de 22,1 km) : c'est la valeur du menu.
    this.distanceKm = picks[0]?.race.distanceKm ?? km;
    this.editions = loaded.filter((s): s is EditionSummary => s !== null);
    try {
      globalThis.localStorage?.setItem(
        STORAGE_BETRAIL,
        serializeBetrail({ trail, distanceKm: this.distanceKm, editions: this.editions }),
      );
    } catch {
      // pas de sauvegarde : la comparaison reste affichée pour cette visite
    }
  }
}

export const betrail = new BetrailState();
