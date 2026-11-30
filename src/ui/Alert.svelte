<script lang="ts">
  import type { Snippet } from 'svelte';

  type Kind = 'info' | 'warn' | 'error' | 'success';

  interface Props {
    kind?: Kind;
    children: Snippet;
  }

  let { kind = 'info', children }: Props = $props();

  const ICONS: Record<Kind, string> = { info: 'i', warn: '!', error: '×', success: '✓' };
</script>

<div class="alert alert-{kind}" role={kind === 'error' ? 'alert' : 'status'}>
  <span class="icon" aria-hidden="true">{ICONS[kind]}</span>
  <p>{@render children()}</p>
</div>

<style>
  .alert {
    display: flex;
    gap: var(--tp-space-3);
    align-items: flex-start;
    padding: var(--tp-space-3) var(--tp-space-4);
    border-left: 4px solid var(--alert-edge);
    border-radius: var(--tp-radius-md);
    background: var(--alert-bg);
    color: var(--tp-text);
  }

  .icon {
    flex: none;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: var(--tp-radius-pill);
    background: var(--alert-edge);
    color: var(--tp-surface);
    font-family: var(--tp-font-display);
    font-weight: var(--tp-fw-bold);
    font-size: var(--tp-fs-label);
    line-height: 1;
  }

  .alert-info {
    --alert-bg: var(--tp-surface-alt);
    --alert-edge: var(--tp-text);
  }
  .alert-warn {
    --alert-bg: var(--tp-warn-soft);
    --alert-edge: var(--tp-warn);
  }
  .alert-error {
    --alert-bg: var(--tp-danger-soft);
    --alert-edge: var(--tp-danger);
  }
  .alert-success {
    --alert-bg: var(--tp-ok-soft);
    --alert-edge: var(--tp-ok);
  }
</style>
