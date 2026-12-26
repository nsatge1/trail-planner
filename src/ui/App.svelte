<script lang="ts">
  import { formatClockLabel, formatGrade, parseClock } from '../core/format/time';
  import { betrail } from '../state/betrail.svelte';
  import { course } from '../state/course.svelte';
  import AidList from './AidList.svelte';
  import Alert from './Alert.svelte';
  import BetrailPanel from './BetrailPanel.svelte';
  import DropZone from './DropZone.svelte';
  import Section from './Section.svelte';
  import MapView from './MapView.svelte';
  import PaceForm from './PaceForm.svelte';
  import PlanActions from './PlanActions.svelte';
  import PlanSummary from './PlanSummary.svelte';
  import PlanTable from './PlanTable.svelte';
  import PrintSheet from './PrintSheet.svelte';
  import RaceForm from './RaceForm.svelte';
  import ProfileView from './ProfileView.svelte';
  import StatsGrid from './StatsGrid.svelte';

  // Passer par la méthode, jamais `course.hoverDist = d` ici (voir CourseState.setHover).
  const setHover = (d: number | null) => course.setHover(d);

  function confirmReset() {
    if (
      window.confirm(
        'Effacer cette course (trace, ravitos, nom) ? Ton allure et tes réglages sont gardés.',
      )
    ) {
      course.reset();
      betrail.clear();
    }
  }

  /** Nouveau GPX : la comparaison Betrail de l'ancienne course n'a plus de sens. */
  async function loadFile(file: File) {
    await course.loadFile(file);
    if (!course.error) betrail.clear();
  }

  /** Info-bulle du profil : pente du tronçon et heure de passage prévue. */
  function pointInfo(dist: number) {
    const { grade, elapsed } = course.pointInfo(dist);
    const start = parseClock(course.settings.startTime) ?? 0;
    return {
      grade: grade === null ? null : formatGrade(grade),
      time: elapsed === null ? null : formatClockLabel(start + elapsed),
    };
  }
</script>

<header class="header screen-only">
  <div class="wrap">
    <h1>TrailPlan</h1>
    <p class="tagline">Ton plan de course, ravito par ravito.</p>
  </div>
</header>

