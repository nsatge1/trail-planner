<script lang="ts">
  import {
    adjustTime,
    compareTime,
    distanceOptions,
    type EditionSummary,
  } from '../core/betrail/model';
  import { formatMeters } from '../core/format/number';
  import { formatDuration, formatHms } from '../core/format/time';
  import { betrail } from '../state/betrail.svelte';
  import Alert from './Alert.svelte';

  interface Props {
    /** Texte proposé dans la recherche (nom de la course). */
    defaultQuery: string;
    /** Distance du GPX (km), pour choisir la bonne course de chaque édition. */
    gpxKm: number | null;
    /** D+ du GPX (m) ; null sans altitude. */
    gpxGain: number | null;
    /** Chrono prévu (min) ; null tant que le plan n'est pas calculé. */
    plannedMin: number | null;
  }

  let { defaultQuery, gpxKm, gpxGain, plannedMin }: Props = $props();

  let input: HTMLInputElement | undefined = $state();

  let busy = $derived(betrail.status !== 'idle');
  let options = $derived(betrail.trail ? distanceOptions(betrail.trail) : []);
  let plannedSec = $derived(plannedMin === null ? null : plannedMin * 60);
  /** Édition de référence pour l'indice : la plus récente qui en a un. */
  let reference = $derived(betrail.editions.find((e) => e.indexPoints.length > 0) ?? null);
  /** Chrono prévu ramené au parcours de l'édition (km-effort), null sans plan. */
  const timeFor = (e: EditionSummary) =>
    plannedSec === null
      ? null
      : adjustTime(
          plannedSec,
          { distanceKm: gpxKm, gain: gpxGain },
          { distanceKm: e.distanceKm, gain: e.elevation },
        );
  let refTime = $derived(reference ? timeFor(reference) : null);
  let refIndex = $derived(
    reference && refTime ? compareTime(reference, refTime.seconds).index : null,
  );

  const yearOf = (d: number | null) => (d === null ? '' : String(new Date(d * 1000).getFullYear()));
  const km = (x: number) => String(Math.round(x * 10) / 10).replace('.', ',');
  const pct = (gap: number) => {
    const p = Math.round(gap * 100);
    return `${p < 0 ? '−' : '+'}${Math.abs(p)} %`;
  };
  /** Indice avec une décimale, comme sur Betrail : « 64,6 ». */
  const idx = (x: number) =>
    x.toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`);
  const meta = (e: EditionSummary) =>
    [
      e.raceName,
      e.distanceKm === null ? null : `${km(e.distanceKm)} km`,
      e.elevation === null ? null : `${formatMeters(e.elevation)} m D+`,
      `${formatMeters(e.finishers)} finishers`,
    ]
      .filter(Boolean)
      .join(' · ');

  function submit(e: SubmitEvent) {
    e.preventDefault();
    void betrail.search(input?.value ?? '');
  }
</script>

<div class="betrail">
  {#if !betrail.trail}
    <form class="search" onsubmit={submit}>
      <div class="field">
        <label class="field-label" for="betrail-q">Nom de la course sur Betrail</label>
        <input
          id="betrail-q"
          class="input"
          type="search"
          value={defaultQuery}
          bind:this={input}
          autocomplete="off"
        />
      </div>
      <button type="submit" class="btn btn-secondary" disabled={busy}>
        {betrail.status === 'searching' ? 'Recherche…' : 'Chercher'}
      </button>
    </form>

    {#if betrail.hits}
      {#if betrail.hits.length === 0}
        <p class="note">Aucune course trouvée. Essaie avec moins de mots (ex. « sans raison »).</p>
      {:else}
        <ul class="hits" data-testid="betrail-hits">
          {#each betrail.hits as h (h.alias)}
            <li>
              <button
                type="button"
                class="hit"
                disabled={busy}
                onclick={() => betrail.choose(h.alias, gpxKm)}
              >
                <span class="hit-title">{h.title}</span>
                <span class="hit-meta">
                  {[h.place, yearOf(h.lastDate)].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  {:else}
    <div class="head">
      <div>
        <p class="trail-title">{betrail.trail.title}</p>
        {#if betrail.trail.place}<p class="note">{betrail.trail.place}</p>{/if}
      </div>
      <button type="button" class="btn btn-ghost" onclick={() => betrail.clear()}>
        Changer de course
      </button>
    </div>

    {#if options.length > 1}
      <div class="field">
        <label class="field-label" for="betrail-dist">Distance comparée</label>
        <select
          id="betrail-dist"
          class="input"
          value={betrail.distanceKm}
          disabled={busy}
          onchange={(e) => betrail.setDistance(Number(e.currentTarget.value))}
        >
          {#each options as o (o.km)}
            <option value={o.km}>{o.label}</option>
          {/each}
        </select>
      </div>
    {/if}

    {#if plannedSec === null}
      <p class="note">Saisis ton allure ou ton temps cible pour te comparer.</p>
    {:else if refIndex !== null && reference}
      <div class="hero" data-testid="betrail-index">
        <p class="hero-label">Indice Betrail estimé</p>
        <p class="hero-value">≈ {idx(refIndex)}</p>
        <p class="note">
          pour {formatDuration((refTime?.seconds ?? 0) / 60)}{refTime?.adjusted
            ? ' (chrono adapté au parcours)'
            : ''}, d'après l'édition {reference.year}
        </p>
      </div>
    {/if}
  {/if}

  {#if betrail.status === 'loading'}
    <p class="note" role="status">Chargement des résultats Betrail…</p>
  {/if}
  {#if betrail.error}
    <Alert kind="error">{betrail.error}</Alert>
  {/if}

  {#if betrail.trail && betrail.editions.length === 0 && betrail.status === 'idle' && !betrail.error}
    <p class="note">Aucun résultat publié sur Betrail pour cette distance.</p>
  {/if}

  {#if betrail.trail && betrail.editions.length > 0}
    <ol class="editions" data-testid="betrail-editions">
      {#each betrail.editions as e (e.raceId)}
        {@const t = timeFor(e)}
        {@const c = t === null ? null : compareTime(e, t.seconds)}
        {@const n = e.topSecs.length}
        <li class="card">
          <div class="card-top">
            <p class="year">{e.year}</p>
            <a class="link" href={e.url} target="_blank" rel="noopener noreferrer">
              Voir sur Betrail ↗
            </a>
          </div>
          <p class="note">{meta(e)}</p>
          <dl class="vals">
            <div>
              <dt>Vainqueur</dt>
              <dd>{formatHms(e.winnerSec)}</dd>
            </div>
            {#if n > 1}
              <div>
                <dt>{n}e</dt>
                <dd>{formatHms(e.topSecs[n - 1] ?? 0)}</dd>
              </div>
            {/if}
            {#if c && t}
              <div class="you">
                <dt>Toi{t.adjusted ? ' (adapté)' : ''}</dt>
                <dd>{formatHms(t.seconds)}</dd>
                <dd class="sub">
                  {pct(c.gap)} · {c.rank === null ? `hors top ${n}` : `≈ ${ordinal(c.rank)}`}
                </dd>
              </div>
              {#if c.index !== null}
                <div>
                  <dt>Indice</dt>
                  <dd>≈ {idx(c.index)}</dd>
                </div>
              {/if}
            {/if}
          </dl>
        </li>
      {/each}
    </ol>
    <p class="credit">
      Données <a
        class="link"
        href="https://www.betrail.run"
        target="_blank"
        rel="noopener noreferrer"
      >
        Betrail
      </a>, sans compte : seuls les 10 premiers sont visibles. Indice estimé, à titre indicatif. «
      Adapté » : ton chrono recalculé pour la distance et le D+ de cette édition (km-effort).
    </p>
  {/if}
</div>

<style>
  .betrail {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-4);
  }

  .search {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
    gap: var(--tp-space-3);
  }

  .note,
  .credit {
    color: var(--tp-text-muted);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
  }

  .credit {
    color: var(--tp-text-subtle);
  }

  .link {
    color: var(--tp-accent-text);
    font-weight: var(--tp-fw-semibold);
  }

  .hits {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .hit {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    width: 100%;
    min-height: var(--tp-touch);
    padding: var(--tp-space-2) var(--tp-space-4);
    border: var(--tp-border-w-strong) solid var(--tp-border-strong);
    border-radius: var(--tp-radius-md);
    background: var(--tp-surface);
    text-align: left;
    cursor: pointer;
    transition: background-color var(--tp-duration) var(--tp-ease);
  }

  .hit:hover:not(:disabled) {
    border-color: var(--tp-text);
    background: var(--tp-accent-soft);
  }

  .hit-title {
    font-weight: var(--tp-fw-semibold);
  }

  .hit-meta {
    color: var(--tp-text-muted);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
  }

  .head,
  .card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--tp-space-3);
  }

  .trail-title {
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-h2);
    line-height: var(--tp-lh-h2);
    font-weight: var(--tp-fw-bold);
  }

  .hero {
    padding: var(--tp-space-4);
    border: var(--tp-border-w-strong) solid var(--tp-text);
    border-radius: var(--tp-radius-md);
    background: var(--tp-accent-soft);
  }

  .hero-label,
  dt {
    color: var(--tp-text-muted);
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-label);
    line-height: var(--tp-lh-label);
    font-weight: var(--tp-fw-semibold);
    letter-spacing: var(--tp-tracking-label);
    text-transform: uppercase;
  }

  .hero-value {
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-hero);
    line-height: var(--tp-lh-hero);
    font-weight: var(--tp-fw-bold);
  }

  .editions {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-2);
    padding: var(--tp-space-3) var(--tp-space-4);
    border: var(--tp-border-w) solid var(--tp-border);
    border-radius: var(--tp-radius-md);
    background: var(--tp-surface);
  }

  .card:nth-child(even) {
    background: var(--tp-surface-alt);
  }

  .year {
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-h2);
    line-height: var(--tp-lh-h2);
    font-weight: var(--tp-fw-bold);
  }

  .vals {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
    gap: var(--tp-space-2) var(--tp-space-4);
    margin: 0;
  }

  dd {
    margin: 0;
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-stat);
    line-height: var(--tp-lh-stat);
    font-weight: var(--tp-fw-bold);
    font-variant-numeric: tabular-nums;
  }

  dd.sub {
    color: var(--tp-text-muted);
    font-family: var(--tp-font-text);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
    font-weight: var(--tp-fw-regular);
  }

  .you dd:not(.sub) {
    color: var(--tp-accent-text);
  }
</style>
