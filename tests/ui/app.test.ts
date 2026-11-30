import { readFileSync } from 'node:fs';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/ui/App.svelte';
import { course } from '../../src/state/course.svelte';

const GPX = readFileSync('tests/fixtures/la_therese.gpx', 'utf8');
const gpxFile = { name: 'la_therese.gpx', text: async () => GPX } as unknown as File;
const tick = (ms = 50) => new Promise((r) => setTimeout(r, ms));

/**
 * Garde-fou anti-boucle : une boucle de survol tourne en micro-tâches et affame
 * les timers, donc le timeout de Vitest ne la couperait jamais. On compte les
 * écritures de `hoverDist`, quel que soit le chemin, et on lève une erreur au-delà.
 */
const MAX_HOVER_WRITES = 50;
let writes = 0;
const proto = Object.getPrototypeOf(course) as object;
const hoverDesc = Object.getOwnPropertyDescriptor(proto, 'hoverDist')!;
Object.defineProperty(proto, 'hoverDist', {
  configurable: true,
  get() {
    return hoverDesc.get!.call(this);
  },
  set(v: number | null) {
    if (++writes > MAX_HOVER_WRITES) throw new Error('Boucle de survol détectée');
    hoverDesc.set!.call(this, v);
  },
});

const over = () => document.querySelector<HTMLElement>('.u-over')!;
const mouse = (type: string, clientX = 0) =>
  over().dispatchEvent(new MouseEvent(type, { clientX, clientY: 20, bubbles: true }));

describe('App : import GPX + carte + profil', () => {
  let app: ReturnType<typeof mount>;

  beforeEach(async () => {
    app = mount(App, { target: document.body.appendChild(document.createElement('div')) });
    await course.loadFile(gpxFile);
    flushSync();
    await tick();
    writes = 0;
  });

  afterEach(() => {
    unmount(app);
    document.body.innerHTML = '';
  });

  it('importe La Thérèse et dessine carte + profil', () => {
    expect(course.error).toBeNull();
    expect(course.loading).toBe(false);
    expect(document.querySelectorAll('.uplot')).toHaveLength(1);
    expect(document.querySelectorAll('.tp-km')).toHaveLength(4);
  });

  it('survol souris du profil : met à jour la carte sans rien reconstruire ni boucler', async () => {
    const plotBefore = document.querySelector('.uplot');
    const kmBefore = document.querySelector('.tp-km');

    mouse('mouseenter');
    for (const x of [80, 160, 240]) {
      mouse('mousemove', x);
      await tick(10);
    }
    expect(course.hoverDist).not.toBeNull();
    expect(document.querySelector('path.tp-hover')).not.toBeNull();

    mouse('mouseleave');
    await tick(10);
    expect(course.hoverDist).toBeNull();

    expect(writes).toBeGreaterThan(0);
    expect(writes).toBeLessThan(10);
    expect(document.querySelector('.uplot')).toBe(plotBefore);
    expect(document.querySelector('.tp-km')).toBe(kmBefore);
  });

  it('survol venu de la carte : le profil suit sans renvoyer de survol', async () => {
    const plotBefore = document.querySelector('.uplot');
    course.setHover(12_000);
    flushSync();
    await tick();
    expect(course.hoverDist).toBe(12_000);
    expect(document.querySelector('.tooltip')?.textContent).toMatch(/Km 1[12],\d\d/);
    expect(writes).toBe(1);
    expect(document.querySelector('.uplot')).toBe(plotBefore);
  });
});