<main class="wrap layout screen-only">
  <div class="area-import">
    <Section id="import" title="Trace GPX">
      <DropZone fileName={course.fileName} loading={course.loading} onfile={loadFile} />
      {#if course.error}
        <Alert kind="error">{course.error}</Alert>
      {/if}
      {#if course.saveError}
        <Alert kind="warn">{course.saveError}</Alert>
      {/if}
      {#if course.track}
        <button type="button" class="btn btn-ghost reset" onclick={confirmReset}>
          Nouvelle course
        </button>
      {:else}
        <ol class="steps">
          <li>
            <strong>Charge le GPX</strong> de ta course (site de l'organisation, Strava, ta montre…).
          </li>
          <li><strong>Vérifie les ravitos</strong> : temps d'arrêt et barrières horaires.</li>
          <li>
            <strong>Entre ton allure</strong> sur le plat ou ton temps cible : tu obtiens tes heures de
            passage, à imprimer en A4 ou à garder sur ton téléphone.
          </li>
        </ol>
        <p class="privacy">Tout reste dans ton navigateur : aucun fichier n'est envoyé.</p>
      {/if}
    </Section>
  </div>

  <!-- Ordinateur : colonne gauche collante. Mobile : s'insère après les stats. -->
  <div class="area-visual">
    <Section id="carte" title="Carte">
      {#if course.track}
        <MapView
          track={course.track}
          aids={course.aids}
          hoverDist={course.hoverDist}
          onhover={setHover}
        />
      {:else}
        <p class="empty">La trace apparaîtra ici.</p>
      {/if}
    </Section>
    <Section id="profil" title="Profil d'altitude">
      {#if course.track?.hasElevation}
        <ProfileView
          track={course.track}
          aids={course.aids}
          hoverDist={course.hoverDist}
          onhover={setHover}
          info={pointInfo}
        />
      {:else if course.track}
        <p class="empty">Pas d'altitude dans ce fichier : profil indisponible.</p>
      {:else}
        <p class="empty">Le profil apparaîtra ici.</p>
      {/if}
    </Section>
  </div>

  <div class="area-stats">
    <Section id="stats" title="Statistiques">
      {#if course.track && course.stats}
        <StatsGrid stats={course.stats} />
        {#if !course.track.hasElevation}
          <Alert kind="warn">
            Ce fichier n'a pas d'altitude. Le D+ ne peut pas être calculé : le plan sera basé sur la
            distance seule.
          </Alert>
        {:else if course.track.interpolatedElevations > 0}
          <Alert kind="info">
            {course.track.interpolatedElevations} point(s) sans altitude ont été complétés à partir de
            leurs voisins.
          </Alert>
        {/if}
      {:else}
        <p class="empty">Charge un GPX pour voir distance, D+ et altitudes.</p>
      {/if}
    </Section>
  </div>

  <div class="area-plan">
    <Section id="ravitos" title="Ravitos">
      {#if course.track}
        <AidList
          aids={course.aids}
          totalDist={course.totalDist}
          schedule={course.schedule}
          onadd={(name, dist) => course.addAid(name, dist)}
          onchange={(id, patch) => course.updateAid(id, patch)}
          onremove={(id) => course.removeAid(id)}
        />
      {:else}
        <p class="empty">Charge un GPX pour gérer les ravitos.</p>
      {/if}
    </Section>
    <Section id="allure" title="Allure et objectif">
      {#if course.track}
        <RaceForm race={course.race} onchange={(patch) => course.updateRace(patch)} />
        <PaceForm settings={course.settings} onchange={(patch) => course.updateSettings(patch)} />
        <PlanSummary result={course.planResult} startTime={course.settings.startTime} />
      {:else}
        <p class="empty">Charge un GPX pour calculer ton plan.</p>
      {/if}
    </Section>
    <Section id="plan" title="Plan de course">
      {#if course.table.length > 0}
        <PlanTable rows={course.table} />
        <PlanActions rows={course.table} raceName={course.race.name} />
      {:else if course.track}
        <p class="empty">Le plan apparaîtra dès que l'allure ou le temps cible sera saisi.</p>
      {:else}
        <p class="empty">Charge un GPX pour obtenir ton plan.</p>
      {/if}
    </Section>
    {#if course.track}
      <Section id="betrail" title="Comparer sur Betrail">
        <BetrailPanel
          defaultQuery={course.race.name}
          gpxKm={course.totalDist > 0 ? course.totalDist / 1000 : null}
          gpxGain={course.stats?.gain ?? null}
          plannedMin={course.plan?.totalMin ?? null}
        />
      </Section>
    {/if}
  </div>
</main>

{#if course.track && course.stats && course.plan && course.table.length > 0}
  <PrintSheet
    race={course.race}
    track={course.track}
    stats={course.stats}
    plan={course.plan}
    rows={course.table}
    startTime={course.settings.startTime}
  />
{/if}

<style>
  .wrap {
    width: 100%;
    max-width: var(--tp-content-max);
    margin-inline: auto;
    padding-inline: var(--tp-page-pad);
  }

  .header {
    padding-block: var(--tp-space-5);
    border-bottom: var(--tp-border-w-strong) solid var(--tp-text);
    background: var(--tp-surface);
  }

  .tagline {
    color: var(--tp-text-muted);
  }

  .reset {
    align-self: flex-start;
  }

  .steps {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-2);
    margin: 0;
    padding-left: var(--tp-space-5);
    color: var(--tp-text-muted);
  }

  .steps strong {
    color: var(--tp-text);
  }

  .privacy {
    color: var(--tp-text-subtle);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
  }

  .empty {
    color: var(--tp-text-subtle);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
  }

  /* Mobile : une colonne — import → stats → carte → profil → ravitos → allure → plan */
  .layout {
    display: grid;
    gap: var(--tp-space-5);
    padding-block: var(--tp-space-5) var(--tp-space-7);
    /* minmax(0, …) : la colonne ne s'élargit pas au contenu (canvas, carte). */
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'import'
      'stats'
      'visual'
      'plan';
  }

  .area-import {
    grid-area: import;
  }
  .area-stats {
    grid-area: stats;
  }
  .area-visual {
    grid-area: visual;
  }
  .area-plan {
    grid-area: plan;
  }

  .area-visual,
  .area-plan {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-5);
  }

  /* Ordinateur : carte + profil à gauche (collants), le reste à droite */
  @media (min-width: 1080px) {
    .layout {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      grid-template-areas:
        'import import'
        'visual stats'
        'visual plan';
      align-items: start;
    }

    .area-visual {
      position: sticky;
      top: var(--tp-space-5);
      grid-row: 2 / span 2;
    }
  }
</style>
