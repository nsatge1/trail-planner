<script lang="ts">
  import L from 'leaflet';
  import 'leaflet/dist/leaflet.css';
  import { onDestroy, onMount, untrack } from 'svelte';
  import { kmMarkers, nearestOnTrack, pointAtDistance } from '../core/geo/along';
  import type { AidStation, Track } from '../core/types';

  interface Props {
    track: Track;
    aids: AidStation[];
    /** Distance survolée (m), depuis la carte ou le profil. */
    hoverDist: number | null;
    onhover: (dist: number | null) => void;
  }

  let { track, aids, hoverDist, onhover }: Props = $props();

  const AID_ICON =
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 3h10l-1.5 17a1 1 0 01-1 1h-5a1 1 0 01-1-1L7 3zm.5 6h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

  /** Au-delà de cet écart (m) entre le pointeur et la trace, on ne survole plus rien. */
  const HOVER_MAX_OFFSET = 150;

  let container: HTMLDivElement;
  let map = $state.raw<L.Map>();
  let trackLayer: L.LayerGroup | undefined;
  let hoverMarker = $state.raw<L.CircleMarker>();
  let showTouchHint = $state(false);
  let hintTimer: ReturnType<typeof setTimeout> | undefined;

  const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

  const OSM_ATTRIBUTION =
    '© <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>';

  onMount(() => {
    map = L.map(container, {
      // Mobile : un doigt fait défiler la page, deux doigts déplacent/zooment la carte.
      dragging: !isTouch,
      touchZoom: true,
      zoomControl: true,
      attributionControl: true,
    });
    map.attributionControl.setPrefix(false);

    const plan = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: OSM_ATTRIBUTION,
    });
    const relief = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 17,
      subdomains: 'abc',
      attribution: `${OSM_ATTRIBUTION}, SRTM | Style : © <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)`,
    });
    plan.addTo(map);
    L.control
      .layers({ Plan: plan, Relief: relief }, undefined, { position: 'topright' })
      .addTo(map);

    if (isTouch) {
      container.addEventListener('touchmove', onTouchMove, { passive: true });
    }

    // La carte peut changer de taille (rotation, colonne collante).
    const ro = new ResizeObserver(() => map?.invalidateSize());
    ro.observe(container);
    return () => ro.disconnect();
  });

  onDestroy(() => {
    clearTimeout(hintTimer);
    map?.remove();
  });

  function onTouchMove(e: TouchEvent) {
    if (e.touches.length !== 1) return;
    showTouchHint = true;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (showTouchHint = false), 1500);
  }

  function divIcon(className: string, html = '', size = 28): L.DivIcon {
    return L.divIcon({ className, html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
  }

  // (Re)dessine la trace quand elle change.
  $effect(() => {
    if (!map) return;
    const pts = track.points;
    const leafletMap = map;
    const latlngs = pts.map((p) => L.latLng(p.lat, p.lon));

    trackLayer?.remove();
    untrack(() => hoverMarker?.remove()); // lecture sans dépendance : on le remplace juste après
    const group = L.layerGroup();

    L.polyline(latlngs, { className: 'tp-trace-halo', interactive: false }).addTo(group);
    L.polyline(latlngs, { className: 'tp-trace', interactive: false }).addTo(group);

    // Zone de survol large et invisible : une trace de 5 px est trop fine pour la souris.
    const hit = L.polyline(latlngs, { className: 'tp-trace-hit', weight: 24, opacity: 0 });
    hit.on('mousemove', (e: L.LeafletMouseEvent) => {
      const n = nearestOnTrack(pts, e.latlng.lat, e.latlng.lng);
      onhover(n.offset <= HOVER_MAX_OFFSET ? n.dist : null);
    });
    hit.on('mouseout', () => onhover(null));
    hit.addTo(group);

    for (const m of kmMarkers(pts)) {
      L.marker([m.lat, m.lon], {
        icon: divIcon('tp-km', String(m.km)),
        keyboard: false,
        title: `Km ${m.km}`,
      }).addTo(group);
    }

    const start = pts[0]!;
    const end = pts.at(-1)!;
    L.marker([end.lat, end.lon], {
      icon: divIcon('tp-finish', '', 24),
      title: 'Arrivée',
      keyboard: false,
    }).addTo(group);
    L.marker([start.lat, start.lon], {
      icon: divIcon('tp-start', '', 16),
      title: 'Départ',
      keyboard: false,
    }).addTo(group);

    hoverMarker = L.circleMarker([start.lat, start.lon], {
      className: 'tp-hover',
      radius: 7,
      interactive: false,
    });

    group.addTo(leafletMap);
    trackLayer = group;
    leafletMap.fitBounds(L.latLngBounds(latlngs), { padding: [24, 24] });
  });

  // Ravitos : redessinés seuls quand la liste change (la trace ne bouge pas).
  $effect(() => {
    if (!map) return;
    const pts = track.points;
    const group = L.layerGroup();
    for (const a of aids) {
      const p = pointAtDistance(pts, a.dist);
      L.marker([p.lat, p.lon], {
        icon: divIcon('tp-aid', AID_ICON, 28),
        title: a.name,
        alt: a.name,
        keyboard: false,
        zIndexOffset: 500,
      })
        .bindTooltip(a.name, { direction: 'top', offset: [0, -16] })
        .addTo(group);
    }
    group.addTo(map);
    return () => group.remove();
  });

  // Point de survol synchronisé.
  $effect(() => {
    if (!map || !hoverMarker) return;
    if (hoverDist === null) {
      hoverMarker.remove();
      return;
    }
    const p = pointAtDistance(track.points, hoverDist);
    hoverMarker.setLatLng([p.lat, p.lon]);
    if (!map.hasLayer(hoverMarker)) hoverMarker.addTo(map);
  });
</script>

<div class="map-wrap">
  <div bind:this={container} class="map" role="region" aria-label="Carte de la trace"></div>
  {#if showTouchHint}
    <p class="touch-hint" aria-live="polite">Utilise deux doigts pour déplacer la carte</p>
  {/if}
</div>

<style>
  .map-wrap {
    position: relative;
  }

  .map {
    height: var(--tp-map-h);
    border-radius: var(--tp-radius-md);
    border: var(--tp-border-w) solid var(--tp-border);
    background: var(--tp-surface-alt);
    font-family: var(--tp-font-text);
  }

  .touch-hint {
    position: absolute;
    inset: 0;
    z-index: 1000;
    display: grid;
    place-items: center;
    margin: 0;
    padding: var(--tp-space-4);
    border-radius: var(--tp-radius-md);
    background: color-mix(in srgb, var(--tp-text) 55%, transparent);
    color: var(--tp-surface);
    font-weight: var(--tp-fw-semibold);
    text-align: center;
    pointer-events: none;
  }

  /* ── Leaflet : éléments dessinés (design.md §5.8) ───────────── */

  .map :global(.tp-trace-halo) {
    stroke: var(--tp-paper-0);
    stroke-width: 9px;
    fill: none;
  }

  .map :global(.tp-trace) {
    stroke: var(--tp-accent);
    stroke-width: 5px;
    fill: none;
  }

  .map :global(.tp-trace-hit) {
    cursor: crosshair;
  }

  .map :global(.tp-hover) {
    fill: var(--tp-accent);
    fill-opacity: 1;
    stroke: var(--tp-text);
    stroke-width: 3px;
  }

  .map :global(.tp-km) {
    display: grid;
    place-items: center;
    background: var(--tp-surface);
    border: var(--tp-border-w-strong) solid var(--tp-text);
    border-radius: var(--tp-radius-pill);
    color: var(--tp-text);
    font-family: var(--tp-font-display);
    font-weight: var(--tp-fw-bold);
    font-size: var(--tp-fs-small);
    line-height: 1;
  }

  .map :global(.tp-aid) {
    display: grid;
    place-items: center;
    background: var(--tp-text);
    border: var(--tp-border-w-strong) solid var(--tp-paper-0);
    border-radius: var(--tp-radius-pill);
    color: var(--tp-paper-0);
    box-shadow: var(--tp-shadow-float);
  }

  .map :global(.tp-start) {
    background: var(--tp-ok);
    border: 3px solid var(--tp-paper-0);
    border-radius: var(--tp-radius-pill);
    box-shadow: var(--tp-shadow-float);
  }

  /* Drapeau à damier noir et blanc */
  .map :global(.tp-finish) {
    border: var(--tp-border-w-strong) solid var(--tp-text);
    border-radius: var(--tp-radius-sm);
    background-color: var(--tp-paper-0);
    background-image: conic-gradient(
      var(--tp-text) 25%,
      transparent 0 50%,
      var(--tp-text) 0 75%,
      transparent 0
    );
    background-size: 10px 10px;
    box-shadow: var(--tp-shadow-float);
  }

  .map :global(.leaflet-control-attribution) {
    font-size: var(--tp-fs-small);
  }
</style>
