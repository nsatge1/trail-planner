<script lang="ts">
  import { gpxAccept } from './fileAccept';

  interface Props {
    /** Nom du fichier chargé : la zone se réduit en barre. */
    fileName: string | null;
    loading?: boolean;
    onfile: (file: File) => void;
  }

  let { fileName, loading = false, onfile }: Props = $props();

  const accept =
    typeof navigator === 'undefined'
      ? undefined
      : gpxAccept(navigator.userAgent, navigator.maxTouchPoints ?? 0);

  /** Écran tactile : pas de glisser-déposer, on invite à choisir le fichier. */
  const isTouch =
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;

  let dragging = $state(false);
  let input: HTMLInputElement;

  function pick(files: FileList | null | undefined) {
    const file = files?.[0];
    if (file) onfile(file);
  }

  function ondrop(e: DragEvent) {
    e.preventDefault();
    dragging = false;
    pick(e.dataTransfer?.files);
  }

  function ondragover(e: DragEvent) {
    e.preventDefault();
    dragging = true;
  }
</script>

<input
  bind:this={input}
  class="visually-hidden"
  type="file"
  {accept}
  tabindex="-1"
  aria-hidden="true"
  onchange={(e) => {
    pick(e.currentTarget.files);
    e.currentTarget.value = '';
  }}
/>

{#if fileName}
  <div
    class="bar"
    class:dragging
    role="region"
    aria-label="Fichier GPX chargé"
    {ondragover}
    ondragleave={() => (dragging = false)}
    {ondrop}
  >
    <span class="file" title={fileName}>{fileName}</span>
    <button type="button" class="btn btn-ghost" onclick={() => input.click()} disabled={loading}>
      Changer
    </button>
  </div>
{:else}
  <div
    class="zone"
    class:dragging
    role="region"
    aria-label="Zone de dépôt du fichier GPX"
    {ondragover}
    ondragleave={() => (dragging = false)}
    {ondrop}
    aria-busy={loading}
  >
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 16V4m0 0l-5 5m5-5l5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <p class="hint">
      {loading
        ? 'Lecture du fichier…'
        : isTouch
          ? 'Choisis le fichier GPX de ta course'
          : 'Glisse ton fichier GPX ici'}
    </p>
    <button
      type="button"
      class="btn btn-secondary"
      onclick={() => input.click()}
      disabled={loading}
    >
      Choisir un fichier
    </button>
  </div>
{/if}

<style>
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .zone {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--tp-space-3);
    min-height: 160px;
    padding: var(--tp-space-5);
    border: var(--tp-border-w-strong) dashed var(--tp-border-strong);
    border-radius: var(--tp-radius-lg);
    background: var(--tp-surface);
    text-align: center;
    transition:
      border-color var(--tp-duration) var(--tp-ease),
      background-color var(--tp-duration) var(--tp-ease);
  }

  .zone.dragging,
  .bar.dragging {
    border-style: solid;
    border-color: var(--tp-accent-text);
    background: var(--tp-accent-soft);
  }

  .icon {
    width: 32px;
    height: 32px;
    color: var(--tp-text-muted);
  }

  .hint {
    font-weight: var(--tp-fw-semibold);
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--tp-space-3);
    min-height: var(--tp-touch);
    padding-left: var(--tp-space-4);
    border: var(--tp-border-w-strong) solid var(--tp-border-strong);
    border-radius: var(--tp-radius-md);
    background: var(--tp-surface);
  }

  .file {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: var(--tp-fw-semibold);
  }
</style>
