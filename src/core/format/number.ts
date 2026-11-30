/** Formatage des nombres à la française (virgule décimale, espace fine pour les milliers). */

const cache = new Map<number, Intl.NumberFormat>();

function nf(digits: number): Intl.NumberFormat {
  let f = cache.get(digits);
  if (!f) {
    f = new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    cache.set(digits, f);
  }
  return f;
}

/** Mètres → km avec décimales. Ex. 22118 → "22,12". */
export function formatKm(meters: number, digits = 2): string {
  return nf(digits).format(meters / 1000);
}

/** Saisie décimale française ou anglaise → nombre. "14,7" → 14.7. null si invalide. */
export function parseDecimal(input: string): number | null {
  const s = input.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$|^-?\.\d+$/.test(s)) return null;
  return Number(s);
}

/** Mètres arrondis. Ex. 1240 → "1 240". */
export function formatMeters(meters: number): string {
  return nf(0).format(Math.round(meters));
}
