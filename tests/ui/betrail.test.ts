import { readFileSync } from 'node:fs';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/ui/App.svelte';
import { betrail } from '../../src/state/betrail.svelte';
import { course } from '../../src/state/course.svelte';
import { DEFAULT_PACE_SETTINGS } from '../../src/core/time/plan';

const GPX = readFileSync('tests/fixtures/la_therese.gpx', 'utf8');
const gpxFile = { name: 'la_therese.gpx', text: async () => GPX } as unknown as File;
const fixture = (name: string) => readFileSync(`tests/fixtures/betrail/${name}.json`, 'utf8');
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

function type(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

/** Betrail simulé : aucune requête réelle pendant les tests. */
function mockBetrail() {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(url);
      const body = url.includes('/runner/search')
        ? fixture('search')
        : url.includes('/trail/')
          ? fixture('trail')
          : fixture('results');
      return new Response(body, { status: 200 });
    }),
  );
  return calls;
}

async function searchAndChoose() {
  $('#betrail form button[type="submit"]').click();
  await tick();
  flushSync();
  const hit = [...document.querySelectorAll<HTMLButtonElement>('.hit')].find((b) =>
    b.textContent?.includes('LA SANS RAISON'),
  )!;
  hit.click();
  await tick();
  flushSync();
}

describe('Comparaison Betrail', () => {
  let app: ReturnType<typeof mount>;

  beforeEach(async () => {
    localStorage.clear();
    betrail.clear();
    course.updateSettings(DEFAULT_PACE_SETTINGS);
    app = mount(App, { target: document.body.appendChild(document.createElement('div')) });
    await course.loadFile(gpxFile);
    flushSync();
    await tick();
  });

  afterEach(() => {
    unmount(app);
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('recherche pré-remplie, choix de la course, éditions comparées au chrono prévu', async () => {
    const calls = mockBetrail();
    type($<HTMLInputElement>('#pace-flat'), '6:00'); // plan 2 h 34
    type($<HTMLInputElement>('#betrail-q'), 'sans raison');
    await searchAndChoose();

    expect(calls[0]).toBe('https://www.betrail.run/api/runner/search?queryString=sans%20raison');
    expect(calls[1]).toBe('https://www.betrail.run/api/trail/la.sans.raison');
    // GPX de 22,1 km → le 22 km de chaque édition (2027 à venir ignorée, 2020 annulée).
    expect(calls.slice(2).sort()).toEqual([
      'https://www.betrail.run/api/race/14000002/results',
      'https://www.betrail.run/api/race/15752883/results',
    ]);

    const cards = [...document.querySelectorAll('[data-testid="betrail-editions"] li')];
    expect(cards).toHaveLength(2);
    const first = text(cards[0]!);
    expect(first).toContain('2026');
    expect(first).toContain('La Sans Raison · 22 km · 450 m D+ · 510 finishers');
    expect(first).toContain('Vainqueur 1:32:00');
    expect(first).toContain('10e 1:42:44');
    // Même parcours que le GPX (écart < 3 %) : chrono prévu tel quel.
    expect(first).toMatch(/Toi 2:34:\d\d \+6\d % · hors top 10/);
    expect(cards[0]!.querySelector('a')!.getAttribute('href')).toBe(
      'https://www.betrail.run/race/la.sans.raison/2026/22km/results',
    );
    expect(text($('[data-testid="betrail-index"]'))).toMatch(/≈ 3\d,\d/);

    // Sauvegardé : revient après rechargement, sans réseau.
    expect(localStorage.getItem('trailplan:betrail')).toContain('la.sans.raison');
  });

  it('changer de distance recharge les éditions', async () => {
    const calls = mockBetrail();
    type($<HTMLInputElement>('#pace-flat'), '6:00'); // plan 2 h 34 pour 22,1 km
    await searchAndChoose();
    calls.length = 0;
    const select = $<HTMLSelectElement>('#betrail-dist');
    expect(select.value).toBe('22');
    select.value = '10';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    flushSync();
    expect(calls.sort()).toEqual([
      'https://www.betrail.run/api/race/14000001/results',
      'https://www.betrail.run/api/race/15752884/results',
    ]);
    // 10 km / 180 m au lieu de 22,1 km : chrono prévu adapté (km-effort), plus court.
    const card = text(document.querySelector('[data-testid="betrail-editions"] li'));
    expect(card).toMatch(/Toi \(adapté\) 1:0\d:\d\d/);
  });

  it('sans allure : invite à la saisir ; « Changer de course » revient à la recherche', async () => {
    mockBetrail();
    await searchAndChoose();
    expect(text($('#betrail'))).toContain('Saisis ton allure');
    [...document.querySelectorAll<HTMLButtonElement>('#betrail button')]
      .find((b) => b.textContent?.includes('Changer de course'))!
      .click();
    flushSync();
    expect(document.querySelector('#betrail-q')).not.toBeNull();
    expect(localStorage.getItem('trailplan:betrail')).toBeNull();
  });

  it('Betrail injoignable : message clair, le reste de l’appli marche', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    $('#betrail form button[type="submit"]').click();
    await tick();
    flushSync();
    expect(text($('#betrail [role="alert"]'))).toContain('Betrail ne répond pas');
    expect(course.track).not.toBeNull();
  });
});
