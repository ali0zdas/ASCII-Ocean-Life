/**
 * ASCII cell-grid ocean renderer inspired by stackedlol/ascii-sharks,
 * extended with 3D ray wingbeats, rigid sea-turtle shells, bioluminescent
 * jellyfish translucency, octopus chromatophores, and high-contrast countershading.
 */
import {
  CREATURE_KINDS,
  CREATURE_META,
  FLAG_BAR,
  FLAG_BIOLUM,
  FLAG_BLAZE,
  FLAG_BODY,
  FLAG_CHROME,
  FLAG_EDGE,
  FLAG_ELECTRIC,
  FLAG_EYE,
  FLAG_FIN,
  FLAG_FLECK,
  FLAG_KEEL,
  FLAG_MARK,
  FLAG_MOUTH,
  FLAG_RIDGE,
  FLAG_SADDLE,
  FLAG_SPOT,
  FLAG_TENTACLE,
  sampleCreature,
  type CreatureKind,
  type SampleInput,
  type SampleOutput,
} from "./creatures";
import type { Life } from "./life";
import { clamp, hash3 } from "./math";
import { isUpstreamSharkKind } from "./sharks";
import { SPINE_NODES, type Creature, type World } from "./world";

const ALPHA_LEVELS = 6;
const FISH_ALPHAS = [0.28, 0.42, 0.58, 0.74, 0.9];

const DOT_RGB: [number, number, number][] = [
  [48, 52, 235],
  [52, 205, 60],
  [228, 50, 44],
  [190, 212, 255],
  [110, 230, 255],
];
const DOT_BASE_ALPHA = [1, 1, 1, 1, 1];
const WAKE = DOT_RGB.length - 1;

const ACCENTS = ["#e0892c", "#e03a32", "#b44ae0", "#33c8cc", "#3cb54a", "#3150e8", "#d9c14a"];
const BIOLUM_PALETTE = ["#52ecff", "#9b7cff", "#ff66cc", "#38d8ff", "#d48cff"];
const CHROME_PALETTE = ["#ff6b4a", "#e8923c", "#ff476e", "#f0b850"];

export type Theme = "dark" | "light";
export type Stage = "spine" | "silhouette" | "shaded" | "full";

interface Palette {
  bg: string;
  grid: string;
  fish: [number, number, number];
  wake: [number, number, number];
  wakeAlpha: number;
  heatHot: [number, number, number];
  heatCool: [number, number, number];
  glyphLit: string;
  glyphShadow: string;
  eye: string;
  fleck: string;
  spot: string;
  mouth: string;
  blazeGlyph: string;
  electricBlock: string;
  electricGlyph: string;
  biolumGlyphs: string[];
  chromeGlyphs: string[];
  accents: string[];
  tone: (level: number, tr: number, tg: number, tb: number) => string;
  line: string;
  isLight: boolean;
}

const PAPER = [247, 246, 243];
const INK = [35, 35, 35];

const PALETTES: Record<Theme, Palette> = {
  dark: {
    bg: "#000",
    grid: "rgba(255,255,255,0.055)",
    fish: [230, 238, 255],
    wake: [110, 230, 255],
    wakeAlpha: 1,
    heatHot: [255, 120, 60],
    heatCool: [220, 40, 40],
    glyphLit: "#0e0f13",
    glyphShadow: "#1b1d24",
    eye: "#9aa0ad",
    fleck: "#ffffff",
    spot: "#f2f7ff",
    mouth: "#c9d6ec",
    blazeGlyph: "#647288",
    electricBlock: "#137ea3",
    electricGlyph: "#72f5ff",
    biolumGlyphs: BIOLUM_PALETTE,
    chromeGlyphs: CHROME_PALETTE,
    accents: ACCENTS,
    tone: (level, tr, tg, tb) =>
      `rgb(${Math.min(255, Math.round(level * tr))},${Math.min(255, Math.round(level * tg))},${Math.min(255, Math.round(level * tb + 4))})`,
    line: "rgba(235,230,219,0.75)",
    isLight: false,
  },
  light: {
    bg: "#f7f6f3",
    grid: "rgba(35,35,35,0.08)",
    fish: [35, 35, 35],
    wake: [35, 35, 35],
    wakeAlpha: 0.45,
    heatHot: [35, 35, 35],
    heatCool: [35, 35, 35],
    glyphLit: "#232323",
    glyphShadow: "#161616",
    eye: "#f7f6f3",
    fleck: "#f7f6f3",
    spot: "#f7f6f3",
    mouth: "#f7f6f3",
    blazeGlyph: "#5c5c5c",
    electricBlock: "#2c6d7a",
    electricGlyph: "#f7f6f3",
    biolumGlyphs: ["#3a3f4a", "#4a4458", "#2d3440"],
    chromeGlyphs: ["#3d2e28", "#4f362c", "#2e2420"],
    accents: [],
    tone: (level, tr, tg, tb) => {
      const k = clamp(level / 255, 0, 1);
      const ch = (i: number, t: number) =>
        Math.max(0, Math.min(PAPER[i], Math.round((INK[i] + (PAPER[i] - INK[i]) * k) * (1 + (t - 1) * 0.48))));
      return `rgb(${ch(0, tr)},${ch(1, tg)},${ch(2, tb)})`;
    },
    line: "rgba(35,35,35,0.75)",
    isLight: true,
  },
};

