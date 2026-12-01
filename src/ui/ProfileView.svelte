<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import uPlot from 'uplot';
  import 'uplot/dist/uPlot.min.css';
  import { pointAtDistance } from '../core/geo/along';
  import { formatMeters } from '../core/format/number';
  import type { AidStation, Track } from '../core/types';
  import { cssVar } from './css';

  interface Props {
    track: Track;
    aids: AidStation[];
    hoverDist: number | null;
    onhover: (dist: number | null) => void;
    /** Pente et heure de passage au point survolé (déjà formatées) ; null = inconnu. */
    info?: (dist: number) => { grade: string | null; time: string | null };
  }

  let { track, aids, hoverDist, onhover, info }: Props = $props();

  /** Nom court des ravitos sur le profil (design.md §5.9). */
  const AID_LABEL_MAX = 10;
  /** Écart minimal (px CSS) entre deux étiquettes, sinon la seconde est masquée. */
  const AID_LABEL_GAP = 48;
  /** Ravitos à dessiner : mis à jour par un effet, lus par le hook `draw` d'uPlot. */
  let aidMarks: { km: number; label: string }[] = [];

  /** Amplitude verticale minimale (m) : une course plate ne doit pas ressembler à un col. */
  const MIN_Y_SPAN = 100;

  const fmtKm = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
  const fmtKmPrecise = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  let wrap: HTMLDivElement;
  let plot = $state.raw<uPlot>();
  /** Vrai quand la souris ou le doigt est sur le profil : lui seul émet alors le survol. */
  let userDriven = false;
  /** Dernière valeur émise ou reçue, pour ne pas renvoyer un survol inchangé. */
  let lastEmitted: number | null = null;
  let tooltip = $state<{
    x: number;
    km: string;
    ele: string;
    grade: string | null;
    time: string | null;
  } | null>(null);

  function height(): number {
    return Number.parseInt(cssVar('--tp-profile-h'), 10) || 160;
  }

  function build(t: Track): uPlot {
    const xs = t.points.map((p) => p.dist / 1000);
    const ys = t.points.map((p) => p.ele ?? 0);
    const axisFont = `${cssVar('--tp-fs-small')} ${cssVar('--tp-font-text')}`;
    const axisColor = cssVar('--tp-text-subtle');
    const grid = { stroke: cssVar('--tp-border'), width: 1 };

    const opts: uPlot.Options = {
      width: wrap.clientWidth,
      height: height(),
      legend: { show: false },
      padding: [8, 8, 0, 0],
      scales: {
        x: { time: false },
        y: {
          range: (_u, min, max) => {
            const mid = (min + max) / 2;
            const half = Math.max((max - min) * 0.55, MIN_Y_SPAN / 2);
            return [Math.floor(mid - half), Math.ceil(mid + half)];
          },
        },
      },
      cursor: {
        y: false,
        points: { show: false },
        drag: { x: false, y: false },
      },
      axes: [
        {
          font: axisFont,
          stroke: axisColor,
          grid,
          ticks: { show: false },
          values: (_u, vals) => vals.map((v) => fmtKm.format(v)),
        },
        {
          font: axisFont,
          stroke: axisColor,
          grid,
          ticks: { show: false },
          size: 56,
          values: (_u, vals) => vals.map((v) => `${formatMeters(v)} m`),
        },
      ],
      series: [
        {},
        {
          stroke: cssVar('--tp-accent-text'),
          width: 2,
          fill: cssVar('--tp-accent-soft'),
          points: { show: false },
        },
      ],
      hooks: {
        draw: [drawAids],
        // Attention : uPlot appelle ce hook en différé (micro-tâche), y compris
        // à l'initialisation et quand on place le curseur depuis le code.
        setCursor: [
          (u) => {
            const left = u.cursor.left ?? -1;
            if (left < 0) {
              tooltip = null;
              return;
            }
            const p = pointAtDistance(t.points, u.posToVal(left, 'x') * 1000);
            const extra = info?.(p.dist);
            tooltip = {
              x: left,
              km: fmtKmPrecise.format(p.dist / 1000),
              ele: p.ele === null ? '—' : formatMeters(p.ele),
              grade: extra?.grade ?? null,
              time: extra?.time ?? null,
            };
            // Seul un vrai pointeur sur le profil émet un survol.
            if (userDriven) emit(p.dist);
          },
        ],
      },
    };

    const u = new uPlot(opts, [xs, ys], wrap);

    u.over.addEventListener('mouseenter', () => (userDriven = true));
    u.over.addEventListener('mouseleave', () => {
      userDriven = false;
      emit(null);
    });

    // Mobile : glisser le doigt horizontalement parcourt le profil.
    const scrub = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      userDriven = true;
      const rect = u.over.getBoundingClientRect();
      const left = Math.min(Math.max(touch.clientX - rect.left, 0), rect.width);
      u.setCursor({ left, top: 0 });
    };
    u.over.addEventListener('touchstart', scrub, { passive: true });
    u.over.addEventListener('touchmove', scrub, { passive: true });
    // Le doigt levé, le point reste affiché pour pouvoir le lire.
    u.over.addEventListener('touchend', () => (userDriven = false), { passive: true });
    return u;
  }

  /** Lignes verticales pointillées + nom court des ravitos (en pixels canvas). */
  function drawAids(u: uPlot) {
    if (aidMarks.length === 0) return;
    const ctx = u.ctx;
    const r = uPlot.pxRatio;
    const { top, height: h } = u.bbox;
    const fontPx = (Number.parseInt(cssVar('--tp-fs-small'), 10) || 14) * r;
    const color = cssVar('--tp-text');
    let lastLabelX = -Infinity;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = r;
    ctx.setLineDash([4 * r, 3 * r]);
    ctx.font = `${cssVar('--tp-fw-bold')} ${fontPx}px ${cssVar('--tp-font-display')}`;
    ctx.textBaseline = 'top';
    for (const m of aidMarks) {
      const x = Math.round(u.valToPos(m.km, 'x', true));
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + h);
      ctx.stroke();
      if (x - lastLabelX >= AID_LABEL_GAP * r) {
        ctx.fillText(m.label, x + 3 * r, top + 2 * r);
        lastLabelX = x;
      }
    }
    ctx.restore();
  }

  /** N'émet que les changements réels. */
  function emit(dist: number | null) {
    if (dist === lastEmitted) return;
    lastEmitted = dist;
    onhover(dist);
  }

  onMount(() => {
    const ro = new ResizeObserver(() =>
      plot?.setSize({ width: wrap.clientWidth, height: height() }),
    );
    ro.observe(wrap);
    return () => ro.disconnect();
  });

  // Reconstruit le graphique quand la trace change — et uniquement dans ce cas.
  $effect(() => {
    const t = track;
    const u = untrack(() => build(t));
    plot = u;
    return () => u.destroy();
  });

  // Ravitos : simple redessin, sans reconstruire le graphique.
  $effect(() => {
    aidMarks = aids.map((a) => ({
      km: a.dist / 1000,
      label: a.name.length > AID_LABEL_MAX ? `${a.name.slice(0, AID_LABEL_MAX - 1)}…` : a.name,
    }));
    plot?.redraw(false);
  });

  // Survol venu de la carte → curseur du profil.
  $effect(() => {
    const u = plot;
    const d = hoverDist;
    if (!u || userDriven) return; // le profil est lui-même la source du survol
    lastEmitted = d;
    if (d === null) u.setCursor({ left: -10, top: -10 });
    else u.setCursor({ left: u.valToPos(d / 1000, 'x'), top: 0 });
  });
