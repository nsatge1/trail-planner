<script lang="ts">
  import { formatKm, formatMeters } from '../core/format/number';
  import { formatClockLabel, formatDuration } from '../core/format/time';
  import type { PlanRow } from '../core/plan/table';
  import MarginBadge from './MarginBadge.svelte';

  interface Props {
    rows: PlanRow[];
  }

  let { rows }: Props = $props();

  const NONE = '—';
  const dplus = (r: PlanRow) =>
    r.gain === null || r.loss === null
      ? NONE
      : `+${formatMeters(r.gain)} / −${formatMeters(r.loss)}`;
  const leg = (r: PlanRow) => (r.legMin === null ? NONE : formatDuration(r.legMin));
</script>

<!-- Largeur du conteneur (et non de l'écran) : la colonne de droite est étroite sur ordinateur. -->
<div class="plan">
  <table class="table" data-testid="plan-table">
    <thead>
      <tr>
        <th scope="col" class="name">Point</th>
        <th scope="col">Km</th>
        <th scope="col">D+ / D−</th>
        <th scope="col">Tronçon</th>
        <th scope="col">Cumul</th>
        <th scope="col">Heure</th>
        <th scope="col">Barrière</th>
        <th scope="col">Marge</th>
      </tr>
    </thead>
    <tbody>
      {#each rows as r (r.id)}
        <tr class:edge={r.kind !== 'aid'}>
          <th scope="row" class="name">{r.name}</th>
          <td>{formatKm(r.dist, 1)}</td>
          <td>{dplus(r)}</td>
          <td>{leg(r)}</td>
          <td>{formatDuration(r.elapsed)}</td>
          <td class="clock">{formatClockLabel(r.arrival)}</td>
          <td>{r.cutoff === null ? NONE : formatClockLabel(r.cutoff)}</td>
          <td>
            {#if r.kind === 'aid'}<MarginBadge margin={r.margin} />{:else}{NONE}{/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>

  <ol class="cards" data-testid="plan-cards">
    {#each rows as r (r.id)}
      <li class="card" class:edge={r.kind !== 'aid'}>
        <div class="top">
          <div>
            <p class="c-name">{r.name}</p>
            <p class="c-km">Km {formatKm(r.dist, 1)}</p>
          </div>
          <p class="clock">{formatClockLabel(r.arrival)}</p>
        </div>
        <p class="line">
          <span>{dplus(r)}</span>
          {#if r.legMin !== null}<span>· tronçon {leg(r)}</span>{/if}
          <span>· cumul {formatDuration(r.elapsed)}</span>
        </p>
        {#if r.kind === 'aid' && (r.cutoff !== null || r.stopMin > 0)}
          <p class="line">
            {#if r.stopMin > 0}<span>Arrêt {r.stopMin} min</span>{/if}
            {#if r.cutoff !== null}
              <span>Barrière {formatClockLabel(r.cutoff)}</span>
              <MarginBadge margin={r.margin} />
            {/if}
          </p>
        {/if}
      </li>
    {/each}
  </ol>
</div>

<style>
  .plan {
    container-type: inline-size;
  }

  /* ── Cartes (étroit) ── */

  .table {
    display: none;
  }

  .cards {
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
    gap: var(--tp-space-1);
    padding: var(--tp-space-3) var(--tp-space-4);
    border: var(--tp-border-w) solid var(--tp-border);
    border-radius: var(--tp-radius-md);
    background: var(--tp-surface);
  }

  .card:nth-child(even) {
    background: var(--tp-surface-alt);
  }

  .card.edge {
    border: var(--tp-border-w-strong) solid var(--tp-text);
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--tp-space-3);
  }

  .c-name {
    font-weight: var(--tp-fw-semibold);
  }

  .c-km,
  .line {
    color: var(--tp-text-muted);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
    font-variant-numeric: tabular-nums;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--tp-space-1) var(--tp-space-2);
  }

  .clock {
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-stat);
    line-height: var(--tp-lh-stat);
    font-weight: var(--tp-fw-bold);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* ── Tableau (large) ── */

  @container (min-width: 720px) {
    .cards {
      display: none;
    }

    .table {
      display: table;
      width: 100%;
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }

    thead th {
      padding: var(--tp-space-2);
      border-bottom: var(--tp-border-w-strong) solid var(--tp-text);
      color: var(--tp-text-subtle);
      font-family: var(--tp-font-display);
      font-size: var(--tp-fs-label);
      font-weight: var(--tp-fw-semibold);
      letter-spacing: var(--tp-tracking-label);
      text-align: right;
      text-transform: uppercase;
      white-space: nowrap;
    }

    tbody th,
    td {
      height: var(--tp-touch);
      padding: var(--tp-space-1) var(--tp-space-2);
      border-bottom: var(--tp-border-w) solid var(--tp-border);
      text-align: right;
      white-space: nowrap;
    }

    tbody tr:nth-child(even) {
      background: var(--tp-surface-alt);
    }

    .name {
      text-align: left;
      white-space: normal;
    }

    tbody th {
      font-weight: var(--tp-fw-semibold);
    }

    tr.edge th,
    tr.edge td {
      font-weight: var(--tp-fw-bold);
    }
  }
</style>
