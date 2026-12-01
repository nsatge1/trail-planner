import { readFileSync } from 'node:fs';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/ui/App.svelte';
import { course } from '../../src/state/course.svelte';
import { DEFAULT_PACE_SETTINGS } from '../../src/core/time/plan';

const GPX = readFileSync('tests/fixtures/la_therese.gpx', 'utf8');
const gpxFile = { name: 'la_therese.gpx', text: async () => GPX } as unknown as File;
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const text = (sel: string) => $(sel).textContent?.replace(/\s+/g, ' ').trim();

function type(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

describe('Allure et objectif', () => {
  let app: ReturnType<typeof mount>;

  beforeEach(async () => {
    localStorage.clear();
    course.updateSettings(DEFAULT_PACE_SETTINGS);
    app = mount(App, { target: document.body.appendChild(document.createElement('div')) });
    await course.loadFile(gpxFile);
    flushSync();
    await tick();
  });

  afterEach(() => {
    unmount(app);
    document.body.innerHTML = '';
  });

  it('sans saisie : pas de plan, une invitation', () => {
    expect($('#allure').textContent).toContain('Saisis ton allure');
    expect(document.querySelector('[data-testid="plan-total"]')).toBeNull();
    expect(document.querySelector('[data-testid="aid-timing"]')).toBeNull();
  });

  it('allure 6:00 → temps estimé, arrivée et passage au ravito', () => {
    type($<HTMLInputElement>('#pace-flat'), '6:00');
    expect(course.settings.flatPace).toBe(6);
    // (22,12 + 3,99) × 5,90 ≈ 154 min, ravito compris. Départ 08:00 par défaut.
    expect(text('[data-testid="plan-total"]')).toBe('2 h 34');
    expect(text('[data-testid="plan-finish"]')).toBe('10:34');
    expect($('#allure').textContent).toContain('fixé par ton allure sur le plat');
    expect(text('[data-testid="aid-timing"]')).toMatch(/Passage 09:3\d repart 09:\d\d/);
  });

  it('le temps cible fixe le plan ; écart avec l’estimé', () => {
    type($<HTMLInputElement>('#pace-flat'), '6:00');
    type($<HTMLInputElement>('#pace-target'), '2h30');
    expect(course.settings.targetMin).toBe(150);
    expect($<HTMLInputElement>('#pace-target').value).toBe('2:30');
    expect(text('[data-testid="plan-total"]')).toBe('2 h 30');
    expect($('#allure').textContent).toContain('fixé par ton temps cible');
    expect(text('[data-testid="plan-gap"]')).toMatch(/^−\d min$/);
  });

  it('heure de départ et barrière : marge affichée', () => {
    type($<HTMLInputElement>('#pace-start'), '09:00');
    type($<HTMLInputElement>('#pace-target'), '2:00');
    expect(text('[data-testid="plan-finish"]')).toBe('11:00');

    const cutoff = document.querySelector<HTMLInputElement>('.aid input[id$="-cutoff"]')!;
    type(cutoff, '10:00'); // passage vers 10:20 → hors barrière
    expect($('.aid .badge').classList).toContain('late');
    expect(text('.aid .badge')).toMatch(/^× −\d+ min/);

    type(cutoff, '11:30');
    expect($('.aid .badge').classList).toContain('ok');
  });

  it('refuse une allure illisible sans casser le plan', () => {
    type($<HTMLInputElement>('#pace-flat'), '6:00');
    type($<HTMLInputElement>('#pace-flat'), 'vite');
    expect($('#allure .field-error').textContent).toContain('6:00');
    expect(course.settings.flatPace).toBe(6);
    expect(text('[data-testid="plan-total"]')).toBe('2 h 34');
  });

  it('erreur claire si les arrêts dépassent la cible', () => {
    type($<HTMLInputElement>('#pace-target'), '0:10');
    type(document.querySelector<HTMLInputElement>('.aid input[id$="-stop"]')!, '15');
    expect($('#allure').textContent).toContain('dépassent le temps visé');
  });

  it('réglages avancés : fatigue et plancher', () => {
    type($<HTMLInputElement>('#pace-target'), '2:00');
    const before = course.schedule[0]!.arrival;
    const fatigue = $<HTMLInputElement>('#pace-fatigue');
    fatigue.value = '0.1';
    fatigue.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(course.settings.fatigue).toBeCloseTo(0.1);
    expect(course.schedule[0]!.arrival).toBeLessThan(before); // plus vite au début
    expect($('#allure').textContent).toContain('+10 %');
  });

  it('sauvegarde les réglages ; un nouveau GPX efface seulement le temps cible', async () => {
    type($<HTMLInputElement>('#pace-flat'), '5:30');
    type($<HTMLInputElement>('#pace-target'), '2:00');
    type($<HTMLInputElement>('#pace-start'), '07:15');

    const saved = JSON.parse(localStorage.getItem('trailplan:pace')!);
    expect(saved).toMatchObject({ flatPace: 5.5, targetMin: 120, startTime: '07:15' });

    course.updateSettings(DEFAULT_PACE_SETTINGS);
    localStorage.setItem('trailplan:pace', JSON.stringify(saved));
    course.restore();
    expect(course.settings).toMatchObject({ flatPace: 5.5, targetMin: 120, startTime: '07:15' });

    await course.loadFile(gpxFile);
    flushSync();
    expect(course.settings).toMatchObject({ flatPace: 5.5, targetMin: null, startTime: '07:15' });
  });

  it('info-bulle du profil : pente et heure de passage', async () => {
    type($<HTMLInputElement>('#pace-flat'), '6:00');
    const over = $('.u-over');
    over.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    over.dispatchEvent(new MouseEvent('mousemove', { clientX: 200, clientY: 20, bubbles: true }));
    await tick();
    const tip = text('.tooltip');
    expect(tip).toMatch(/Pente [+−]?\d+ %/);
    expect(tip).toMatch(/Passage \d\d:\d\d/);
  });
});
