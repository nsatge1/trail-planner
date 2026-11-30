/**
 * Compléments jsdom pour monter les composants (Leaflet, uPlot) dans les tests.
 * jsdom n'a ni canvas, ni Path2D, ni ResizeObserver, ni matchMedia.
 */

HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
  return fakeContext(this);
} as unknown as HTMLCanvasElement['getContext'];

function fakeContext(canvas: HTMLCanvasElement) {
  return new Proxy(
    {},
    {
      get: (_t, key) => {
        if (key === 'canvas') return canvas;
        if (key === 'measureText') return () => ({ width: 30 });
        return () => {};
      },
      set: () => true,
    },
  );
}

class Path2DStub {
  moveTo() {}
  lineTo() {}
  rect() {}
  arc() {}
  closePath() {}
  bezierCurveTo() {}
  addPath() {}
}
globalThis.Path2D ??= Path2DStub as unknown as typeof Path2D;

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;

// jsdom ne fait pas de mise en page : tailles fixes pour que Leaflet et uPlot dessinent.
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 600 });
Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
  configurable: true,
  get: () => 300,
});

window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia;
