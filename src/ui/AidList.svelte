<script lang="ts">
  import { formatKm, parseDecimal } from '../core/format/number';
  import type { AidTiming } from '../core/time/plan';
  import type { AidStation } from '../core/types';
  import type { AidPatch } from '../state/course.svelte';
  import AidRow from './AidRow.svelte';

  interface Props {
    aids: AidStation[];
    totalDist: number;
    schedule?: AidTiming[];
    onadd: (name: string, dist: number) => void;
    onchange: (id: string, patch: AidPatch) => void;
    onremove: (id: string) => void;
  }

  let { aids, totalDist, schedule = [], onadd, onchange, onremove }: Props = $props();

  let timingById = $derived(new Map(schedule.map((t) => [t.id, t])));

  let newName = $state('');
  let newKm = $state('');
  let addError = $state<string | null>(null);

  function add(e: SubmitEvent) {
    e.preventDefault();
    const km = parseDecimal(newKm);
    if (km === null || km < 0 || km * 1000 > totalDist) {
      addError = `Saisis un km entre 0 et ${formatKm(totalDist)}.`;
      return;
    }
    addError = null;
    onadd(newName, km * 1000);
    newName = '';
    newKm = '';
  }
</script>

{#if aids.length === 0}
  <p class="empty">
    Aucun ravito. Ajoute-les ci-dessous (nom + km), ou utilise un GPX qui contient ses points de
    ravitaillement.
  </p>
{:else}
  <ul class="list">
    {#each aids as aid (aid.id)}
      <AidRow
        {aid}
        {totalDist}
        timing={timingById.get(aid.id)}
        onchange={(patch) => onchange(aid.id, patch)}
        onremove={() => onremove(aid.id)}
      />
    {/each}
  </ul>
{/if}

<form class="add" onsubmit={add} novalidate>
  <div class="field">
    <label class="field-label" for="aid-new-name">Nom</label>
    <input
      id="aid-new-name"
      class="input"
      type="text"
      placeholder="Ravito {aids.length + 1}"
      bind:value={newName}
    />
  </div>
  <div class="field">
    <label class="field-label" for="aid-new-km">Km</label>
    <div class="input-wrap">
      <input
        id="aid-new-km"
        class="input"
        type="text"
        inputmode="decimal"
        bind:value={newKm}
        aria-invalid={addError !== null}
        aria-describedby={addError ? 'aid-new-err' : undefined}
      />
      <span class="input-unit">km</span>
    </div>
  </div>
  <button type="submit" class="btn btn-secondary">Ajouter un ravito</button>
  {#if addError}
    <p class="field-error full" id="aid-new-err">{addError}</p>
  {/if}
</form>

<style>
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .empty {
    color: var(--tp-text-subtle);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
  }

  .add {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    align-items: end;
    gap: var(--tp-space-3);
    padding-top: var(--tp-space-4);
    border-top: var(--tp-border-w) solid var(--tp-border);
  }

  .add .btn {
    grid-column: 1 / -1;
  }

  .full {
    grid-column: 1 / -1;
  }

  @media (min-width: 720px) {
    .add {
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto;
    }
    .add .btn {
      grid-column: auto;
    }
  }
</style>
