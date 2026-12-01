import { clampDist, defaultStopMin, placeWaypoints } from '../core/aid/place';
import { computeStats } from '../core/elevation/stats';
import { normalizeClock } from '../core/format/time';
import { GpxError, parseGpx } from '../core/gpx/parse';
import {
  deserializeAids,
  deserializeRaceInfo,
  deserializeSettings,
  deserializeTrack,
  serializeAids,
  serializeRaceInfo,
  serializeSettings,
  type RaceInfo,
  serializeTrack,
} from '../core/save';
import { MAX_COST_FLOOR, MIN_COST_FLOOR } from '../core/time/cost';
import {
  aidSchedule,
  computePlan,
  DEFAULT_PACE_SETTINGS,
  elapsedAt,
  MAX_FATIGUE,
  type PaceSettings,
  type PlanResult,
} from '../core/time/plan';
import { buildSegments, gradeAt } from '../core/time/segments';
import { buildPlanTable } from '../core/plan/table';
import type { AidStation, Track } from '../core/types';

const STORAGE_TRACK = 'trailplan:track';
const STORAGE_AIDS = 'trailplan:aids';
const STORAGE_SETTINGS = 'trailplan:pace';
const STORAGE_RACE = 'trailplan:race';

/** Nom par défaut : celui du GPX, sinon le nom du fichier sans extension. */
const defaultRaceName = (track: Track, fileName: string) =>
  track.name?.trim() || fileName.replace(/\.gpx$/i, '');

export type AidPatch = Partial<Pick<AidStation, 'name' | 'dist' | 'stopMin' | 'cutoff'>>;

let idCounter = 0;
const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `aid-${Date.now().toString(36)}-${++idCounter}`;

const byDist = (a: AidStation, b: AidStation) => a.dist - b.dist;

/** État de la course chargée. Seule passerelle entre l'interface et la logique (src/core). */
class CourseState {
  fileName = $state<string | null>(null);
  track = $state.raw<Track | null>(null);
  /** Ravitos, toujours triés par distance. Remplacé en entier à chaque changement. */
  aids = $state.raw<AidStation[]>([]);
  error = $state<string | null>(null);
  /** Problème de sauvegarde locale (stockage plein ou bloqué). */
  saveError = $state<string | null>(null);
  loading = $state(false);
  /** Distance survolée (m) sur la carte ou le profil ; null = rien. Partagée pour la synchro. */
  hoverDist = $state<number | null>(null);

  /** Nom et date de la course (en-tête d'impression, nom du CSV). */
  race = $state.raw<RaceInfo>({ name: '', date: null });
  /** Allure, objectif, départ et réglages avancés. Remplacé en entier à chaque changement. */
  settings = $state.raw<PaceSettings>(DEFAULT_PACE_SETTINGS);

  stats = $derived(this.track ? computeStats(this.track) : null);
  totalDist = $derived(this.track?.points.at(-1)?.dist ?? 0);
  /** Tronçons de 100 m : ne dépendent que de la trace. */
  segments = $derived(this.track ? buildSegments(this.track) : null);
  planResult: PlanResult = $derived(
    this.segments
      ? computePlan(
          { segments: this.segments, gain: this.stats?.gain ?? null, aids: this.aids },
          this.settings,
        )
      : { ok: false, error: null },
  );
  plan = $derived(this.planResult.ok ? this.planResult.plan : null);
  /** Heures de passage, dans l'ordre de `aids`. */
  schedule = $derived(this.plan ? aidSchedule(this.plan, this.aids, this.settings.startTime) : []);
  /** Lignes du plan : départ, ravitos, arrivée. Vide sans plan. */
  table = $derived(
    this.plan && this.track
      ? buildPlanTable(this.track, this.plan, this.aids, this.settings.startTime)
      : [],
  );

  /** Pente et temps écoulé au point `dist` (info-bulle du profil). */
  pointInfo(dist: number): { grade: number | null; elapsed: number | null } {
    return {
      grade: this.segments && this.track?.hasElevation ? gradeAt(this.segments, dist) : null,
      elapsed: this.plan ? elapsedAt(this.plan, this.aids, dist) : null,
    };
  }

  updateRace(patch: Partial<RaceInfo>): void {
    const next = { ...this.race, ...patch };
    if (this.track && this.fileName && next.name.trim() === '') {
      next.name = defaultRaceName(this.track, this.fileName);
    }
    next.name = next.name.trim();
    this.race = next;
    this.storageSet(STORAGE_RACE, serializeRaceInfo(next));
  }

  updateSettings(patch: Partial<PaceSettings>): void {
    const next = { ...this.settings, ...patch };
    next.costFloor = Math.min(Math.max(next.costFloor, MIN_COST_FLOOR), MAX_COST_FLOOR);
    next.fatigue = Math.min(Math.max(next.fatigue, 0), MAX_FATIGUE);
    this.settings = next;
    this.storageSet(STORAGE_SETTINGS, serializeSettings(next));
  }

