<script lang="ts">
  import type { RaceInfo } from '../core/save';

  interface Props {
    race: RaceInfo;
    onchange: (patch: Partial<RaceInfo>) => void;
  }

  let { race, onchange }: Props = $props();
</script>

<div class="race">
  <div class="field name">
    <label class="field-label" for="race-name">Nom de la course</label>
    <input
      id="race-name"
      class="input"
      type="text"
      value={race.name}
      onchange={(e) => onchange({ name: e.currentTarget.value })}
    />
  </div>
  <div class="field">
    <label class="field-label" for="race-date">Date <span class="opt">(facultatif)</span></label>
    <input
      id="race-date"
      class="input"
      type="date"
      value={race.date ?? ''}
      onchange={(e) => onchange({ date: e.currentTarget.value || null })}
    />
  </div>
</div>

<style>
  .race {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--tp-space-4);
  }

  @media (min-width: 720px) {
    .race {
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    }
  }

  @media (min-width: 1080px) {
    .race {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .opt {
    color: var(--tp-text-subtle);
    font-weight: var(--tp-fw-regular);
  }
</style>
