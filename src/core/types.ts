/** Types partagés de la logique de calcul. Distances en mètres, altitudes en mètres. */

export interface TrackPoint {
  lat: number;
  lon: number;
  /** Altitude (m). null si inconnue (GPX sans altitude). */
  ele: number | null;
  /** Distance cumulée depuis le départ (m). */
  dist: number;
}

export interface Waypoint {
  name: string;
  lat: number;
  lon: number;
}

export interface Track {
  name: string | null;
  /** Élément GPX d'où vient la trace. */
  source: 'trk' | 'rte';
  points: TrackPoint[];
  waypoints: Waypoint[];
  /** false si aucun point n'a d'altitude : pas de D+ calculable. */
  hasElevation: boolean;
  /** Nombre de points dont l'altitude manquante a été interpolée. */
  interpolatedElevations: number;
}

export interface AidStation {
  id: string;
  name: string;
  /** Position le long de la trace (m). */
  dist: number;
  /** Durée d'arrêt prévue (min). */
  stopMin: number;
  /** Barrière horaire, heure d'horloge "HH:MM" ; null si aucune. */
  cutoff: string | null;
  source: 'gpx' | 'manual';
  /** Écart entre le waypoint d'origine et la trace (m). 0 pour un ravito manuel. */
  offset: number;
}

export interface TrackStats {
  /** Distance totale (m). */
  distance: number;
  /** D+ (m), null si pas d'altitude. */
  gain: number | null;
  /** D- (m), null si pas d'altitude. */
  loss: number | null;
  minEle: number | null;
  maxEle: number | null;
}
