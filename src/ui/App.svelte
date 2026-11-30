<script lang="ts">
  import Section from './Section.svelte';
</script>

<header class="header">
  <div class="wrap">
    <h1>TrailPlan</h1>
    <p class="tagline">Ton plan de course, ravito par ravito.</p>
  </div>
</header>

<main class="wrap layout">
  <div class="area-import">
    <Section id="import" title="Trace GPX" />
  </div>

  <!-- Ordinateur : colonne gauche collante. Mobile : s'insère après les stats. -->
  <div class="area-visual">
    <Section id="carte" title="Carte" />
    <Section id="profil" title="Profil d'altitude" />
  </div>

  <div class="area-stats">
    <Section id="stats" title="Statistiques" />
  </div>

  <div class="area-plan">
    <Section id="ravitos" title="Ravitos" />
    <Section id="allure" title="Allure et objectif" />
    <Section id="plan" title="Plan de course" />
  </div>
</main>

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

  /* Mobile : une colonne — import → stats → carte → profil → ravitos → allure → plan */
  .layout {
    display: grid;
    gap: var(--tp-space-5);
    padding-block: var(--tp-space-5) var(--tp-space-7);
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
