<script lang="ts">
  import { formatKm, formatMeters } from '../core/format/number';
  import type { TrackStats } from '../core/types';

  interface Props {
    stats: TrackStats;
  }

  let { stats }: Props = $props();

  const NONE = '—';
  const m = (v: number | null) => (v === null ? NONE : formatMeters(v));

  let cards = $derived([
    { label: 'Distance', value: formatKm(stats.distance), unit: 'km' },
    { label: 'D+', value: m(stats.gain), unit: stats.gain === null ? '' : 'm' },
    { label: 'D−', value: m(stats.loss), unit: stats.loss === null ? '' : 'm' },
    {
      label: 'Alt. min / max',
      value: stats.minEle === null ? NONE : `${m(stats.minEle)} / ${m(stats.maxEle)}`,
      unit: stats.minEle === null ? '' : 'm',
    },
  ]);
</script>

<dl class="grid">
  {#each cards as card (card.label)}
    <div class="card">
      <dt>{card.label}</dt>
      <dd>
        <span class="value">{card.value}</span>
        {#if card.unit}<span class="unit">{card.unit}</span>{/if}
      </dd>
    </div>
  {/each}
</dl>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--tp-space-3);
    margin: 0;
  }

  @media (min-width: 720px) {
    .grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  /* À 1080 px+, la colonne de droite est étroite : on revient à 2 colonnes. */
  @media (min-width: 1080px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-1);
    padding: var(--tp-space-4);
    background: var(--tp-surface);
    border: var(--tp-border-w) solid var(--tp-border);
    border-radius: var(--tp-radius-lg);
  }

  dt {
    color: var(--tp-text-subtle);
    font-size: var(--tp-fs-label);
    line-height: var(--tp-lh-label);
    font-weight: var(--tp-fw-semibold);
    letter-spacing: var(--tp-tracking-label);
    text-transform: uppercase;
  }

  dd {
    display: flex;
    align-items: baseline;
    gap: var(--tp-space-1);
    margin: 0;
  }

  .value {
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-stat);
    line-height: var(--tp-lh-stat);
    font-weight: var(--tp-fw-bold);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .unit {
    color: var(--tp-text-subtle);
    font-size: var(--tp-fs-label);
    font-weight: var(--tp-fw-semibold);
  }
</style>
