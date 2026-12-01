import { describe, expect, it } from 'vitest';
import { parseDecimal } from '../../src/core/format/number';
import { formatDuration, formatPace, normalizeClock, parsePace } from '../../src/core/format/time';

describe('formatPace', () => {
  it('convertit les minutes décimales en m:ss', () => {
    expect(formatPace(5.9)).toBe('5:54');
    expect(formatPace(6)).toBe('6:00');
    expect(formatPace(4.25)).toBe('4:15');
  });

  it("reporte l'arrondi des secondes sur la minute", () => {
    expect(formatPace(5.9999)).toBe('6:00');
  });

  it('refuse une allure nulle ou négative', () => {
    expect(() => formatPace(0)).toThrow(RangeError);
    expect(() => formatPace(-1)).toThrow(RangeError);
  });
});

describe('parsePace', () => {
  it("lit les formats m:ss et m'ss", () => {
    expect(parsePace('6:00')).toBe(6);
    expect(parsePace("5'30")).toBe(5.5);
    expect(parsePace(' 5 : 54 ')).toBeCloseTo(5.9);
  });

  it('lit les décimales avec point ou virgule', () => {
    expect(parsePace('5,9')).toBe(5.9);
    expect(parsePace('6.5')).toBe(6.5);
    expect(parsePace('7')).toBe(7);
  });

  it('deux chiffres après la virgule = secondes (5,30 = 5:30)', () => {
    expect(parsePace('5,30')).toBe(5.5);
    expect(parsePace('5.45')).toBe(5.75);
    expect(parsePace('5,75')).toBeNull();
  });

  it('rejette les saisies invalides', () => {
    expect(parsePace('')).toBeNull();
    expect(parsePace('abc')).toBeNull();
    expect(parsePace('5:75')).toBeNull();
    expect(parsePace('0:00')).toBeNull();
  });

  it("fait l'aller-retour avec formatPace", () => {
    expect(formatPace(parsePace('5:54')!)).toBe('5:54');
  });
});

describe('formatDuration', () => {
  it('formate en h mm', () => {
    // Exemple de référence de docs/architecture.md : (42 + 20) × 5,90 = 365,8 min
    expect(formatDuration(365.8)).toBe('6 h 06');
    expect(formatDuration(60)).toBe('1 h 00');
  });

  it('affiche les minutes seules sous une heure', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(0)).toBe('0 min');
  });
});

describe('parseDecimal', () => {
  it('accepte virgule, point et espaces', () => {
    expect(parseDecimal('14,7')).toBe(14.7);
    expect(parseDecimal(' 14.7 ')).toBe(14.7);
    expect(parseDecimal('22')).toBe(22);
    expect(parseDecimal('1 234,5')).toBe(1234.5);
  });

  it('rejette le reste', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('km 3')).toBeNull();
    expect(parseDecimal('1,2,3')).toBeNull();
  });
});

describe('normalizeClock', () => {
  it('normalise les formats courants', () => {
    expect(normalizeClock('14:30')).toBe('14:30');
    expect(normalizeClock('9:05')).toBe('09:05');
    expect(normalizeClock('14h30')).toBe('14:30');
    expect(normalizeClock('14h')).toBe('14:00');
    expect(normalizeClock('7H')).toBe('07:00');
  });

  it('rejette les heures impossibles', () => {
    expect(normalizeClock('24:00')).toBeNull();
    expect(normalizeClock('12:60')).toBeNull();
    expect(normalizeClock('midi')).toBeNull();
    expect(normalizeClock('')).toBeNull();
  });
});
