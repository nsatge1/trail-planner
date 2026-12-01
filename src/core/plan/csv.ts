/**
 * Export CSV du plan, pour Excel / Numbers / LibreOffice en français :
 * séparateur « ; », virgule décimale, fin de ligne CRLF. Le BOM UTF-8 est ajouté au téléchargement.
 */
import { formatKm } from '../format/number';
import { formatClockLabel, formatDurationInput } from '../format/time';
import type { PlanRow } from './table';

export const CSV_HEADER = [
  'Point',
  'Km',
  'D+ (m)',
  'D- (m)',
  'Tronçon',
  'Cumul',
  'Heure',
  'Arrêt (min)',
  'Repart',
  'Barrière',
  'Marge (min)',
];

/** Échappe une cellule : guillemets si elle contient ; " ou un saut de ligne. */
export function csvCell(value: string): string {
  return /[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

const int = (x: number | null) => (x === null ? '' : String(Math.round(x)));

export function planToCsv(rows: readonly PlanRow[]): string {
  const lines = [CSV_HEADER];
  for (const r of rows) {
    lines.push([
      r.name,
      formatKm(r.dist, 2),
      int(r.gain),
      int(r.loss),
      r.legMin === null ? '' : formatDurationInput(r.legMin),
      formatDurationInput(r.elapsed),
      formatClockLabel(r.arrival),
      r.kind === 'aid' ? String(r.stopMin) : '',
      r.kind === 'aid' ? formatClockLabel(r.departure) : '',
      r.cutoff === null ? '' : formatClockLabel(r.cutoff),
      int(r.margin),
    ]);
  }
  return lines.map((l) => l.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

/** Nom de fichier sûr : "plan-la-therese.csv". */
export function csvFileName(raceName: string): string {
  const slug = raceName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\.gpx$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `plan-${slug || 'course'}.csv`;
}