  /**
   * À appeler depuis les composants plutôt que `course.hoverDist = d` : une affectation
   * de champ dans un composant fait croire à Svelte que tout `course` a changé, ce qui
   * invalide `course.track` et reconstruit carte + profil à chaque survol (boucle infinie).
   * Même règle pour tout le reste : toujours passer par une méthode.
   */
  setHover(dist: number | null): void {
    this.hoverDist = dist;
  }

  /** Charge un GPX : remplace la trace et les ravitos (ceux du fichier). */
  async loadFile(file: File): Promise<void> {
    this.loading = true;
    this.error = null;
    try {
      const track = parseGpx(await file.text());
      const total = track.points.at(-1)?.dist ?? 0;
      const stop = defaultStopMin(total);
      this.track = track;
      this.fileName = file.name;
      this.hoverDist = null;
      this.aids = placeWaypoints(track.points, track.waypoints).map((w) => ({
        id: newId(),
        name: w.name,
        dist: w.dist,
        stopMin: stop,
        cutoff: null,
        source: 'gpx' as const,
        offset: w.offset,
      }));
      this.saveTrack();
      this.saveAids();
      this.updateRace({ name: defaultRaceName(track, file.name), date: null });
      // Nouvelle course : l'objectif de l'ancienne n'a plus de sens (allure et départ gardés).
      if (this.settings.targetMin !== null) this.updateSettings({ targetMin: null });
    } catch (e) {
      this.error =
        e instanceof GpxError
          ? e.message
          : "Impossible de lire ce fichier. Vérifie qu'il s'agit bien d'un GPX.";
    } finally {
      this.loading = false;
    }
  }

  addAid(name: string, dist: number): void {
    const aid: AidStation = {
      id: newId(),
      name: name.trim() || `Ravito ${this.aids.length + 1}`,
      dist: clampDist(dist, this.totalDist),
      stopMin: defaultStopMin(this.totalDist),
      cutoff: null,
      source: 'manual',
      offset: 0,
    };
    this.aids = [...this.aids, aid].sort(byDist);
    this.saveAids();
  }

  updateAid(id: string, patch: AidPatch): void {
    this.aids = this.aids
      .map((a) => {
        if (a.id !== id) return a;
        const next = { ...a };
        if (patch.name !== undefined) next.name = patch.name.trim() || a.name;
        if (patch.dist !== undefined) {
          next.dist = clampDist(patch.dist, this.totalDist);
          next.offset = 0; // repositionné à la main : sur la trace par définition
        }
        if (patch.stopMin !== undefined) next.stopMin = Math.max(0, Math.round(patch.stopMin));
        if (patch.cutoff !== undefined) {
          next.cutoff = patch.cutoff === null ? null : normalizeClock(patch.cutoff);
        }
        return next;
      })
      .sort(byDist);
    this.saveAids();
  }

  removeAid(id: string): void {
    this.aids = this.aids.filter((a) => a.id !== id);
    this.saveAids();
  }

  /** Efface la course (trace, ravitos, nom, temps cible). Allure, départ et réglages sont gardés. */
  reset(): void {
    this.track = null;
    this.fileName = null;
    this.aids = [];
    this.race = { name: '', date: null };
    this.error = null;
    this.hoverDist = null;
    if (this.settings.targetMin !== null) this.updateSettings({ targetMin: null });
    for (const key of [STORAGE_TRACK, STORAGE_AIDS, STORAGE_RACE]) {
      try {
        globalThis.localStorage?.removeItem(key);
      } catch {
        // stockage bloqué : rien à effacer
      }
    }
  }

  /** Recharge la dernière course sauvegardée dans le navigateur. */
  restore(): void {
    this.settings = deserializeSettings(this.storageGet(STORAGE_SETTINGS)) ?? DEFAULT_PACE_SETTINGS;
    const saved = deserializeTrack(this.storageGet(STORAGE_TRACK));
    if (!saved) return;
    this.track = saved.track;
    this.fileName = saved.fileName;
    this.aids = (deserializeAids(this.storageGet(STORAGE_AIDS)) ?? []).sort(byDist);
    this.race = deserializeRaceInfo(this.storageGet(STORAGE_RACE)) ?? {
      name: defaultRaceName(saved.track, saved.fileName),
      date: null,
    };
  }

  private saveTrack(): void {
    if (this.track && this.fileName) {
      this.storageSet(STORAGE_TRACK, serializeTrack(this.fileName, this.track));
    }
  }

  private saveAids(): void {
    this.storageSet(STORAGE_AIDS, serializeAids(this.aids));
  }

  private storageGet(key: string): string | null {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  private storageSet(key: string, value: string): void {
    try {
      globalThis.localStorage?.setItem(key, value);
      this.saveError = null;
    } catch {
      this.saveError =
        'Sauvegarde impossible dans ce navigateur (stockage plein ou bloqué) : tout sera perdu en fermant la page.';
    }
  }
}

export const course = new CourseState();
