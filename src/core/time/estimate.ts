/**
 * Temps estimé à partir de l'allure sur le plat (règle du km-effort).
 * Allures en minutes décimales par km (6:00/km = 6.0).
 */

/** Ajustement empirique retiré de l'allure sur le plat (min/km, décimal). */
export const PACE_ADJUST = 0.1;

/** km-effort = distance (km) + D+ (m) / 100. 100 m de D+ = 1 km-effort. */
export function effortKm(distanceM: number, gainM: number | null): number {
  return distanceM / 1000 + (gainM ?? 0) / 100;
}

/** Allure de calcul = allure sur le plat − 0,10 min/km. */
export function computingPace(flatPace: number): number {
  return flatPace - PACE_ADJUST;
}

/**
 * Temps estimé (min) = km-effort × allure de calcul.
 * Sans altitude (gain null), seule la distance compte.
 * Ex. 42 km, 2000 m D+, 6:00/km → 62 × 5,90 = 365,8 min (6 h 06).
 */
export function estimateMinutes(distanceM: number, gainM: number | null, flatPace: number): number {
  const pace = computingPace(flatPace);
  if (!Number.isFinite(pace) || pace <= 0) throw new RangeError(`Allure invalide : ${flatPace}`);
  return effortKm(distanceM, gainM) * pace;
}
