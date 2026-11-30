<script lang="ts">
  import { MAX_AID_OFFSET } from '../core/aid/place';
  import { formatKm, formatMeters, parseDecimal } from '../core/format/number';
  import type { AidStation } from '../core/types';
  import type { AidPatch } from '../state/course.svelte';
  import Alert from './Alert.svelte';

  interface Props {
    aid: AidStation;
    totalDist: number;
    onchange: (patch: AidPatch) => void;
    onremove: () => void;
  }

  let { aid, totalDist, onchange, onremove }: Props = $props();

  const kmOf = (dist: number) => formatKm(dist, 2);

  // Brouillon du km : on ne valide qu'à la sortie du champ (sinon la liste se retrie en tapant).
  let kmDraft = $state('');
  let kmError = $state<string | null>(null);
  $effect(() => {
    kmDraft = kmOf(aid.dist);
    kmError = null;
  });

  function commitKm() {
    const km = parseDecimal(kmDraft);
    if (km === null) {
      kmError = 'Saisis un nombre, par exemple 14,7.';
      return;
    }
    if (km < 0 || km * 1000 > totalDist) {
      kmError = `Entre 0 et ${kmOf(totalDist)} km.`;
      return;
    }
    kmError = null;
    onchange({ dist: km * 1000 });
  }

  function commitStop(e: Event & { currentTarget: HTMLInputElement }) {
    const v = parseDecimal(e.currentTarget.value);
    if (v !== null && v >= 0) onchange({ stopMin: v });
    else e.currentTarget.value = String(aid.stopMin);
  }

  let offTrack = $derived(aid.source === 'gpx' && aid.offset > MAX_AID_OFFSET);
</script>

<li class="aid">
  <div class="head">
    <div class="field name">
      <label class="field-label" for="{aid.id}-name">Nom</label>
      <input
        id="{aid.id}-name"
        class="input"
        type="text"
        value={aid.name}
        onchange={(e) => onchange({ name: e.currentTarget.value })}
      />
    </div>
    <button type="button" class="btn btn-danger remove" onclick={onremove}>
      <span aria-hidden="true">×</span>
      <span class="remove-text">Supprimer</span>
      <span class="visually-hidden">le ravito {aid.name}</span>
    </button>
  </div>

  <div class="fields">
    <div class="field">
      <label class="field-label" for="{aid.id}-km">Km</label>
      <div class="input-wrap">
        <input
          id="{aid.id}-km"
          class="input"
          type="text"
          inputmode="decimal"
          bind:value={kmDraft}
          aria-invalid={kmError !== null}
          aria-describedby={kmError ? `${aid.id}-km-err` : undefined}
          onchange={commitKm}
          onkeydown={(e) => e.key === 'Enter' && commitKm()}
        />
        <span class="input-unit">km</span>
      </div>
    </div>

    <div class="field">
      <label class="field-label" for="{aid.id}-stop">Arrêt</label>
      <div class="input-wrap">
        <input
          id="{aid.id}-stop"
          class="input"
          type="number"
          inputmode="numeric"
          min="0"
          step="1"
          value={aid.stopMin}
          onchange={commitStop}
        />
        <span class="input-unit">min</span>
      </div>
    </div>

    <div class="field">
      <label class="field-label" for="{aid.id}-cutoff">Barrière</label>
      <input
        id="{aid.id}-cutoff"
        class="input"
        type="time"
        value={aid.cutoff ?? ''}
        onchange={(e) => onchange({ cutoff: e.currentTarget.value || null })}
      />
    </div>
  </div>

  {#if kmError}
    <p class="field-error" id="{aid.id}-km-err">{kmError}</p>
  {/if}

  {#if offTrack}
    <Alert kind="warn">
      Ce point du GPX est à {formatMeters(aid.offset)} m de la trace : vérifie son km.
    </Alert>
  {/if}
</li>

<style>
  .aid {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-3);
    padding: var(--tp-space-4);
    border: var(--tp-border-w) solid var(--tp-border);
    border-radius: var(--tp-radius-lg);
    background: var(--tp-surface);
  }

  .head {
    display: flex;
    align-items: flex-end;
    gap: var(--tp-space-3);
  }

  .name {
    flex: 1;
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--tp-space-3);
  }

  .remove {
    padding-inline: var(--tp-space-4);
  }

  /* Très petit écran : icône seule (le nom accessible reste complet). */
  @media (max-width: 379px) {
    .remove-text {
      display: none;
    }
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
