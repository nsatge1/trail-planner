<script lang="ts">
  import { formatDurationInput, formatPace, parseDuration, parsePace } from '../core/format/time';
  import { MAX_COST_FLOOR, MIN_COST_FLOOR } from '../core/time/cost';
  import { computingPace } from '../core/time/estimate';
  import { MAX_FATIGUE, type PaceSettings } from '../core/time/plan';

  interface Props {
    settings: PaceSettings;
    onchange: (patch: Partial<PaceSettings>) => void;
  }

  let { settings, onchange }: Props = $props();

  /** Allures acceptées (min/km) : au-delà, c'est une faute de frappe. */
  const PACE_MIN = 2;
  const PACE_MAX = 30;

  // Brouillons : validés à la sortie du champ (ou Entrée), pour ne pas recalculer à chaque touche.
  let paceDraft = $state('');
  let targetDraft = $state('');
  let paceError = $state<string | null>(null);
  let targetError = $state<string | null>(null);

  $effect(() => {
    paceDraft = settings.flatPace === null ? '' : formatPace(settings.flatPace);
    paceError = null;
  });
  $effect(() => {
    targetDraft = settings.targetMin === null ? '' : formatDurationInput(settings.targetMin);
    targetError = null;
  });

  function commitPace() {
    if (paceDraft.trim() === '') {
      paceError = null;
      onchange({ flatPace: null });
      return;
    }
    const pace = parsePace(paceDraft);
    if (pace === null || pace < PACE_MIN || pace > PACE_MAX) {
      paceError = 'Saisis une allure comme 6:00 (minutes:secondes par km).';
      return;
    }
    paceError = null;
    onchange({ flatPace: pace });
  }

  function commitTarget() {
    if (targetDraft.trim() === '') {
      targetError = null;
      onchange({ targetMin: null });
      return;
    }
    const min = parseDuration(targetDraft);
    if (min === null) {
      targetError = 'Saisis un temps comme 4:30 (heures:minutes).';
      return;
    }
    targetError = null;
    onchange({ targetMin: min });
  }

  const onEnter = (commit: () => void) => (e: KeyboardEvent) => {
    if (e.key === 'Enter') commit();
  };

  const fmtFactor = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
  /** Vitesse max en descente par rapport au plat, pour expliquer le plancher. */
  let downhillSpeedup = $derived(fmtFactor.format(1 / settings.costFloor));
</script>

<div class="form">
  <div class="field">
    <label class="field-label" for="pace-start">Heure de départ</label>
    <input
      id="pace-start"
      class="input"
      type="time"
      value={settings.startTime}
      onchange={(e) => e.currentTarget.value && onchange({ startTime: e.currentTarget.value })}
    />
  </div>

  <div class="field">
    <label class="field-label" for="pace-flat">Allure sur le plat</label>
    <div class="input-wrap">
      <input
        id="pace-flat"
        class="input"
        type="text"
        inputmode="text"
        autocomplete="off"
        placeholder="6:00"
        bind:value={paceDraft}
        aria-invalid={paceError !== null}
        aria-describedby="pace-flat-help"
        onchange={commitPace}
        onkeydown={onEnter(commitPace)}
      />
      <span class="input-unit">min/km</span>
    </div>
    {#if paceError}
      <p class="field-error" id="pace-flat-help">{paceError}</p>
    {:else}
      <p class="field-help" id="pace-flat-help">
        {#if settings.flatPace !== null}
          Calcul à {formatPace(computingPace(settings.flatPace))}/km (−0:06).
        {:else}
          Celle que tu tiens sur route plate, pour le temps estimé.
        {/if}
      </p>
    {/if}
  </div>

  <div class="field">
    <label class="field-label" for="pace-target">
      Temps cible <span class="opt">(facultatif)</span>
    </label>
    <div class="input-wrap">
      <input
        id="pace-target"
        class="input"
        type="text"
        inputmode="text"
        autocomplete="off"
        placeholder="4:30"
        bind:value={targetDraft}
        aria-invalid={targetError !== null}
        aria-describedby="pace-target-help"
        onchange={commitTarget}
        onkeydown={onEnter(commitTarget)}
      />
      <span class="input-unit">h:mm</span>
    </div>
    {#if targetError}
      <p class="field-error" id="pace-target-help">{targetError}</p>
    {:else}
      <p class="field-help" id="pace-target-help">S'il est saisi, c'est lui qui fixe le plan.</p>
    {/if}
  </div>

  <details class="advanced">
    <summary>Réglages avancés</summary>

    <div class="field">
      <label class="field-label" for="pace-floor">
        Descente : plancher de coût <output class="val">
          {Math.round(settings.costFloor * 100)} %
        </output>
      </label>
      <input
        id="pace-floor"
        class="range"
        type="range"
        min={MIN_COST_FLOOR}
        max={MAX_COST_FLOOR}
        step="0.05"
        value={settings.costFloor}
        aria-describedby="pace-floor-help"
        oninput={(e) => onchange({ costFloor: Number(e.currentTarget.value) })}
      />
      <p class="field-help" id="pace-floor-help">
        En descente, au plus {downhillSpeedup}× plus vite que sur le plat. Monte-le si les descentes
        sont techniques.
      </p>
    </div>

    <div class="field">
      <label class="field-label" for="pace-fatigue">
        Fatigue <output class="val">+{Math.round(settings.fatigue * 100)} %</output>
      </label>
      <input
        id="pace-fatigue"
        class="range"
        type="range"
        min="0"
        max={MAX_FATIGUE}
        step="0.01"
        value={settings.fatigue}
        aria-describedby="pace-fatigue-help"
        oninput={(e) => onchange({ fatigue: Number(e.currentTarget.value) })}
      />
      <p class="field-help" id="pace-fatigue-help">
        {settings.fatigue === 0
          ? 'Désactivée : le plan suit le profil seul.'
          : `Allure ${Math.round(settings.fatigue * 100)} % plus lente à l'arrivée qu'au départ, à pente égale.`}
      </p>
    </div>
  </details>
</div>

<style>
  .form {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--tp-space-4);
  }

  @media (min-width: 720px) {
    .form {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .advanced {
      grid-column: 1 / -1;
    }
  }

  /* Colonne de droite étroite sur ordinateur : on empile. */
  @media (min-width: 1080px) {
    .form {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .opt {
    color: var(--tp-text-subtle);
    font-weight: var(--tp-fw-regular);
  }

  .field-help {
    color: var(--tp-text-muted);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
  }

  .input-wrap .input {
    padding-right: calc(var(--tp-space-3) + 7ch);
  }

  .advanced {
    display: flex;
    flex-direction: column;
    gap: var(--tp-space-4);
    border-top: var(--tp-border-w) solid var(--tp-border);
    padding-top: var(--tp-space-3);
  }

  summary {
    display: flex;
    align-items: center;
    min-height: var(--tp-touch);
    color: var(--tp-accent-text);
    font-size: var(--tp-fs-label);
    font-weight: var(--tp-fw-semibold);
    cursor: pointer;
  }

  .advanced[open] summary {
    margin-bottom: var(--tp-space-2);
  }

  .val {
    margin-left: var(--tp-space-2);
    font-family: var(--tp-font-display);
    font-weight: var(--tp-fw-bold);
    font-variant-numeric: tabular-nums;
  }

  .range {
    width: 100%;
    min-height: var(--tp-touch);
    accent-color: var(--tp-accent);
    cursor: pointer;
  }
</style>
