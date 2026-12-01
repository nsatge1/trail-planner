<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    id: string;
    title: string;
    children?: Snippet;
  }

  let { id, title, children }: Props = $props();
</script>

<section {id} class="section" aria-labelledby="{id}-title">
  <h2 id="{id}-title">{title}</h2>
  {#if children}
    {@render children()}
  {:else}
    <p class="placeholder">À venir.</p>
  {/if}
</section>

<style>
  .section {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-4);
    padding: var(--tp-space-4);
    background: var(--tp-surface);
    border: var(--tp-border-w) solid var(--tp-border);
    border-radius: var(--tp-radius-lg);
  }

  .placeholder {
    color: var(--tp-text-subtle);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
  }
</style>
