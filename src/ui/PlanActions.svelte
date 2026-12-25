<script lang="ts">
  import { csvFileName, planToCsv } from '../core/plan/csv';
  import type { PlanRow } from '../core/plan/table';

  interface Props {
    rows: PlanRow[];
    raceName: string;
  }

  let { rows, raceName }: Props = $props();

  function downloadCsv() {
    // BOM : Excel lit alors l'UTF-8 (accents) correctement.
    const blob = new Blob(['﻿', planToCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = csvFileName(raceName);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

<div class="actions">
  <button type="button" class="btn btn-primary" onclick={() => window.print()}>Imprimer A4</button>
  <button type="button" class="btn btn-secondary" onclick={downloadCsv}>Télécharger CSV</button>
</div>

<style>
  .actions {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--tp-space-3);
  }

  @media (min-width: 720px) {
    .actions {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