const SKIN_RAMP = ":;t%SX8#@";
const FIN_GLYPHS = "%;tS:";
const RIDGE_GLYPHS = "@8%";
const KEEL_GLYPHS = "=^:;t";
const EDGE_HEAVY = ":;";
const EDGE_LIGHT = ".',`";
const MARK_GLYPHS = "#%@8";
const SPOT_GLYPHS = "●o°•";
const WHALE_SPOT_GLYPHS = "●O•o";
const FLECK_GLYPHS = "·°•";
const BAR_GLYPHS = ":·;";
const BLAZE_GLYPHS = ".:;`";
const ELECTRIC_GLYPHS = "o°•";
const BIOLUM_GLYPHS = "*+°:~";
const TENTACLE_GLYPHS = "~:;·s";
const CHROME_GLYPHS = "S%8X#";

const SUBSAMPLES = [0.25, 0.3, 0.75, 0.3, 0.25, 0.72, 0.75, 0.72];

export function paintGrid(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  cw: number,
  ch: number,
  dpr: number,
  stroke = "rgba(255,255,255,0.055)",
) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.strokeStyle = stroke;
  g.lineWidth = 1;
  g.beginPath();
  for (let c = 0; c <= Math.ceil(W / cw); c++) {
    const x = Math.round(c * cw * dpr) + 0.5;
    g.moveTo(x, 0);
    g.lineTo(x, H * dpr);
  }
  for (let r = 0; r <= Math.ceil(H / ch); r++) {
    const y = Math.round(r * ch * dpr) + 0.5;
    g.moveTo(0, y);
    g.lineTo(W * dpr, y);
  }
  g.stroke();
}

export class AsciiRenderer {
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement;
  private dpr = 1;
  private width = 0;
  private height = 0;
  private cw = 12;
  private ch = 18;
  private cols = 0;
  private rows = 0;
  private fontFamily = "ui-monospace, Menlo, monospace";
  private palette: Palette = PALETTES.dark;

  stage: Stage = "full";
  creatureOpacity = 1;
  life: Life | null = null;
  lifeOpacity = 1;

  private dotKind = new Uint8Array(0);
  private dotPhase = new Float32Array(0);
  private dotFreq = new Float32Array(0);
  private energy = new Float32Array(0);
  private energyTmp = new Float32Array(0);
  private heat = new Float32Array(0);
  private bucketOf = new Uint8Array(0);
  private bucketOrder = new Int32Array(0);
  private bucketCounts = new Int32Array(DOT_RGB.length * ALPHA_LEVELS + 1);
  private dotStyles: string[] = [];

  private cellFlag = new Uint8Array(0);
  private cellShade = new Float32Array(0);
  private cellKey = new Uint32Array(0);
  private cellDepth = new Float32Array(0);
  private cellKind = new Uint8Array(0);
  private cellShadow = new Uint8Array(0);

  private spine = new Float32Array(SPINE_NODES * 2);
  private arc = new Float32Array(SPINE_NODES);
  private arcTotal = 1;
  private headUx = 1;
  private headUy = 0;

  // Scratch structs to keep hot-loop sampling zero-allocation.
  private sampleIn: SampleInput = {
    kind: "whale_shark",
    s: 0,
    sExt: 0,
    v: 0,
    a: 0,
    sign: 1,
    nx: 0,
    ny: 0,
    ahead: false,
    L: 1,
    phase: 0,
    turn: 0,
    time: 0,
    id: 0,
    cw: 12,
    ch: 18,
  };
  private sampleOut: SampleOutput = { hit: false, flag: 0, shade: 0 };
  private hitDist = 0;

  private fishStamp = new Uint32Array(0);
  private frameId = 0;
  private fishBuckets: number[][] = FISH_ALPHAS.map(() => []);
  private fishStyles: string[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.bg = document.createElement("canvas");
    this.setTheme("dark");
  }

  setTheme(theme: Theme) {
    const p = (this.palette = PALETTES[theme]);
    this.dotStyles = [];
    for (let c = 0; c < DOT_RGB.length; c++) {
      const [r, g, b] = c === WAKE ? p.wake : DOT_RGB[c];
      const base = c === WAKE ? p.wakeAlpha : DOT_BASE_ALPHA[c];
      for (let l = 0; l < ALPHA_LEVELS; l++) {
        const a = (base * (l + 1)) / ALPHA_LEVELS;
        this.dotStyles.push(`rgba(${r},${g},${b},${a.toFixed(3)})`);
      }
    }
    const [fr, fg, fb] = p.fish;
    this.fishStyles = FISH_ALPHAS.map((a) => `rgba(${fr},${fg},${fb},${a})`);
    if (this.cols > 0) this.paintBackground();
  }

  get cellWidth() {
    return this.cw;
  }

  get cellHeight() {
    return this.ch;
  }

  setFontFamily(family: string) {
    if (family) this.fontFamily = family;
  }

  resize(width: number, height: number, dpr: number) {
    const prevCols = this.cols;
    const prevRows = this.rows;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.cw = clamp(Math.round(width / 128), 7, 12);
    this.ch = Math.round(this.cw * 1.45);
    this.cols = Math.ceil(width / this.cw);
    this.rows = Math.ceil(height / this.ch);

    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.bg.width = this.canvas.width;
    this.bg.height = this.canvas.height;

    const n = this.cols * this.rows;
    if (this.cols !== prevCols || this.rows !== prevRows) {
      this.dotKind = new Uint8Array(n);
      this.dotPhase = new Float32Array(n);
      this.dotFreq = new Float32Array(n);
      this.energy = new Float32Array(n);
      this.energyTmp = new Float32Array(n);
      this.heat = new Float32Array(n);
      this.bucketOf = new Uint8Array(n);
      this.bucketOrder = new Int32Array(n);
      this.cellFlag = new Uint8Array(n);
      this.cellShade = new Float32Array(n);
      this.cellKey = new Uint32Array(n);
      this.cellDepth = new Float32Array(n);
      this.cellKind = new Uint8Array(n);
      this.cellShadow = new Uint8Array(n);
      this.fishStamp = new Uint32Array(n);
    }

    if (this.life && (this.cols !== prevCols || this.rows !== prevRows)) this.life.resize(this.cols, this.rows);

    for (let i = 0; i < n; i++) {
      const col = i % this.cols;
      const row = (i / this.cols) | 0;
      this.dotKind[i] = 0;
      this.dotPhase[i] = hash3(col, row, 23) * Math.PI * 2;
      this.dotFreq[i] = 0.3 + hash3(col, row, 37) * 1.1;
    }
    this.paintBackground();
  }

