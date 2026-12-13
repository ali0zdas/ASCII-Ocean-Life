import { OceanEngine, type CreatureSpec, type OceanOptions } from "../src";

export interface Figure extends OceanOptions {
  creatures?: CreatureSpec[];
  draw?: boolean;
  drip?: boolean;
}

export function mountFigures(figures: Record<string, Figure>) {
  const engines: Record<string, OceanEngine> = {};
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>("canvas[data-fig]")) {
    const id = canvas.dataset.fig ?? "";
    const fig = figures[id];
    if (!fig) continue;
    const { creatures, draw, drip, ...options } = fig;
    const engine = new OceanEngine(canvas, creatures, options);
    engines[id] = engine;
    if (drip) {
      setInterval(() => {
        const r = canvas.getBoundingClientRect();
        engine.world.splash(r.width * (0.1 + 0.8 * Math.random()), r.height * (0.1 + 0.8 * Math.random()));
      }, 1400);
    }
    if (!draw) continue;
    let last = 0;
    canvas.addEventListener(
      "pointermove",
      (e) => {
        const now = performance.now();
        if (now - last < 90) return;
        last = now;
        const r = canvas.getBoundingClientRect();
        engine.world.splash(e.clientX - r.left, e.clientY - r.top);
      },
      { passive: true },
    );
  }
  return engines;
}

export const ramp = (t: number, from: number, to: number) => {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};

export function loop(period: number, fn: (t: number) => void) {
  const start = performance.now();
  const tick = () => {
    fn(((performance.now() - start) / 1000) % period);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
