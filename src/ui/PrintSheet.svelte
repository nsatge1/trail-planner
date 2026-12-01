<script lang="ts">
  import { formatKm, formatMeters } from '../core/format/number';
  import {
    formatClockCompact,
    formatClockLabel,
    formatDuration,
    parseClock,
  } from '../core/format/time';
  import { profilePath } from '../core/plan/profile-svg';
  import { chunkRows, shortName, type PlanRow } from '../core/plan/table';
  import type { RaceInfo } from '../core/save';
  import { marginLevel, type RacePlan } from '../core/time/plan';
  import type { Track, TrackStats } from '../core/types';

  interface Props {
    race: RaceInfo;
    track: Track;
    stats: TrackStats;
    plan: RacePlan;
    rows: PlanRow[];
    startTime: string;
  }

  let { race, track, stats, plan, rows, startTime }: Props = $props();

  /** Bracelet : lignes par bande (bande ≤ 250 mm de haut, design.md §6.2). */
  const ROWS_PER_BAND = 20;
  /** A4 : au-delà, on resserre pour tenir sur une page. */
  const DENSE_ROWS = 24;

  const PROFILE_W = 1000;
  const PROFILE_H = 100;

  const NONE = '—';
  const SIGN = { ok: '✓', tight: '!', late: '×' } as const;

  /** Marge en texte seul (impression noir et blanc) : "✓ +45", "× −8". */
  function marginText(m: number | null): string {
    if (m === null) return NONE;
    const r = Math.round(m);
    return `${SIGN[marginLevel(m)]} ${r < 0 ? '−' : '+'}${Math.abs(r)}`;
  }

  const fmtDate = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  let dateLabel = $derived(race.date ? fmtDate.format(new Date(`${race.date}T00:00:00Z`)) : null);
  let profile = $derived(profilePath(track, PROFILE_W, PROFILE_H));
  let total = $derived(stats.distance);
  let aidRows = $derived(rows.filter((r) => r.kind === 'aid'));
  let bands = $derived(chunkRows(rows, ROWS_PER_BAND));
  let start = $derived(formatClockLabel(parseClock(startTime) ?? 0));
</script>

<div class="tp-print" aria-hidden="true">
  <!-- ── A4 ── -->
  <article class="tp-print-a4" class:dense={rows.length > DENSE_ROWS}>
    <header class="a4-head">
      <h1>{race.name}</h1>
      <p>
        {#if dateLabel}{dateLabel} ·
        {/if}Départ <strong>{start}</strong> · {formatKm(total, 1)} km
        {#if stats.gain !== null}· {formatMeters(stats.gain)} m D+{/if}
        · Temps prévu <strong>{formatDuration(plan.totalMin)}</strong>
        · Arrivée <strong>{formatClockLabel(rows.at(-1)?.arrival ?? 0)}</strong>
      </p>
    </header>

    {#if profile}
      <div class="a4-profile">
        <svg viewBox="0 0 {PROFILE_W} {PROFILE_H}" preserveAspectRatio="none">
          {#each aidRows as r (r.id)}
            <line
              class="aid-line"
              x1={(r.dist / total) * PROFILE_W}
              x2={(r.dist / total) * PROFILE_W}
              y1="0"
              y2={PROFILE_H}
            />
          {/each}
          <path d={profile.path} />
        </svg>
        {#each aidRows as r (r.id)}
          <span class="aid-label" style:left="{(r.dist / total) * 100}%">{shortName(r.name)}</span>
        {/each}
        <span class="ele-range">
          {formatMeters(profile.minEle)}–{formatMeters(profile.maxEle)} m
        </span>
      </div>
    {/if}

    <table class="a4-table">
      <thead>
        <tr>
          <th class="name">Point</th>
          <th>Km</th>
          <th>D+ / D−</th>
          <th>Tronçon</th>
          <th>Cumul</th>
          <th>Heure</th>
          <th>Arrêt</th>
          <th>Barrière</th>
          <th>Marge</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as r (r.id)}
          <tr class:edge={r.kind !== 'aid'}>
            <td class="name">{r.name}</td>
            <td>{formatKm(r.dist, 1)}</td>
            <td>
              {r.gain === null || r.loss === null
                ? NONE
                : `+${formatMeters(r.gain)} / −${formatMeters(r.loss)}`}
            </td>
            <td>{r.legMin === null ? NONE : formatDuration(r.legMin)}</td>
            <td>{formatDuration(r.elapsed)}</td>
            <td class="clock">{formatClockLabel(r.arrival)}</td>
            <td>{r.kind === 'aid' && r.stopMin > 0 ? `${r.stopMin} min` : NONE}</td>
            <td>{r.cutoff === null ? NONE : formatClockLabel(r.cutoff)}</td>
            <td>{marginText(r.margin)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="a4-foot">Plan généré avec TrailPlan · estimation indicative, à ajuster le jour J</p>
  </article>

  <!-- ── Bracelet ── -->
  <div class="tp-print-bracelet">
    {#each bands as band, i (i)}
      <section class="band">
        <header class="band-head">
          <p class="band-name">{shortName(race.name, 16)}</p>
          <p>Départ {start}{bands.length > 1 ? ` · ${i + 1}/${bands.length}` : ''}</p>
        </header>
        <table>
          <thead>
            <tr><th>Km</th><th>Heure</th><th>Barr.</th></tr>
          </thead>
          {#each band as r (r.id)}
            <tbody class:edge={r.kind !== 'aid'}>
              <tr class="b-name"><td colspan="3">{shortName(r.name)}</td></tr>
              <tr class="b-vals">
                <td>{formatKm(r.dist, 1)}</td>
                <td>{formatClockCompact(r.arrival)}</td>
                <td>{r.cutoff === null ? '' : formatClockCompact(r.cutoff)}</td>
              </tr>
            </tbody>
          {/each}
        </table>
      </section>
    {/each}
  </div>
</div>