</script>

<div class="profile">
  <div bind:this={wrap} class="plot" role="img" aria-label="Profil d'altitude"></div>
  {#if tooltip && plot}
    <div
      class="tooltip"
      style:left="{plot.over.offsetLeft + tooltip.x}px"
      class:flip={tooltip.x > plot.over.clientWidth / 2}
    >
      <span class="km">Km {tooltip.km}</span>
      <span class="ele">{tooltip.ele} m</span>
      {#if tooltip.grade || tooltip.time}
        <span class="extra">
          {#if tooltip.grade}<span>Pente {tooltip.grade}</span>{/if}
          {#if tooltip.time}<span>Passage <strong>{tooltip.time}</strong></span>{/if}
        </span>
      {/if}
    </div>
  {/if}
</div>

<style>
  .profile {
    position: relative;
  }

  .plot {
    width: 100%;
    min-height: var(--tp-profile-h);
  }

  /* Défilement vertical de la page conservé ; le glissement horizontal parcourt le profil. */
  .plot :global(.u-over) {
    touch-action: pan-y;
  }

  .plot :global(.u-cursor-x) {
    border-right: var(--tp-border-w) solid var(--tp-text);
  }

  .tooltip {
    position: absolute;
    top: 0;
    transform: translateX(var(--tp-space-2));
    display: flex;
    flex-direction: column;
    padding: var(--tp-space-1) var(--tp-space-2);
    background: var(--tp-surface);
    border: var(--tp-border-w) solid var(--tp-border);
    border-radius: var(--tp-radius-sm);
    box-shadow: var(--tp-shadow-float);
    pointer-events: none;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .tooltip.flip {
    transform: translateX(calc(-100% - var(--tp-space-2)));
  }

  .km {
    color: var(--tp-text-subtle);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
  }

  .extra {
    display: flex;
    flex-direction: column;
    color: var(--tp-text-muted);
    font-size: var(--tp-fs-small);
    line-height: var(--tp-lh-small);
  }

  .extra strong {
    color: var(--tp-text);
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-label);
  }

  .ele {
    font-family: var(--tp-font-display);
    font-size: var(--tp-fs-h2);
    line-height: var(--tp-lh-h2);
    font-weight: var(--tp-fw-bold);
  }
</style>
