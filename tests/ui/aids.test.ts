import { readFileSync } from 'node:fs';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/ui/App.svelte';
import { course } from '../../src/state/course.svelte';

const GPX = readFileSync('tests/fixtures/la_therese.gpx', 'utf8');
const gpxFile = { name: 'la_therese.gpx', text: async () => GPX } as unknown as File;
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const $$ = (sel: string) => [...document.querySelectorAll(sel)];

/** Saisie utilisateur : `input` (pour bind:value) puis `change` (validation). */
function type(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

const aidNames = () => course.aids.map((a) => a.name);
const rowInput = (index: number, field: 'name' | 'km' | 'stop' | 'cutoff') =>
  $$('.aid')[index]!.querySelector<HTMLInputElement>(`input[id$="-${field}"]`)!;

describe('Ravitos', () => {
  let app: ReturnType<typeof mount>;

  beforeEach(async () => {
    localStorage.clear();
    app = mount(App, { target: document.body.appendChild(document.createElement('div')) });
    await course.loadFile(gpxFile);
    flushSync();
    await tick();
  });

  afterEach(() => {
    unmount(app);
    document.body.innerHTML = '';
  });

  it('importe le ravito du GPX au km 14,7 avec 2 min d’arrêt', () => {
    expect(course.aids).toHaveLength(1);
    const [aid] = course.aids;
    expect(aid).toMatchObject({ name: 'Ravitaillement', stopMin: 2, cutoff: null, source: 'gpx' });
    expect(rowInput(0, 'km').value).toBe('14,68');
    expect($$('.tp-aid')).toHaveLength(1);
  });

  it('ajoute un ravito manuel, trié par km, affiché sur la carte', async () => {
    type($<HTMLInputElement>('#aid-new-name'), 'Eau');
    type($<HTMLInputElement>('#aid-new-km'), '5,5');
    $<HTMLFormElement>('form.add').requestSubmit();
    flushSync();
    await tick();

    expect(aidNames()).toEqual(['Eau', 'Ravitaillement']);
    expect(course.aids[0]).toMatchObject({ dist: 5500, source: 'manual', stopMin: 2 });
    expect($$('.tp-aid')).toHaveLength(2);
    // Formulaire vidé pour le suivant.
    expect($<HTMLInputElement>('#aid-new-km').value).toBe('');
  });

  it('refuse un km hors course à l’ajout', () => {
    type($<HTMLInputElement>('#aid-new-km'), '30');
    $<HTMLFormElement>('form.add').requestSubmit();
    flushSync();
    expect(course.aids).toHaveLength(1);
    expect($('#aid-new-err').textContent).toContain('22,12');
  });

  it('modifie km, arrêt et barrière ; refuse un km invalide', () => {
    type(rowInput(0, 'km'), 'abc');
    expect($$('.aid .field-error')).toHaveLength(1);
    expect(course.aids[0]!.dist).toBeCloseTo(14_676, -1);

    type(rowInput(0, 'km'), '15');
    expect(course.aids[0]!.dist).toBe(15_000);
    expect($$('.aid .field-error')).toHaveLength(0);

    type(rowInput(0, 'stop'), '4');
    type(rowInput(0, 'cutoff'), '11:30');
    type(rowInput(0, 'name'), 'Ravito Thérèse');
    expect(course.aids[0]).toMatchObject({ stopMin: 4, cutoff: '11:30', name: 'Ravito Thérèse' });

    type(rowInput(0, 'cutoff'), '');
    expect(course.aids[0]!.cutoff).toBeNull();
  });

  it('supprime un ravito', () => {
    $<HTMLButtonElement>('.aid .btn-danger').click();
    flushSync();
    expect(course.aids).toHaveLength(0);
    expect($$('.tp-aid')).toHaveLength(0);
  });

  it('sauvegarde dans le navigateur et recharge la course', () => {
    course.addAid('Eau', 5000);
    course.updateAid(course.aids[1]!.id, { cutoff: '11:30' });
    const savedAids = structuredClone(course.aids);

    // Nouvelle visite : on efface l'état en mémoire puis on recharge depuis le stockage.
    course.removeAid(course.aids[0]!.id); // modifie aussi la sauvegarde…
    localStorage.setItem(
      'trailplan:aids',
      JSON.stringify({ v: 1, aids: savedAids }), // …qu'on remet comme avant
    );
    course.restore();
    flushSync();

    expect(course.fileName).toBe('la_therese.gpx');
    expect(course.track?.points).toHaveLength(582);
    expect(course.aids).toEqual(savedAids);
  });

  it('« Nouvelle course » efface tout après confirmation', () => {
    const reset = () =>
      ([...document.querySelectorAll('button')] as HTMLButtonElement[])
        .find((b) => b.textContent?.includes('Nouvelle course'))!
        .click();

    vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    reset();
    flushSync();
    expect(course.track).not.toBeNull();

    vi.spyOn(window, 'confirm').mockReturnValueOnce(true);
    reset();
    flushSync();
    expect(course.track).toBeNull();
    expect(course.aids).toEqual([]);
    expect(localStorage.getItem('trailplan:track')).toBeNull();
    expect(localStorage.getItem('trailplan:aids')).toBeNull();
    expect(document.querySelector('.steps')).not.toBeNull(); // mode d'emploi réaffiché
    vi.restoreAllMocks();
  });
});
