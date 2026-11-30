/**
 * Formatage des allures et durées (affichage français).
 * Les allures sont stockées en minutes décimales par km : 5.9 = 5:54/km.
 */

/** Allure décimale (min/km) → "m:ss". Ex. 5.9 → "5:54". */
export function formatPace(minPerKm: number): string {
  if (!Number.isFinite(minPerKm) || minPerKm <= 0) {
    throw new RangeError(`Allure invalide : ${minPerKm}`);
  }
  const totalSec = Math.round(minPerKm * 60);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

/**
 * Saisie d'allure → minutes décimales. Accepte "6:00", "6'00", "6.5", "6,5", "6".
 * Retourne null si la saisie est invalide.
 */
export function parsePace(input: string): number | null {
  const s = input.trim();
  const mmss = /^(\d{1,2})\s*[:'’]\s*(\d{1,2})$/.exec(s);
  if (mmss) {
    const min = Number(mmss[1]);
    const sec = Number(mmss[2]);
    if (sec >= 60) return null;
    const value = min + sec / 60;
    return value > 0 ? value : null;
  }
  if (/^\d+([.,]\d+)?$/.test(s)) {
    const value = Number(s.replace(',', '.'));
    return value > 0 ? value : null;
  }
  return null;
}

/**
 * Heure d'horloge → "HH:MM" normalisé. Accepte "14:30", "14h30", "14h", "9:05".
 * null si invalide.
 */
export function normalizeClock(input: string): string | null {
  const m = /^(\d{1,2})\s*[:hH]\s*(\d{2})?$/.exec(input.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] === undefined ? 0 : Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Durée en minutes → "6 h 06" (ou "45 min" sous une heure). Arrondi à la minute. */
export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) {
    throw new RangeError(`Durée invalide : ${minutes}`);
  }
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, '0')}`;
}
