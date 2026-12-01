<script lang="ts">
  import { formatSignedDuration } from '../core/format/time';
  import { marginLevel } from '../core/time/plan';

  interface Props {
    /** Barrière − heure de passage (min) ; null = pas de barrière. */
    margin: number | null;
  }

  let { margin }: Props = $props();

  const SIGN = { ok: '✓', tight: '!', late: '×' } as const;
  const LABEL = { ok: 'Marge confortable', tight: 'Marge serrée', late: 'Hors barrière' } as const;

  let level = $derived(margin === null ? null : marginLevel(margin));
</script>

{#if margin === null || level === null}
  <span class="none" title="Pas de barrière">—</span>
{:else}
  <span class="badge {level}" title={LABEL[level]}>
    <span aria-hidden="true">{SIGN[level]}</span>
    {formatSignedDuration(margin)}
    <span class="visually-hidden">({LABEL[level]})</span>
  </span>
{/if}

<style>
  .badge {
    display: inline-flex;
    align-items: baseline;
    gap: var(--tp-space-1);
    padding: 2px var(--tp-space-2);
    border-radius: var(--tp-radius-sm);
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-label);
    font-weight: var(--tp-fw-bold);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .ok {
    background: var(--tp-ok-soft);
    color: var(--tp-ok);
  }
  .tight {
    background: var(--tp-warn-soft);
    color: var(--tp-warn);
  }
  .late {
    background: var(--tp-danger-soft);
    color: var(--tp-danger);
  }

  .none {
    color: var(--tp-text-subtle);
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
