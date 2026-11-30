/**
 * Lit un token CSS (--tp-*) calculé. Pour les librairies qui dessinent en canvas
 * (uPlot) et ne comprennent pas `var(--…)`. Les couleurs restent définies uniquement
 * dans tokens.css.
 */
export function cssVar(name: `--tp-${string}`): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
