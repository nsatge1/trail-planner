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
 * Saisie d'allure → minutes décimales. Accepte "6:00", "6'00", "6", et les décimales "6,5" / "6.5".
 * Deux chiffres après le point ou la virgule sont des secondes, comme l'écrivent les coureurs :
 * "5,30" = 5:30/km (et non 5,3 min). Retourne null si la saisie est invalide.
 */
export function parsePace(input: string): number | null {
  const s = input.trim();
  const mmss = /^(\d{1,2})\s*[:'’]\s*(\d{1,2})$/.exec(s) ?? /^(\d{1,2})[.,](\d{2})$/.exec(s);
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

/** "HH:MM" (ou "14h30") → minutes depuis minuit. null si invalide. */
export function parseClock(input: string): number | null {
  const n = normalizeClock(input);
  if (n === null) return null;
  return Number(n.slice(0, 2)) * 60 + Number(n.slice(3));
}

/**
 * Minutes depuis minuit du jour de départ → heure "HH:MM" + jour (0 = jour du départ).
 * Arrondi à la minute. Ex. 1530 → { time: "01:30", day: 1 }.
 */
export function formatClock(minutes: number): { time: string; day: number } {
  const total = Math.round(minutes);
  const day = Math.floor(total / 1440);
  const t = total - day * 1440;
  const hh = String(Math.floor(t / 60)).padStart(2, '0');
  const mm = String(t % 60).padStart(2, '0');
  return { time: `${hh}:${mm}`, day };
}

/**
 * Saisie d'une durée → minutes. Accepte "4:30", "4h30", "4 h 30", "4h", "4" (heures),
 * "12:30:00" (h:mm:ss). null si invalide ou nulle.
 */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase();
  const hms = /^(\d{1,3})\s*[:h]\s*(\d{1,2})?\s*(?:[:m']\s*(\d{1,2})?\s*(?:s)?)?$/.exec(s);
  const hoursOnly = /^\d{1,3}([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) * 60 : null;
  let value: number | null = hoursOnly;
  if (hms) {
    const h = Number(hms[1]);
    const m = hms[2] === undefined ? 0 : Number(hms[2]);
    const sec = hms[3] === undefined ? 0 : Number(hms[3]);
    if (m >= 60 || sec >= 60) return null;
    value = h * 60 + m + sec / 60;
  }
  return value !== null && value > 0 ? value : null;
}

/** Écart signé en minutes → "+12 min", "−1 h 05", "0 min" (signe moins typographique). */
export function formatSignedDuration(minutes: number): string {
  const r = Math.round(minutes);
  if (r === 0) return '0 min';
  return `${r > 0 ? '+' : '−'}${formatDuration(Math.abs(r))}`;
}

/** Heure de passage lisible : "10:38", ou "01:30 (J+1)" le lendemain. */
export function formatClockLabel(minutes: number): string {
  const { time, day } = formatClock(minutes);
  return day > 0 ? `${time} (J+${day})` : time;
}

/** Durée en minutes → saisie "h:mm" (champ temps cible). Ex. 270 → "4:30". */
export function formatDurationInput(minutes: number): string {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Pente (fraction) → "+12 %", "−8 %", "0 %". */
export function formatGrade(grade: number): string {
  const p = Math.round(grade * 100);
  if (p === 0) return '0 %';
  return `${p > 0 ? '+' : '−'}${Math.abs(p)} %`;
}

/** Chrono en secondes → "1:32:05" (comme sur les classements). */
export function formatHms(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Heure compacte (bracelet) : "10:38", ou "01:30+1" le lendemain. */
export function formatClockCompact(minutes: number): string {
  const { time, day } = formatClock(minutes);
  return day > 0 ? `${time}+${day}` : time;
}
