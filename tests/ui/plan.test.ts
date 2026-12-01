import { readFileSync } from 'node:fs';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/ui/App.svelte';
import { course } from '../../src/state/course.svelte';
import { DEFAULT_PACE_SETTINGS } from '../../src/core/time/plan';

const GPX = readFileSync('tests/fixtures/la_therese.gpx', 'utf8');
const gpxFile = { name: 'la_therese.gpx', text: async () => GPX } as unknown as File;
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const $$ = (sel: string) => [...document.querySelectorAll(sel)];
const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
/** Texte d'une ligne de tableau, cellule par cellule. */
const cells = (tr: Element) => [...tr.children].map(text).join(' ');

function type(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

describe('Plan de course : tableau, impression, CSV', () => {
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
    delete document.documentElement.dataset.print;
    vi.restoreAllMocks();
  });

  it('pas de plan tant que l’allure n’est pas saisie', () => {
    expect(text($('#plan'))).toContain('Le plan apparaîtra');
    expect(document.querySelector('.tp-print')).toBeNull();
  });

  it('tableau : départ, ravito, arrivée avec heures', () => {
    type($<HTMLInputElement>('#pace-flat'), '6:00');
    const rows = $$('[data-testid="plan-table"] tbody tr');
    expect(rows).toHaveLength(3);
    expect(cells(rows[0]!)).toMatch(/^Départ 0,0 — — 0 min 08:00/);
    expect(cells(rows[1]!)).toMatch(/^Ravitaillement 14,7 \+\d+ \/ −\d+ 1 h \d\d 1 h \d\d 09:\d\d/);
    expect(cells(rows[2]!)).toMatch(/^Arrivée 22,1 .* 2 h 34 10:34/);
    // Version mobile (cartes) avec les mêmes lignes.
    expect($$('[data-testid="plan-cards"] li')).toHaveLength(3);
  });

  it('nom de la course pré-rempli, modifiable, avec date dans l’en-tête A4', () => {
    type($<HTMLInputElement>('#pace-flat'), '6:00');
    expect($<HTMLInputElement>('#race-name').value).not.toBe('');

    type($<HTMLInputElement>('#race-name'), 'La Thérèse 2026');
    type($<HTMLInputElement>('#race-date'), '2026-06-13');
    const head = text($('.a4-head'));
    expect(head).toContain('La Thérèse 2026');
    expect(head).toContain('samedi 13 juin 2026');
    expect(head).toMatch(/Départ 08:00 · 22,1 km · 399 m D\+ · Temps prévu 2 h 34 · Arrivée 10:34/);

    // Nom vidé : on revient au nom par défaut plutôt qu'à un en-tête vide.
    type($<HTMLInputElement>('#race-name'), '  ');
    expect(course.race.name).not.toBe('');
  });

  it('feuille d’impression : profil SVG, tableau A4 et bandes de bracelet', () => {
    type($<HTMLInputElement>('#pace-flat'), '6:00');
    type(document.querySelector<HTMLInputElement>('.aid input[id$="-cutoff"]')!, '09:00');
    expect($('.a4-profile path').getAttribute('d')).toMatch(/^M0\.0 /);
    expect($$('.a4-table tbody tr')).toHaveLength(3);
    expect(cells($$('.a4-table tbody tr')[1]!)).toMatch(/× −\d+$/); // marge en texte seul
    expect($$('.band')).toHaveLength(1);
    expect(text($('.band'))).toContain('Ravitaill…');
    expect(text($('.band'))).toContain('09:00');
  });

  it('boutons d’impression : format choisi puis impression', () => {
    type($<HTMLInputElement>('#pace-flat'), '6:00');
    const formats: (string | undefined)[] = [];
    vi.spyOn(window, 'print').mockImplementation(() => {
      formats.push(document.documentElement.dataset.print);
    });
    const buttons = $$('#plan button') as HTMLButtonElement[];
    buttons.find((b) => b.textContent?.includes('bracelet'))!.click();
    window.dispatchEvent(new Event('afterprint'));
    buttons.find((b) => b.textContent?.includes('A4'))!.click();
    expect(formats).toEqual(['bracelet', 'a4']);
    window.dispatchEvent(new Event('afterprint'));
    expect(document.documentElement.dataset.print).toBeUndefined();
  });

  it('téléchargement CSV : BOM, séparateur ; et nom de fichier', async () => {
    type($<HTMLInputElement>('#pace-flat'), '6:00');
    type($<HTMLInputElement>('#race-name'), 'La Thérèse');
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob) => {
      blob = b;
      return 'blob:plan';
    });
    URL.revokeObjectURL = vi.fn();
    let downloaded = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloaded = this.download;
    });

    ($$('#plan button') as HTMLButtonElement[])
      .find((b) => b.textContent?.includes('CSV'))!
      .click();

    expect(downloaded).toBe('plan-la-therese.csv');
    const bytes = new Uint8Array(await blob!.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM UTF-8
    const csv = new TextDecoder().decode(bytes.slice(3));
    expect(csv.split('\r\n')[0]).toMatch(/^Point;Km;D\+ \(m\);/);
    expect(csv).toContain('Ravitaillement;14,68;');
  });
});
