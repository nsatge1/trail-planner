<script lang="ts">
  import { formatClockLabel, formatDuration, formatSignedDuration } from '../core/format/time';
  import { finishClock, type PlanResult } from '../core/time/plan';
  import Alert from './Alert.svelte';

  interface Props {
    result: PlanResult;
    startTime: string;
  }

  let { result, startTime }: Props = $props();

  let plan = $derived(result.ok ? result.plan : null);
  /** Cible − estimé : positif = la cible est plus lente que ce que l'allure annonce. */
  let gap = $derived(
    plan && plan.targetMin !== null && plan.estimateMin !== null
      ? plan.targetMin - plan.estimateMin
      : null,
  );
</script>

{#if !result.ok}
  {#if result.error}
    <Alert kind="error">{result.error}</Alert>
  {:else}
    <p class="empty">
      Saisis ton allure sur le plat ou un temps cible pour obtenir les heures de passage.
    </p>
  {/if}
{:else if plan}
  <div class="summary" aria-live="polite">
    <div class="main">
      <p class="label">Temps du plan</p>
      <p class="hero" data-testid="plan-total">{formatDuration(plan.totalMin)}</p>
      <p class="sub">
        Arrivée prévue <strong data-testid="plan-finish">
          {formatClockLabel(finishClock(plan, startTime))}
        </strong>
        · fixé par {plan.basis === 'target' ? 'ton temps cible' : 'ton allure sur le plat'}
      </p>
    </div>

    <dl class="facts">
      <div>
        <dt>Estimé (allure)</dt>
        <dd data-testid="plan-estimate">
          {plan.estimateMin === null ? '—' : formatDuration(plan.estimateMin)}
        </dd>
      </div>
      <div>
        <dt>Cible</dt>
        <dd>{plan.targetMin === null ? '—' : formatDuration(plan.targetMin)}</dd>
      </div>
      <div>
        <dt>Écart cible / estimé</dt>
        <dd data-testid="plan-gap">{gap === null ? '—' : formatSignedDuration(gap)}</dd>
      </div>
      <div>
        <dt>Arrêts</dt>
        <dd>{formatDuration(plan.stopsMin)}</dd>
      </div>
    </dl>

    {#if plan.estimateMin === null}
      <p class="note">Saisis ton allure sur le plat pour comparer avec ton temps cible.</p>
    {/if}
  </div>
{/if}

<style>
  .empty,
  .note {
    color: var(--tp-text-subtle);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
  }

  .summary {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-4);
    padding: var(--tp-space-4);
    border: var(--tp-border-w-strong) solid var(--tp-text);
    border-radius: var(--tp-radius-lg);
    background: var(--tp-surface);
  }

  .label,
  dt {
    color: var(--tp-text-subtle);
    font-size: var(--tp-fs-label);
    line-height: var(--tp-lh-label);
    font-weight: var(--tp-fw-semibold);
    letter-spacing: var(--tp-tracking-label);
    text-transform: uppercase;
  }

  .hero {
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-hero);
    line-height: var(--tp-lh-hero);
    font-weight: var(--tp-fw-bold);
    font-variant-numeric: tabular-nums;
  }

  .sub {
    margin-top: var(--tp-space-2);
    color: var(--tp-text-muted);
  }

  .sub strong {
    color: var(--tp-text);
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-h2);
    font-variant-numeric: tabular-nums;
  }

  .facts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--tp-space-3);
    margin: 0;
    padding-top: var(--tp-space-3);
    border-top: var(--tp-border-w) solid var(--tp-border);
  }

  dd {
    margin: 0;
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-h2);
    line-height: var(--tp-lh-h2);
    font-weight: var(--tp-fw-bold);
    font-variant-numeric: tabular-nums;
  }
</style>
