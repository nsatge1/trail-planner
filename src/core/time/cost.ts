/**
 * Coût énergétique de la course selon la pente (Minetti et al., 2002), en J/kg/m.
 * i est une fraction (0,10 = 10 %), bornée à ±45 %.
 */

export const MAX_GRADE = 0.45;

/** Plancher par défaut : une descente coûte au moins 75 % du plat (au plus ~1,33× plus rapide). */
export const DEFAULT_COST_FLOOR = 0.75;
export const MIN_COST_FLOOR = 0.5;
export const MAX_COST_FLOOR = 1;

export function minetti(grade: number): number {
  const i = Math.min(Math.max(grade, -MAX_GRADE), MAX_GRADE);
  return 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6;
}

/** Coût sur le plat : C(0) = 3,6. */
export const FLAT_COST = minetti(0);

/**
 * Coût avec plancher : C ≥ floor × C(0).
 * Minetti seul rend la descente à −20 % deux fois plus rapide que le plat : irréaliste en terrain technique.
 */
export function segmentCost(grade: number, floor = DEFAULT_COST_FLOOR): number {
  return Math.max(minetti(grade), floor * FLAT_COST);
}
