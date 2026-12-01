/**
 * Profil d'altitude simplifié pour l'impression : un tracé SVG (le canvas d'uPlot s'imprime mal).
 * Coordonnées dans une boîte width × height ; l'altitude est échantillonnée à pas de distance régulier.
 */
import { pointAtDistance } from '../geo/along';
import type { Track } from '../types';

export interface ProfileSvg {
  /** Attribut `d` du tracé (ligne seule, pas de remplissage). */
  path: string;
  minEle: number;
  maxEle: number;
}

/** Amplitude minimale (m), comme à l'écran : une course plate ne ressemble pas à un col. */
const MIN_SPAN = 100;

export function profilePath(
  track: Track,
  width: number,
  height: number,
  samples = 300,
): ProfileSvg | null {
  if (!track.hasElevation || track.points.length < 2) return null;
  const total = track.points.at(-1)!.dist;
  const eles: number[] = [];
  for (let k = 0; k <= samples; k++) {
    eles.push(pointAtDistance(track.points, (total * k) / samples).ele ?? 0);
  }
  let min = Math.min(...eles);
  let max = Math.max(...eles);
  if (max - min < MIN_SPAN) {
    const mid = (min + max) / 2;
    min = mid - MIN_SPAN / 2;
    max = mid + MIN_SPAN / 2;
  }
  const y = (e: number) => height - ((e - min) / (max - min)) * height;
  const path = eles
    .map((e, k) => `${k === 0 ? 'M' : 'L'}${((width * k) / samples).toFixed(1)} ${y(e).toFixed(1)}`)
    .join('');
  return { path, minEle: Math.min(...eles), maxEle: Math.max(...eles) };
}
