import { describe, expect, it } from 'vitest';
import { formatDuration, formatPace, parsePace } from '../../src/core/format/time';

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
