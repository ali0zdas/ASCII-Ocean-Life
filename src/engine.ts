import { Life } from "./life";
import { AsciiRenderer, type Stage, type Theme } from "./renderer";
import { World, type CreatureSpec } from "./world";

const STEP = 1 / 60;
const MAX_STEPS = 4;

export interface OceanOptions {
  /** Fish population. 0 leaves only the megafauna. */
  fish?: number;
  /** Black stage (default) or graphite on paper. */
  theme?: Theme;
  /** Drawing stage: spine | silhouette | shaded | full. */
  stage?: Stage;
  /** Fish flee the cursor and clicks splash. Default true. */
  pointer?: boolean;
  /** Settle the sim, draw one frame, and stop. */
  still?: boolean;
  /** Keep a soft ellipse in the middle clear for a headline. Default false. */
  clearCentre?: boolean;
  /** Keep every creature wholly inside the canvas. Default false. */
  contain?: boolean;
  /** Run Conway's Game of Life on the same grid. */
  life?: (life: Life) => void;
}

export class OceanEngine {
  readonly world: World;
  readonly renderer: AsciiRenderer;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private lastWakePaint = 0;
  private visible = true;
  private still: boolean;
  private pointer: boolean;
  private reducedMotion: MediaQueryList;
  private resizeObserver: ResizeObserver;
  private intersectionObserver: IntersectionObserver;
  private disposed = false;

  constructor(private canvas: HTMLCanvasElement, creatures?: CreatureSpec[], options: OceanOptions = {}) {
    this.world = new World(creatures, options.fish, options.clearCentre ?? false, options.contain ?? false);
    this.renderer = new AsciiRenderer(canvas);
    this.renderer.setFontFamily(getComputedStyle(canvas).fontFamily);
    this.renderer.setTheme(options.theme ?? "dark");
    this.renderer.stage = options.stage ?? "full";
    if (options.life) this.renderer.life = new Life(options.life);
    this.still = options.still ?? false;
    this.pointer = options.pointer ?? true;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.schedule();
    });
    this.intersectionObserver.observe(canvas);

    this.reducedMotion.addEventListener("change", this.onMotionPreference);
    if (this.pointer) {
      window.addEventListener("pointermove", this.onPointerMove, { passive: true });
      window.addEventListener("pointerdown", this.onPointerDown, { passive: true });
      document.documentElement.addEventListener("pointerleave", this.onPointerLeave);
      window.addEventListener("blur", this.onPointerLeave);
    }

    this.resize();
    document.fonts?.load(`600 16px ${getComputedStyle(canvas).fontFamily}`).then(() => {
      if (!this.disposed && this.frozen) this.drawStill();
    });
    this.schedule();
  }

  setCreatures(specs: CreatureSpec[]) {
    this.world.setCreatureSpecs(specs);
    if (this.frozen) this.drawStill();
  }

  setTheme(theme: Theme) {
    this.renderer.setTheme(theme);
    if (this.frozen) this.renderer.render(this.world, STEP);
  }

  setStage(stage: Stage) {
    this.renderer.stage = stage;
    if (this.frozen) this.renderer.render(this.world, STEP);
  }

  setFishCount(count: number | undefined) {
    this.world.setFishCount(count);
    if (this.frozen) this.renderer.render(this.world, STEP);
  }

  destroy() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.reducedMotion.removeEventListener("change", this.onMotionPreference);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerdown", this.onPointerDown);
    document.documentElement.removeEventListener("pointerleave", this.onPointerLeave);
    window.removeEventListener("blur", this.onPointerLeave);
  }

  private get frozen() {
    return this.still || this.reducedMotion.matches;
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.resize(rect.width, rect.height, dpr);
    this.world.resize(rect.width, rect.height, this.renderer.cellWidth, this.renderer.cellHeight);
    if (this.frozen) this.drawStill();
  }

  private schedule() {
    cancelAnimationFrame(this.raf);
    if (this.disposed || !this.visible || this.frozen) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < MAX_STEPS) {
      this.world.step(STEP);
      this.acc -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS) this.acc = 0;
    this.renderer.render(this.world, dt);
    this.raf = requestAnimationFrame(this.frame);
  };

  private drawStill() {
    if (this.world.time < 4) {
      for (let i = 0; i < 240; i++) this.world.step(STEP);
    }
    this.renderer.render(this.world, STEP);
  }

  private onMotionPreference = () => {
    if (this.frozen) {
      cancelAnimationFrame(this.raf);
      this.drawStill();
    } else {
      this.schedule();
    }
  };

  private toLocal(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    return { x, y, inside };
  }

  private onPointerMove = (e: PointerEvent) => {
    const { x, y, inside } = this.toLocal(e);
    const p = this.world.pointer;
    p.x = x;
    p.y = y;
    p.active = inside && e.pointerType !== "touch";
    // Sweep-to-paint the wake field (Fig. 07 · Field behaviour) on the live
    // stage too: throttled like the figure's draw mode, but energy-only —
    // a full splash on every move would keep scattering the schools.
    if (this.frozen || !inside) return;
    if ((e.target as HTMLElement | null)?.closest?.("[data-ui]")) return;
    const now = performance.now();
    if (now - this.lastWakePaint < 90) return;
    this.lastWakePaint = now;
    this.world.paintWake(x, y);
  };

  private onPointerDown = (e: PointerEvent) => {
    // Ignore clicks on UI controls floating over the canvas.
    if ((e.target as HTMLElement | null)?.closest?.("[data-ui]")) return;
    const { x, y, inside } = this.toLocal(e);
    if (inside && !this.frozen) this.world.splash(x, y);
  };

  private onPointerLeave = () => {
    this.world.pointer.active = false;
  };
}