  private paintBackground() {
    const g = this.bg.getContext("2d");
    if (!g) return;
    const { width: W, height: H, dpr, cw, ch } = this;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = this.palette.bg;
    g.fillRect(0, 0, W, H);
    paintGrid(g, W, H, cw, ch, dpr, this.palette.grid);
  }

  render(world: World, dt: number) {
    const { ctx, dpr, cols, ch } = this;
    if (cols === 0) return;
    const t = world.time;

    this.consumeEvents(world);
    if (this.stage === "spine" || this.creatureOpacity <= 0) {
      this.cellFlag.fill(0);
      this.cellShadow.fill(0);
    } else {
      this.rasterizeCreatures(world.creatures, t);
    }
    this.depositWake(world);
    this.diffuse(dt);
    this.life?.step(dt, this.creatureOpacity > 0.5 ? this.cellFlag : null, this.energy);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.markFish(world);
    this.drawDots(t);

    ctx.font = `600 ${Math.round(ch * 0.74)}px ${this.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    this.drawLife();
    this.drawHeat();
    this.drawFish();
    if (this.creatureOpacity > 0) {
      ctx.globalAlpha = this.creatureOpacity;
      if (this.stage === "spine") this.drawSpines(world);
      else this.drawCreatures(t);
      ctx.globalAlpha = 1;
    }
  }

  private drawLife() {
    const { ctx, life, cols, cw, ch, palette } = this;
    if (!life || this.lifeOpacity <= 0) return;
    const { cells, age } = life;
    ctx.globalAlpha = this.lifeOpacity;
    for (let i = 0; i < cells.length; i++) {
      if (!cells[i]) continue;
      const a = age[i];
      const level = a < 2 ? 228 : 228 - 128 * Math.min(1, (a - 2) / 36);
      ctx.fillStyle = palette.tone(level, 1, 1, 1);
      ctx.fillRect((i % cols) * cw + 1, ((i / cols) | 0) * ch + 1, cw - 1, ch - 1);
    }
    ctx.globalAlpha = 1;
  }

  private cellIndex(x: number, y: number) {
    const c = Math.floor(x / this.cw);
    const r = Math.floor(y / this.ch);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  private stamp(field: Float32Array, x: number, y: number, radius: number, amount: number) {
    const c0 = Math.floor(x / this.cw);
    const r0 = Math.floor(y / this.ch);
    for (let r = r0 - radius; r <= r0 + radius; r++) {
      for (let c = c0 - radius; c <= c0 + radius; c++) {
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
        const d = Math.hypot(c - c0, (r - r0) * 1.4);
        if (d > radius + 0.5) continue;
        const i = r * this.cols + c;
        field[i] = Math.min(1.6, field[i] + amount * (1 - d / (radius + 1)));
      }
    }
  }

  private consumeEvents(world: World) {
    for (const e of world.events) {
      if (e.kind === "eat") {
        this.stamp(this.heat, e.x, e.y, 2, 1);
        this.stamp(this.energy, e.x, e.y, 3, 0.9);
      } else {
        this.stamp(this.energy, e.x, e.y, 6, 1.4);
      }
    }
    world.events.length = 0;
  }

  private depositWake(world: World) {
    const { energy } = this;
    for (const f of world.fish) {
      if (!f.alive) continue;
      const i = this.cellIndex(f.x, f.y);
      if (i >= 0) energy[i] = Math.min(1.6, energy[i] + 0.012 + f.alarm * 0.03);
    }
    for (const cr of world.creatures) {
      const meta = CREATURE_META[cr.kind];
      const n = cr.nodes;
      if (meta.locomotion === "ray") {
        // Wingtip vortices + graceful whip-tail ripple!
        const cx = n[5 * 2];
        const cy = n[5 * 2 + 1];
        const nx = -Math.sin(cr.heading);
        const ny = Math.cos(cr.heading);
        const wingDist = cr.length * (cr.kind === "manta_ray" ? 0.54 : 0.48);
        const iL = this.cellIndex(cx + nx * wingDist, cy + ny * wingDist);
        const iR = this.cellIndex(cx - nx * wingDist, cy - ny * wingDist);
        if (iL >= 0) energy[iL] = Math.min(1.6, energy[iL] + 0.14);
        if (iR >= 0) energy[iR] = Math.min(1.6, energy[iR] + 0.14);
        for (let k = SPINE_NODES - 5; k < SPINE_NODES; k++) {
          const idx = this.cellIndex(n[k * 2], n[k * 2 + 1]);
          if (idx >= 0) energy[idx] = Math.min(1.6, energy[idx] + 0.045);
        }
      } else if (meta.locomotion === "jellyfish") {
        // Gentle glowing wake ring trailing the pulsing bell.
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(cr.phase * 1.35), 2);
        const bx = n[6 * 2];
        const by = n[6 * 2 + 1];
        if (pulse > 0.35) this.stamp(energy, bx, by, 2, 0.06 * pulse);
      } else if (meta.locomotion === "turtle") {
        // Rhythmic flipper eddies from the sweeping front paddles.
        const cx = n[6 * 2];
        const cy = n[6 * 2 + 1];
        const nx = -Math.sin(cr.heading);
        const ny = Math.cos(cr.heading);
        const fDist = cr.length * 0.38;
        const iL = this.cellIndex(cx + nx * fDist, cy + ny * fDist);
        const iR = this.cellIndex(cx - nx * fDist, cy - ny * fDist);
        if (iL >= 0) energy[iL] = Math.min(1.6, energy[iL] + 0.12);
        if (iR >= 0) energy[iR] = Math.min(1.6, energy[iR] + 0.12);
      } else {
        for (let k = SPINE_NODES - 6; k < SPINE_NODES; k++) {
          const i = this.cellIndex(n[k * 2], n[k * 2 + 1]);
          if (i >= 0) energy[i] = Math.min(1.6, energy[i] + 0.05 + cr.speed * 0.0012);
        }
      }
    }
    if (world.pointer.active) {
      this.stamp(energy, world.pointer.x, world.pointer.y, 1, 0.08);
    }
  }

  private diffuse(dt: number) {
    const { cols, rows, energy, energyTmp: tmp, heat } = this;
    const decay = Math.exp(-dt * 1.5);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const l = c > 0 ? energy[i - 1] : energy[i];
        const rt = c < cols - 1 ? energy[i + 1] : energy[i];
        const u = r > 0 ? energy[i - cols] : energy[i];
        const d = r < rows - 1 ? energy[i + cols] : energy[i];
        tmp[i] = (energy[i] * 4 + l + rt + u + d) * 0.125 * decay;
      }
    }
    this.energy = tmp;
    this.energyTmp = energy;
    const heatDecay = Math.exp(-dt * 2.2);
    for (let i = 0; i < heat.length; i++) heat[i] *= heatDecay;
  }

  // ── Creature projection & rasterisation ─────────────────────────────

  private evaluatePoint(px: number, py: number, L: number) {
    const { spine, arc, sampleIn, sampleOut } = this;
    const N = SPINE_NODES;
    let best = Infinity;
    let bestS = 0;
    let bestSign = 1;
    let bestNx = 0;
    let bestNy = 0;
    let ahead = false;

    for (let k = 0; k < N - 1; k++) {
      const ax = spine[k * 2];
      const ay = spine[k * 2 + 1];
      const sx = spine[(k + 1) * 2] - ax;
      const sy = spine[(k + 1) * 2 + 1] - ay;
      const len2 = sx * sx + sy * sy || 1;
      const raw = ((px - ax) * sx + (py - ay) * sy) / len2;
      const u = clamp(raw, 0, 1);
      const qx = ax + sx * u;
      const qy = ay + sy * u;
      const d2 = (px - qx) ** 2 + (py - qy) ** 2;
      if (d2 < best) {
        best = d2;
        const len = Math.sqrt(len2);
        bestS = (arc[k] + u * len) / this.arcTotal;
        bestSign = sx * (py - ay) - sy * (px - ax) >= 0 ? 1 : -1;
        bestNx = (-sy / len) * bestSign;
        bestNy = (sx / len) * bestSign;
        ahead = k === 0 && raw < 0;
      }
    }

    let a = Math.sqrt(best);
    let v = a * bestSign;
    let sExt = bestS;

    // For points ahead of node 0, project cleanly onto the head axis so forward
    // features (manta horns, eagle duck-bill, jellyfish dome) stay crisp and undistorted!
    if (ahead) {
      const dx = px - spine[0];
      const dy = py - spine[1];
      const axial = dx * this.headUx + dy * this.headUy; // negative ahead of snout
      const perp = this.headUx * dy - this.headUy * dx;
      sExt = axial / this.arcTotal;
      v = perp;
      a = Math.abs(perp);
      bestSign = perp >= 0 ? 1 : -1;
      bestNx = -this.headUy * bestSign;
      bestNy = this.headUx * bestSign;
    }

    this.hitDist = Math.sqrt(best);
    sampleIn.s = bestS;
    sampleIn.sExt = sExt;
    sampleIn.v = v;
    sampleIn.a = a;
    sampleIn.sign = bestSign;
    sampleIn.nx = bestNx;
    sampleIn.ny = bestNy;
    sampleIn.ahead = ahead;
    sampleIn.L = L;

    sampleCreature(sampleIn, sampleOut);
    return sampleOut.hit;
  }

  private rasterizeCreatures(creatures: Creature[], t: number) {
    const { cellFlag, cellShade, cellKey, cellDepth, cellKind, cellShadow, spine, arc, cw, ch, cols, rows, sampleIn, sampleOut } = this;
    cellFlag.fill(0);
    cellShadow.fill(0);

    sampleIn.time = t;
    sampleIn.cw = cw;
    sampleIn.ch = ch;

    for (const cr of creatures) {
      const meta = CREATURE_META[cr.kind];
      const L = cr.length;
      const N = SPINE_NODES;
      const n = cr.nodes;
      const swim = clamp(cr.speed / 58, 0.45, 1.35);
      const kindIndex = CREATURE_KINDS.indexOf(cr.kind);

      // Species-true animated spine wave!
      for (let k = 0; k < N; k++) {
        const s = k / (N - 1);
        const a = Math.max(0, k - 1);
        const b = Math.min(N - 1, k + 1);
        let tx = n[a * 2] - n[b * 2];
        let ty = n[a * 2 + 1] - n[b * 2 + 1];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;

        let off = 0;
        switch (meta.locomotion) {
          case "shark": {
            if (isUpstreamSharkKind(cr.kind)) {
              // Upstream stackedlol/ascii-sharks travelling body wave, verbatim:
              // growing toward the tail, swim from speed/60 clamped 0.4..1.4.
              const upstreamSwim = clamp(cr.speed / 60, 0.4, 1.4);
              const amp = L * 0.05 * (0.1 + 0.9 * Math.pow(s, 1.8)) * upstreamSwim;
              off = amp * Math.sin(cr.phase - s * 5.2);
            } else {
              // Whale shark: rock-steady flat head, slow majestic caudal sweep!
              const amp = L * 0.044 * (0.04 + 0.96 * Math.pow(s, 1.9)) * swim;
              off = amp * Math.sin(cr.phase * 0.85 - s * 4.8);
            }
            break;
          }
          case "ray": {
            // Manta & Eagle ray: steady gliding wing disc, silky undulating whip tail!
            const tailMask = Math.pow(clamp((s - 0.42) / 0.58, 0, 1), 1.45);
            off = L * 0.055 * tailMask * Math.sin(cr.phase * 1.4 - s * 6.5);
            break;
          }
          case "disc_ray": {
            const tailMask = Math.pow(clamp((s - 0.45) / 0.55, 0, 1), 1.3);
            off = L * 0.048 * tailMask * Math.sin(cr.phase * 1.6 - s * 6.8);
            break;
          }
          case "turtle": {
            // Rigid teardrop leatherback carapace: virtually zero snake wiggle!
            off = L * 0.004 * Math.sin(cr.phase * 1.08) * (1 - s);
            break;
          }
          case "jellyfish": {
            // Soft serene drift in the dome, flowing grace down the tentacle spine.
            const trailMask = Math.pow(clamp((s - 0.25) / 0.75, 0, 1), 1.25);
            off = L * 0.04 * trailMask * Math.sin(cr.phase * 1.1 - s * 4.6);
            break;
          }
          case "octopus": {
            const armMask = Math.pow(clamp((s - 0.24) / 0.76, 0, 1), 1.2);
            off = L * 0.042 * armMask * Math.sin(cr.phase * 1.35 - s * 5.2);
            break;
          }
          case "cetacean": {
            // Orca: taut muscular torpedo body (propulsion is vertical fluke beat!).
            const amp = L * 0.018 * Math.pow(s, 1.8) * swim;
            off = amp * Math.sin(cr.phase * 1.2 - s * 4.2);
            break;
          }
        }
        spine[k * 2] = n[k * 2] - ty * off;
        spine[k * 2 + 1] = n[k * 2 + 1] + tx * off;
      }

      arc[0] = 0;
      for (let k = 1; k < N; k++) {
        arc[k] =
          arc[k - 1] +
          Math.hypot(spine[k * 2] - spine[(k - 1) * 2], spine[k * 2 + 1] - spine[(k - 1) * 2 + 1]);
      }
      this.arcTotal = arc[N - 1] || 1;
      const hdx = spine[2] - spine[0];
      const hdy = spine[3] - spine[1];
      const hlen = Math.hypot(hdx, hdy) || 1;
      this.headUx = hdx / hlen;
      this.headUy = hdy / hlen;

      sampleIn.kind = cr.kind;
      sampleIn.phase = cr.phase;
      sampleIn.turn = cr.turn;
      sampleIn.id = cr.id;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let k = 0; k < N; k++) {
        const x = spine[k * 2];
        const y = spine[k * 2 + 1];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }

      const reach = L * (meta.reach + 0.05);
      const c0 = Math.max(0, Math.floor((minX - reach) / cw));
      const c1 = Math.min(cols - 1, Math.floor((maxX + reach) / cw));
      const r0 = Math.max(0, Math.floor((minY - reach) / ch));
      const r1 = Math.min(rows - 1, Math.floor((maxY + reach) / ch));
      if (c0 > c1 || r0 > r1) continue;

      const skipBeyond = reach + Math.hypot(cw, ch);
      const shadowDc = Math.round((L * 0.035) / cw) + 1;
      const shadowDr = Math.round((L * 0.02) / ch) + 1;
      const isThinStrands =
        cr.kind === "jellyfish" ||
        cr.kind === "octopus" ||
        cr.kind === "manta_ray" ||
        cr.kind === "eagle_ray" ||
        cr.kind === "honeycomb_ray";

      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const x = c * cw;
          const y = r * ch;
          const centerHit = this.evaluatePoint(x + cw / 2, y + ch / 2, L);
          if (!centerHit && this.hitDist > skipBeyond) continue;

          const flag = sampleOut.flag;
          const shade = sampleOut.shade;
          const s = sampleIn.s;
          const v = sampleIn.v;

          let hits = centerHit ? 1 : 0;
          let fallbackFlag = flag;
          let fallbackShade = shade;
          for (let k = 0; k < SUBSAMPLES.length; k += 2) {
            if (this.evaluatePoint(x + SUBSAMPLES[k] * cw, y + SUBSAMPLES[k + 1] * ch, L)) {
              hits++;
              if (!centerHit) {
                fallbackFlag = sampleOut.flag;
                fallbackShade = sampleOut.shade;
              }
            }
          }
          if (hits === 0) continue;
          const coverage = hits / 5;

          const i = r * cols + c;
          const key = (hash3(Math.round(s * 54), Math.round(v / (cw * 0.9)), cr.id) * 4294967295) >>> 0;
          cellKey[i] = key;
          cellDepth[i] = cr.depth;
          cellKind[i] = kindIndex;

          // Gossamer jellyfish tentacles & slender ray whip tails stay continuous even at 2/5 sub-cell hits!
          const thinCell =
            isThinStrands &&
            (fallbackFlag === FLAG_BIOLUM ||
              fallbackFlag === FLAG_TENTACLE ||
              (s > 0.44 && (cr.kind === "manta_ray" || cr.kind === "eagle_ray" || cr.kind === "honeycomb_ray")));
          const minCov = thinCell ? 0.36 : 0.6;
          if ((centerHit || thinCell) && coverage >= minCov) {
            const finalFlag = centerHit ? flag : fallbackFlag;
            const finalShade = centerHit ? shade : fallbackShade;
            cellFlag[i] = finalFlag;
            const flicker = (hash3(c, r, Math.floor(t * 6)) - 0.5) * 0.055;
            cellShade[i] = clamp(finalShade + flicker, 0, 1);
            if (finalFlag !== FLAG_TENTACLE) {
              const sc = c + shadowDc;
              const sr = r + shadowDr;
              if (sc < cols && sr < rows) cellShadow[sr * cols + sc] = 1;
            }
          } else {
            cellFlag[i] = FLAG_EDGE;
            cellShade[i] = coverage;
          }
        }
      }
    }
  }

  private drawCreatures(t: number) {
    const { ctx, cols, rows, cw, ch, cellFlag, cellShade, cellKey, cellDepth, cellKind, palette, stage } = this;
    const n = cols * rows;

    for (let i = 0; i < n; i++) {
      const flag = cellFlag[i];
      if (!flag) continue;
      const col = i % cols;
      const row = (i / cols) | 0;
      const x = col * cw;
      const y = row * ch;
      const key = cellKey[i];
      const shade = cellShade[i];
      const dim = 0.72 + 0.28 * cellDepth[i];
      const kind = CREATURE_KINDS[cellKind[i]] as CreatureKind;
      const upstream = isUpstreamSharkKind(kind);
      const [tr, tg, tb] = CREATURE_META[kind].tint;

      const tick = Math.floor(t * 2.4 + (key % 997) / 97);
      const roll = hash3(key, tick, 7);

      if (flag === FLAG_EDGE) {
        const set = shade >= 0.5 ? EDGE_HEAVY : EDGE_LIGHT;
        const g = (upstream ? 70 + shade * 80 : 72 + shade * 82) * dim;
        ctx.fillStyle =
          stage === "full" && palette.accents.length && roll < 0.07
            ? palette.accents[key % palette.accents.length]
            : palette.tone(g, tr, tg, tb);
        ctx.fillText(set[(key >>> 8) % set.length], x + cw / 2, y + ch / 2 + 1);
        continue;
      }

      // Translucent jellyfish tentacles: ethereal glowing characters without heavy opaque blocks!
      if (flag === FLAG_TENTACLE) {
        if (stage === "silhouette") {
          ctx.fillStyle = palette.tone(120 * dim, tr, tg, tb);
          ctx.fillRect(x + 1, y + 1, cw - 1, ch - 1);
          continue;
        }
        const wash = (24 + shade * 46) * dim;
        ctx.fillStyle = palette.isLight ? palette.tone(215 - shade * 55, tr, tg, tb) : palette.tone(wash, tr, tg, tb);
        ctx.fillRect(x + 1, y + 1, cw - 1, ch - 1);
        if (stage !== "full") continue;
        const glyph = TENTACLE_GLYPHS[(key >>> 8) % TENTACLE_GLYPHS.length];
        ctx.fillStyle = palette.isLight
          ? palette.glyphLit
          : palette.biolumGlyphs[(key + Math.floor(t * 2)) % palette.biolumGlyphs.length];
        ctx.fillText(glyph, x + cw / 2, y + ch / 2 + 1);
        continue;
      }

      let level: number;
      let glyph: string;
      let customBlock: string | null = null;

      if (flag === FLAG_RIDGE) {
        level = kind === "whale_shark" ? 148 + shade * 45 : 226;
        glyph = RIDGE_GLYPHS[(key >>> 8) % RIDGE_GLYPHS.length];
      } else if (flag === FLAG_KEEL) {
        level = 132 + shade * 68;
        glyph = KEEL_GLYPHS[(key >>> 8) % KEEL_GLYPHS.length];
      } else if (flag === FLAG_EYE) {
        level = 12;
        glyph = "o";
      } else if (flag === FLAG_MARK) {
        // Upstream: level 24 + shade*22, glyphs "#%@".
        level = upstream ? 24 + shade * 22 : 18 + shade * 22;
        glyph = upstream
          ? "#%@"[(key >>> 8) % 3]
          : MARK_GLYPHS[(key >>> 8) % MARK_GLYPHS.length];
      } else if (flag === FLAG_BAR) {
        // Whale shark pale transverse checkerboard stripe: delicate lifted silver-slate line.
        level = 68 + shade * 48;
        glyph = BAR_GLYPHS[(key >>> 8) % BAR_GLYPHS.length];
      } else if (flag === FLAG_SPOT || flag === FLAG_FLECK) {
        if (upstream) {
          // Upstream levels/glyphs: 40 + shade*130, spots "oo°", flecks "·°·".
          level = 40 + shade * 130;
          glyph =
            flag === FLAG_SPOT ? "oo°"[(key >>> 8) % 3] : "·°·"[(key >>> 8) % 3];
        } else if (kind === "whale_shark") {
          // Luminous cream-white constellation spot over deep dark slate-navy hide!
          level = flag === FLAG_SPOT ? 54 + shade * 68 : 38 + shade * 62;
          glyph =
            flag === FLAG_SPOT
              ? WHALE_SPOT_GLYPHS[(key >>> 8) % WHALE_SPOT_GLYPHS.length]
              : FLECK_GLYPHS[(key >>> 8) % FLECK_GLYPHS.length];
          if (!palette.isLight && flag === FLAG_SPOT && stage !== "silhouette") {
            // Luminous pearl-slate halo on primary whale shark spots so each spot gleams cleanly!
            const h = Math.round((76 + shade * 46) * dim);
            customBlock = `rgb(${Math.min(255, Math.round(h * 0.78))},${Math.min(255, Math.round(h * 0.92))},${Math.min(255, Math.round(h * 1.14))})`;
          }
        } else {
          level = kind === "eagle_ray" ? 64 + shade * 105 : 42 + shade * 116;
          glyph =
            flag === FLAG_SPOT
              ? SPOT_GLYPHS[(key >>> 8) % SPOT_GLYPHS.length]
              : FLECK_GLYPHS[(key >>> 8) % FLECK_GLYPHS.length];
          if (kind === "eagle_ray" && !palette.isLight && flag === FLAG_SPOT && stage !== "silhouette") {
            // Pale halo block so each white ocellus gleams over the deep navy disc.
            const h = Math.round((92 + shade * 58) * dim);
            customBlock = `rgb(${Math.min(255, Math.round(h * 0.82))},${Math.min(255, Math.round(h * 0.91))},${Math.min(255, Math.round(h * 1.1))})`;
          }
        }
      } else if (flag === FLAG_MOUTH) {
        level = upstream ? 72 : 74;
        glyph = "=";
      } else if (flag === FLAG_BLAZE) {
        // Stark gleaming ivory-white blazes (Manta shoulder chevrons, Orca eye patches)!
        level = 212 + shade * 40;
        glyph = BLAZE_GLYPHS[(key >>> 8) % BLAZE_GLYPHS.length];
        if (!palette.isLight && stage !== "silhouette") {
          const b = Math.min(255, Math.round(level * dim));
          customBlock = `rgb(${Math.min(255, b)},${Math.min(255, b + 4)},${Math.min(255, b + 10)})`;
        }
      } else if (flag === FLAG_SADDLE) {
        // Misty pale silver-grey saddle patch (Orca) / pineal spot (Leatherback).
        level = 138 + shade * 68;
        glyph = SKIN_RAMP[clamp(Math.floor((1 - shade) * 5), 0, SKIN_RAMP.length - 1)];
      } else if (flag === FLAG_ELECTRIC) {
        // Iridescent electric cyan-blue spots & tail stripes on Blue-Spotted Ribbontail Ray!
        level = 155 + shade * 65;
        glyph = ELECTRIC_GLYPHS[(key >>> 8) % ELECTRIC_GLYPHS.length];
        if (stage !== "silhouette") customBlock = palette.electricBlock;
      } else if (flag === FLAG_BIOLUM) {
        // Pulsing bioluminescence on Jellyfish rim, gonads, and tentacle waves!
        level = 64 + shade * 85;
        glyph = BIOLUM_GLYPHS[(key >>> 8) % BIOLUM_GLYPHS.length];
      } else if (flag === FLAG_CHROME) {
        // Living chromatophore wave on Giant Pacific Octopus!
        level = 82 + shade * 145;
        glyph = CHROME_GLYPHS[(key >>> 8) % CHROME_GLYPHS.length];
      } else if (flag === FLAG_FIN) {
        level = upstream ? 40 + shade * 120 : kind === "whale_shark" ? 26 + shade * 88 : 36 + shade * 124;
        glyph = FIN_GLYPHS[(key >>> 8) % FIN_GLYPHS.length];
      } else {
        level = upstream ? 46 + shade * 160 : kind === "whale_shark" ? 24 + shade * 116 : 42 + shade * 162;
        const jitter = ((key >>> 4) % 3) - 1;
        glyph = SKIN_RAMP[clamp(Math.floor((1 - shade) * 8.99) + jitter, 0, SKIN_RAMP.length - 1)];
      }

      if (stage === "silhouette") {
        level = 150;
        customBlock = null;
      }
      level *= dim;

      ctx.fillStyle = customBlock ?? palette.tone(level, tr, tg, tb);
      ctx.fillRect(x + 1, y + 1, cw - 1, ch - 1);
      if (stage !== "full") continue;

      let color: string;
      if (flag === FLAG_EYE) color = palette.eye;
      else if (flag === FLAG_MARK) color = palette.tone(upstream ? 70 : 68, tr, tg, tb);
      else if (flag === FLAG_BAR) color = palette.isLight ? "#f7f6f3" : "#b8cde8";
      else if (flag === FLAG_SPOT) color = kind === "whale_shark" && !palette.isLight ? "#fffdf5" : palette.spot;
      else if (flag === FLAG_FLECK) color = kind === "whale_shark" && !palette.isLight ? "#dce8fb" : palette.spot;
      else if (flag === FLAG_MOUTH) color = palette.mouth;
      else if (flag === FLAG_BLAZE) color = palette.blazeGlyph;
      else if (flag === FLAG_ELECTRIC) color = palette.electricGlyph;
      else if (flag === FLAG_BIOLUM) {
        color = palette.biolumGlyphs[(key + Math.floor(t * 2.2)) % palette.biolumGlyphs.length];
      } else if (flag === FLAG_CHROME) {
        color = palette.chromeGlyphs[(key + Math.floor(t * 1.8)) % palette.chromeGlyphs.length];
      } else if (
        palette.accents.length &&
        roll < (upstream ? 0.09 : kind === "whale_shark" ? 0.015 : kind === "orca" || kind === "octopus" ? 0.02 : 0.055)
      ) {
        color =
          kind === "orca" || kind === "whale_shark"
            ? "#6fd8ff"
            : palette.accents[key % palette.accents.length];
      } else if (roll < (upstream ? 0.13 : kind === "whale_shark" ? 0.04 : 0.105)) {
        color = palette.fleck;
      } else {
        color = shade > 0.55 ? palette.glyphLit : palette.glyphShadow;
      }

      ctx.fillStyle = color;
      ctx.fillText(glyph, x + cw / 2, y + ch / 2 + 1);
    }
  }

  private drawSpines(world: World) {
    const { ctx, palette } = this;
    ctx.strokeStyle = palette.line;
    ctx.fillStyle = palette.line;
    ctx.lineWidth = 1;
    for (const cr of world.creatures) {
      const n = cr.nodes;
      ctx.beginPath();
      ctx.moveTo(n[0], n[1]);
      for (let k = 1; k < SPINE_NODES; k++) ctx.lineTo(n[k * 2], n[k * 2 + 1]);
      ctx.stroke();
      for (let k = 0; k < SPINE_NODES; k++) ctx.fillText(k === 0 ? "o" : "+", n[k * 2], n[k * 2 + 1]);
    }
  }

  // ── Fish, heat, wake dots ───────────────────────────────────────────

  private markFish(world: World) {
    const { fishStamp, fishBuckets, cellFlag } = this;
    const frame = ++this.frameId;
    for (const bucket of fishBuckets) bucket.length = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const f of world.fish) {
        if (!f.alive || (f.depth > 0.78 ? 0 : 1) !== pass) continue;
        const i = this.cellIndex(f.x, f.y);
        if (i < 0 || fishStamp[i] === frame || cellFlag[i]) continue;
        fishStamp[i] = frame;
        const glint = clamp(Math.abs(f.turn) / 3.5, 0, 1);
        const v = 0.3 + (0.4 * (f.depth - 0.55)) / 0.45 + 0.3 * Math.max(glint, f.alarm);
        fishBuckets[clamp(Math.floor(v * FISH_ALPHAS.length), 0, FISH_ALPHAS.length - 1)].push(i);
      }
    }
  }

  private drawFish() {
    const { ctx, cw, ch, cols, fishBuckets } = this;
    for (let b = 0; b < fishBuckets.length; b++) {
      const bucket = fishBuckets[b];
      if (!bucket.length) continue;
      ctx.fillStyle = this.fishStyles[b];
      for (const i of bucket) {
        ctx.fillText("-", (i % cols) * cw + cw / 2, ((i / cols) | 0) * ch + ch / 2 + 1);
      }
    }
  }

  private drawHeat() {
    const { ctx, heat, cols, cw, ch, palette } = this;
    for (let i = 0; i < heat.length; i++) {
      const h = heat[i];
      if (h < 0.08) continue;
      const col = i % cols;
      const row = (i / cols) | 0;
      const [r, g, b] = h > 0.5 ? palette.heatHot : palette.heatCool;
      ctx.fillStyle = `rgba(${r},${g},${b},${(h > 0.5 ? h : h * 1.6).toFixed(2)})`;
      ctx.fillText(h > 0.6 ? "*" : "·", col * cw + cw / 2, row * ch + ch / 2 + 1);
    }
  }

  private drawDots(t: number) {
    const { ctx, cols, rows, cw, ch, dotKind, dotPhase, dotFreq, energy, cellFlag, cellShadow, fishStamp, frameId } = this;
    const { bucketOf, bucketOrder, bucketCounts } = this;
    const n = cols * rows;
    const SKIP = bucketCounts.length - 1;
    bucketCounts.fill(0);

    for (let i = 0; i < n; i++) {
      const e = energy[i];
      const kind = dotKind[i];
      if (cellFlag[i] || fishStamp[i] === frameId || (kind === 0 && e < 0.45)) {
        bucketOf[i] = SKIP;
        continue;
      }
      let bucket: number;
      if (e > 0.45) {
        const level = clamp(Math.floor((e - 0.45) * 5), 0, ALPHA_LEVELS - 1);
        bucket = WAKE * ALPHA_LEVELS + level;
      } else {
        const col = i % cols;
        const row = (i / cols) | 0;
        const twinkle = 0.5 + 0.5 * Math.sin(t * dotFreq[i] + dotPhase[i]);
        const caustic = 0.85 + 0.15 * Math.sin(col * 0.11 + t * 0.35) * Math.sin(row * 0.17 - t * 0.27);
        let v = clamp((0.55 + 0.45 * twinkle) * caustic + e * 2, 0, 1);
        if (cellShadow[i]) v *= 0.2;
        bucket = (kind - 1) * ALPHA_LEVELS + clamp(Math.floor(v * ALPHA_LEVELS), 0, ALPHA_LEVELS - 1);
      }
      bucketOf[i] = bucket;
      bucketCounts[bucket]++;
    }

    const starts = new Int32Array(bucketCounts.length);
    for (let b = 1; b < bucketCounts.length; b++) starts[b] = starts[b - 1] + bucketCounts[b - 1];
    const cursor = starts.slice();
    for (let i = 0; i < n; i++) {
      const b = bucketOf[i];
      if (b !== SKIP) bucketOrder[cursor[b]++] = i;
    }

    const small = Math.max(2, Math.round(cw * 0.19));
    const large = small + 1;
    for (let b = 0; b < SKIP; b++) {
      const count = bucketCounts[b];
      if (!count) continue;
      ctx.fillStyle = this.dotStyles[b];
      const size = b >= WAKE * ALPHA_LEVELS ? large : small;
      const start = starts[b];
      for (let k = start; k < start + count; k++) {
        const i = bucketOrder[k];
        const col = i % cols;
        const row = (i / cols) | 0;
        ctx.fillRect(Math.round(col * cw + cw * 0.66 - size / 2), Math.round(row * ch + ch * 0.64 - size / 2), size, size);
      }
    }
  }
}
