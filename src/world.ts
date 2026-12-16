/**
 * Artificial-life ocean simulation: schooling fish (Reynolds boids in Couzin zones)
 * and sixteen distinct marine megafauna with species-true steering, pulsing jet
 * propulsion, filter-feeding, and predator-prey dynamics.
 */
import { CREATURE_META, type CreatureKind } from "./creatures";
import { angleDiff, clamp, current, rand, randInt, TAU } from "./math";
import { isUpstreamSharkKind } from "./sharks";
import { pickSpecies, SPECIES } from "./species";

export const SPINE_NODES = 20;

export type CreatureSpec = { kind: CreatureKind; size: number };

// Default hero cast: Colossal Whale Shark centerpiece with Giant Manta, Spotted Eagle Ray, and Leatherback.
export const DEFAULT_CREATURES: CreatureSpec[] = [
  { kind: "whale_shark", size: 1.48 },
  { kind: "manta_ray", size: 0.98 },
  { kind: "eagle_ray", size: 0.84 },
  { kind: "leatherback", size: 0.84 },
];

export interface Fish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  species: number;
  alarm: number;
  alive: boolean;
  respawnAt: number;
  phase: number;
  turn: number;
  depth: number;
  millDir: 1 | -1;
}

export interface Creature {
  id: number;
  kind: CreatureKind;
  length: number;
  /** Spine positions, head/snout first: [x0, y0, x1, y1, ...]. */
  nodes: Float32Array;
  heading: number;
  speed: number;
  phase: number;
  turn: number;
  hunger: number;
  wander: number;
  orbitDir: 1 | -1;
  orbitRadius: number;
  target: Fish | null;
  retargetAt: number;
  depth: number;
}

export interface WorldEvent {
  kind: "eat" | "splash";
  x: number;
  y: number;
}

const FISH_SEPARATION_K = 420;
const FISH_ALIGN_K = 1.4;
const FISH_COHESION_K = 1;
const FISH_FLEE_K = 1100;
const BLIND_COS = -0.6;

export class World {
  width = 0;
  height = 0;
  time = 0;
  fish: Fish[] = [];
  creatures: Creature[] = [];
  events: WorldEvent[] = [];
  pointer = { x: 0, y: 0, active: false };

  private perception = 60;
  private sepX: number[] = [];
  private sepY: number[] = [];
  private foreignSep = 40;
  private bucketCols = 0;
  private bucketRows = 0;
  private bucketHead = new Int32Array(0);
  private bucketCount = new Uint16Array(0);
  private bucketNext = new Int32Array(0);
  private lastSpawn = 0;
  private tmp = { x: 0, y: 0 };

  constructor(
    private creatureSpecs: CreatureSpec[] = DEFAULT_CREATURES,
    private fishCount?: number,
    private clearCentre = false,
    private contain = false,
  ) {}

  setCreatureSpecs(specs: CreatureSpec[]) {
    this.creatureSpecs = specs;
    if (this.width > 0 && this.height > 0) this.seedCreatures();
  }

  setFishCount(count: number | undefined) {
    this.fishCount = count;
    if (this.width > 0 && this.height > 0) this.seedFish();
  }

  private insetFor(kind: CreatureKind, length: number) {
    const meta = CREATURE_META[kind];
    return length * Math.max(0.32, Math.min(0.54, meta.reach * 0.84));
  }

  private fitInFrame(nodes: Float32Array, inset: number) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let k = 0; k < SPINE_NODES; k++) {
      const x = nodes[k * 2];
      const y = nodes[k * 2 + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const sx = minX < inset ? inset - minX : maxX > this.width - inset ? this.width - inset - maxX : 0;
    const sy = minY < inset ? inset - minY : maxY > this.height - inset ? this.height - inset - maxY : 0;
    if (sx === 0 && sy === 0) return;
    for (let k = 0; k < SPINE_NODES; k++) {
      nodes[k * 2] += sx;
      nodes[k * 2 + 1] += sy;
    }
  }

  resize(width: number, height: number, cellW: number, cellH: number) {
    const first = this.width === 0;
    this.width = width;
    this.height = height;
    this.sepX = SPECIES.map((sp) => sp.spacing[0] * cellW);
    this.sepY = SPECIES.map((sp) => sp.spacing[1] * cellH);
    this.perception = Math.max(cellH * 3, cellW * 5.5);
    this.foreignSep = cellW * 3;

    if (first || (this.creatures.length === 0 && this.creatureSpecs.length > 0)) {
      this.seed();
      return;
    }
    for (const f of this.fish) {
      f.x = clamp(f.x, 0, width);
      f.y = clamp(f.y, 0, height);
    }
  }

  seed() {
    this.seedCreatures();
    this.seedFish();
  }

  private seedCreatures() {
    const { width: W, height: H } = this;
    const minSide = Math.min(W, H);
    const baseLength = clamp(minSide * 0.45, 165, 420);
    const count = this.creatureSpecs.length;

    this.creatures = [];
    for (let i = 0; i < count; i++) {
      const { kind, size } = this.creatureSpecs[i];
      const meta = CREATURE_META[kind];
      const length = baseLength * size;
      const inset = this.insetFor(kind, length);
      const orbitRadius = this.contain
        ? Math.max(
            minSide * 0.08,
            Math.min(
              minSide * rand(0.24, 0.36),
              Math.max(12, H / 2 - inset - length * 0.08),
              Math.max(12, (W / 2 - inset) / ((W / minSide) * 0.88)),
            ),
          )
        : minSide * rand(0.24, 0.38);

      // Solo originals centre-seed; solo upstream sharks keep the upstream
      // orbit seed (on the patrol ellipse, heading tangent) from ascii-sharks.
      const centredSolo = count === 1 && !isUpstreamSharkKind(kind);
      const a = centredSolo ? rand(-0.4, 0.4) : (i / count) * TAU + rand(-0.35, 0.35);
      const orbitDir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const x =
        centredSolo
          ? W * 0.56
          : W / 2 + Math.cos(a) * orbitRadius * (W / minSide) * 0.85;
      const y =
        centredSolo
          ? H * 0.5
          : H / 2 + Math.sin(a) * orbitRadius;
      const heading = centredSolo ? rand(-0.45, 0.45) : a + (orbitDir * Math.PI) / 2;

      const nodes = new Float32Array(SPINE_NODES * 2);
      const seg = length / (SPINE_NODES - 1);
      for (let n = 0; n < SPINE_NODES; n++) {
        nodes[n * 2] = x - Math.cos(heading) * seg * n;
        nodes[n * 2 + 1] = y - Math.sin(heading) * seg * n;
      }
      if (this.contain) this.fitInFrame(nodes, inset);

      this.creatures.push({
        id: i + 1,
        kind,
        length,
        nodes,
        heading,
        speed: 30 * meta.speedScale,
        phase: rand(0, TAU),
        turn: 0,
        hunger: rand(0.25, 0.72),
        wander: 0,
        orbitDir,
        orbitRadius,
        target: null,
        retargetAt: 0,
        depth: clamp(size * 0.85, 0.45, 1),
      });
    }
    // Smaller / deeper creatures draw first so larger foreground giants glide over them.
    this.creatures.sort((a, b) => a.length - b.length);
  }

  private seedFish() {
    const { width: W, height: H } = this;
    const total = this.fishCount ?? clamp(Math.round((W * H) / 4600), 80, 320);
    this.fish = [];
    while (this.fish.length < total) {
      const species = pickSpecies();
      const sp = SPECIES[species];
      const size = Math.min(randInt(sp.schoolSize[0], sp.schoolSize[1]), total - this.fish.length);
      const millDir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      const cx = rand(W * 0.06, W * 0.94);
      const cy = rand(H * 0.08, H * 0.92);
      const dir = (Math.random() < 0.5 ? 0 : Math.PI) + rand(-0.5, 0.5);
      for (let k = 0; k < size; k++) {
        this.fish.push({
          x: cx + rand(-1, 1) * this.sepX[species] * Math.sqrt(size),
          y: cy + rand(-1, 1) * this.sepY[species] * Math.sqrt(size) * 0.6,
          vx: Math.cos(dir) * sp.cruise,
          vy: Math.sin(dir) * sp.cruise,
          species,
          alarm: 0,
          alive: true,
          respawnAt: 0,
          phase: rand(0, TAU),
          turn: 0,
          depth: rand(0.55, 1),
          millDir,
        });
      }
    }
    this.bucketNext = new Int32Array(this.fish.length);
  }

  /**
   * Paint the wake (energy) field at a point without scattering fish —
   * the pointer-trail twin of splash(), used for sweep-to-paint trails.
   * The renderer stamps the same energy blob it stamps for a splash event.
   */
  paintWake(x: number, y: number) {
    this.events.push({ kind: "splash", x, y });
  }

  splash(x: number, y: number) {
    this.events.push({ kind: "splash", x, y });
    const r = 240;
    for (const f of this.fish) {
      if (!f.alive) continue;
      const dx = f.x - x;
      const dy = f.y - y;
      const d = Math.hypot(dx, dy);
      if (d > r || d < 1e-3) continue;
      const k = (1 - d / r) * 260;
      f.vx += (dx / d) * k;
      f.vy += (dy / d) * k;
      f.alarm = 1;
    }
  }

  step(dt: number) {
    this.time += dt;
    this.rebuildHash();
    this.stepFish(dt);
    this.stepCreatures(dt);
    this.respawn();
  }

  private rebuildHash() {
    const size = this.perception;
    const pad = 2;
    this.bucketCols = Math.ceil(this.width / size) + pad * 2;
    this.bucketRows = Math.ceil(this.height / size) + pad * 2;
    const n = this.bucketCols * this.bucketRows;
    if (this.bucketHead.length !== n) {
      this.bucketHead = new Int32Array(n);
      this.bucketCount = new Uint16Array(n);
    }
    this.bucketHead.fill(-1);
    this.bucketCount.fill(0);
    if (this.bucketNext.length !== this.fish.length) {
      this.bucketNext = new Int32Array(this.fish.length);
    }
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      if (!f.alive) continue;
      const b = this.bucketOf(f.x, f.y);
      this.bucketNext[i] = this.bucketHead[b];
      this.bucketHead[b] = i;
      this.bucketCount[b]++;
    }
  }

  private bucketOf(x: number, y: number) {
    const size = this.perception;
    const c = clamp(Math.floor(x / size) + 2, 0, this.bucketCols - 1);
    const r = clamp(Math.floor(y / size) + 2, 0, this.bucketRows - 1);
    return r * this.bucketCols + c;
  }

  private stepFish(dt: number) {
    const { fish, creatures, pointer, width: W, height: H, time } = this;
    const R = this.perception;
    const R2 = R * R;
    const foreignSep = this.foreignSep;
    const size = this.perception;
    const cols = this.bucketCols;
    const rows = this.bucketRows;
    const head = this.bucketHead;
    const next = this.bucketNext;
    const cur = this.tmp;
    const calmDecay = Math.exp(-dt * 0.7);
    const contagion = Math.min(1, dt * 6);

    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      if (!f.alive) continue;
      const sp = SPECIES[f.species];
      const spread = 1 + 1.8 * f.alarm;
      const sepX = this.sepX[f.species] * spread;
      const sepY = this.sepY[f.species] * spread;

      const speed = Math.hypot(f.vx, f.vy) || 1;
      const hx = f.vx / speed;
      const hy = f.vy / speed;

      let ax = 0;
      let ay = 0;
      let sx = 0;
      let sy = 0;
      let avx = 0;
      let avy = 0;
      let cx = 0;
      let cy = 0;
      let n = 0;
      let neighbourAlarm = 0;

      const bc = clamp(Math.floor(f.x / size) + 2, 0, cols - 1);
      const br = clamp(Math.floor(f.y / size) + 2, 0, rows - 1);
      for (let r = Math.max(0, br - 1); r <= Math.min(rows - 1, br + 1); r++) {
        for (let c = Math.max(0, bc - 1); c <= Math.min(cols - 1, bc + 1); c++) {
          let j = head[r * cols + c];
          while (j !== -1) {
            if (j !== i) {
              const o = fish[j];
              const dx = o.x - f.x;
              const dy = o.y - f.y;
              const d2 = dx * dx + dy * dy;
              if (d2 < R2 && d2 > 1e-6) {
                const d = Math.sqrt(d2);
                if ((dx * hx + dy * hy) / d > BLIND_COS) {
                  const qx = dx / sepX;
                  const qy = dy / sepY;
                  const q2 = qx * qx + qy * qy;
                  if (q2 < 1) {
                    const q = Math.sqrt(q2) || 1e-3;
                    const k = (1 - q) / q;
                    sx -= qx * k;
                    sy -= qy * k;
                  }
                  if (o.species === f.species) {
                    avx += o.vx;
                    avy += o.vy;
                    cx += dx;
                    cy += dy;
                    n++;
                  } else if (d < foreignSep) {
                    const k = ((1 - d / foreignSep) / d) * 0.6;
                    sx -= dx * k;
                    sy -= dy * k;
                  }
                  if (o.alarm > neighbourAlarm) neighbourAlarm = o.alarm;
                }
              }
            }
            j = next[j];
          }
        }
      }

      ax += sx * FISH_SEPARATION_K;
      ay += sy * FISH_SEPARATION_K;
      if (n > 0) {
        const alignK = FISH_ALIGN_K * sp.align;
        const cohesionK = FISH_COHESION_K * sp.cohesion * (1 - 0.8 * f.alarm);
        ax += (avx / n - f.vx) * alignK + (cx / n) * cohesionK;
        ay += (avy / n - f.vy) * alignK + (cy / n) * cohesionK;
        if (sp.mill > 0) {
          const cl = Math.hypot(cx, cy) || 1;
          ax += (-cy / cl) * f.millDir * sp.mill * (1 - f.alarm);
          ay += (cx / cl) * f.millDir * sp.mill * (1 - f.alarm);
        }
      }

      // Fountain avoidance around marine giants (gentle parting around filter-feeders, sharp flee from orcas).
      let fear = 0;
      for (const cr of creatures) {
        const meta = CREATURE_META[cr.kind];
        const scareScale = meta.huntStyle === "predator" ? 1.15 : meta.huntStyle === "drift" ? 0.55 : 0.78;
        const fearR = (cr.length * 0.55 + 54) * scareScale;
        let best = Infinity;
        let bx = 0;
        let by = 0;
        for (let k = 0; k <= 12; k += 3) {
          const nx = cr.nodes[k * 2];
          const ny = cr.nodes[k * 2 + 1];
          const d2 = (f.x - nx) ** 2 + (f.y - ny) ** 2;
          if (d2 < best) {
            best = d2;
            bx = nx;
            by = ny;
          }
        }
        const d = Math.sqrt(best);
        if (d >= fearR || d < 1e-3) continue;
        let w = 1 - d / fearR;
        w *= w;
        const awayX = (f.x - bx) / d;
        const awayY = (f.y - by) / d;
        const shx = Math.cos(cr.heading);
        const shy = Math.sin(cr.heading);
        const side = shx * (f.y - cr.nodes[1]) - shy * (f.x - cr.nodes[0]) >= 0 ? 1 : -1;
        const fleeMult = meta.huntStyle === "predator" ? 1.05 : 0.72;
        ax += (awayX * 0.7 - shy * side * 0.9) * FISH_FLEE_K * fleeMult * w;
        ay += (awayY * 0.7 + shx * side * 0.9) * FISH_FLEE_K * fleeMult * w;
        fear = Math.max(fear, Math.sqrt(w) * (meta.huntStyle === "predator" ? 1 : 0.65));
      }

      if (pointer.active) {
        const pr = 130;
        const dx = f.x - pointer.x;
        const dy = f.y - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < pr && d > 1e-3) {
          const w = (1 - d / pr) ** 2;
          ax += (dx / d) * FISH_FLEE_K * w;
          ay += (dy / d) * FISH_FLEE_K * w;
          fear = Math.max(fear, Math.sqrt(w) * 0.8);
        }
      }

      let alarm = Math.max(f.alarm * calmDecay, fear);
      const relayed = neighbourAlarm * 0.86;
      if (relayed > alarm) alarm += (relayed - alarm) * contagion;
      f.alarm = alarm;

      const m = 36;
      if (f.x < m) ax += (m - f.x) * 7;
      else if (f.x > W - m) ax -= (f.x - (W - m)) * 7;
      if (f.y < m) ay += (m - f.y) * 7;
      else if (f.y > H - m) ay -= (f.y - (H - m)) * 7;

      current(f.x, f.y, time, cur);
      ax += cur.x * 0.5 + (Math.random() - 0.5) * sp.jitter;
      ay += cur.y * 0.5 + (Math.random() - 0.5) * sp.jitter;
      ay -= f.vy * sp.verticalDrag * (1 - 0.7 * f.alarm);

      const preferred = sp.cruise * (1 + 1.3 * f.alarm);
      ax += (preferred - speed) * hx * 1.6;
      ay += (preferred - speed) * hy * 1.6;

      const before = Math.atan2(f.vy, f.vx);
      f.vx += ax * dt;
      f.vy += ay * dt;
      const maxSpeed = sp.maxSpeed * (1 + 1.8 * f.alarm);
      const s = Math.hypot(f.vx, f.vy);
      if (s > maxSpeed) {
        f.vx *= maxSpeed / s;
        f.vy *= maxSpeed / s;
      } else if (s < sp.minSpeed && s > 1e-3) {
        f.vx *= sp.minSpeed / s;
        f.vy *= sp.minSpeed / s;
      }
      f.turn += (angleDiff(before, Math.atan2(f.vy, f.vx)) / dt - f.turn) * Math.min(1, dt * 8);
      f.phase += dt * (7 + Math.hypot(f.vx, f.vy) * 0.12);
      f.x = clamp(f.x + f.vx * dt, -60, W + 60);
      f.y = clamp(f.y + f.vy * dt, -60, H + 60);
    }
  }

  private stepCreatures(dt: number) {
    const { creatures, width: W, height: H, time } = this;
    const minSide = Math.min(W, H);
    const cxW = W / 2;
    const cyW = H / 2;

    for (const cr of creatures) {
      const meta = CREATURE_META[cr.kind];
      const L = cr.length;
      const nodes = cr.nodes;
      const hx = nodes[0];
      const hy = nodes[1];

      cr.hunger = Math.min(1, cr.hunger + dt * 0.028);

      let dx = Math.cos(cr.heading);
      let dy = Math.sin(cr.heading);

      cr.wander = clamp(cr.wander + (Math.random() - 0.5) * dt * 2.6, -1.0, 1.0);
      dx += Math.cos(cr.heading + cr.wander) * 0.42;
      dy += Math.sin(cr.heading + cr.wander) * 0.42;

      let hunting = false;
      let closing = 0;

      if (meta.huntStyle === "predator" || meta.huntStyle === "filter") {
        if (time >= cr.retargetAt) {
          cr.target = this.findPrey(cr, meta.huntStyle === "filter");
          cr.retargetAt = time + 0.55;
        }
        const t = cr.target;
        if (t && t.alive && cr.hunger > 0.35) {
          const tx = t.x + t.vx * 0.35 - hx;
          const ty = t.y + t.vy * 0.35 - hy;
          const d = Math.hypot(tx, ty) || 1;
          const w = meta.huntStyle === "filter" ? 0.8 + 1.0 * cr.hunger : 1.3 + 2.4 * cr.hunger;
          dx += (tx / d) * w;
          dy += (ty / d) * w;
          hunting = meta.huntStyle === "predator";
          closing = clamp(1 - d / (L * 0.9), 0, 1);
        }
      }

      if (!hunting) {
        // Serene wide-arc pelagic patrol.
        const rx = (hx - cxW) / (W / minSide);
        const ry = hy - cyW;
        const r = Math.hypot(rx, ry) || 1;
        const radius = cr.orbitRadius * (1 + 0.16 * Math.sin(time * 0.06 + cr.id));
        const radial = clamp((radius - r) / radius, -1, 1);
        dx += ((-ry / r) * cr.orbitDir + (rx / r) * radial * 0.85) * 0.58;
        dy += ((rx / r) * cr.orbitDir + (ry / r) * radial * 0.85) * 0.58;
      }

      // Give other giants respectful clearance.
      for (const other of creatures) {
        if (other === cr) continue;
        for (let k = 0; k < SPINE_NODES; k += 4) {
          const ox = hx - other.nodes[k * 2];
          const oy = hy - other.nodes[k * 2 + 1];
          const d = Math.hypot(ox, oy);
          const range = (L + other.length) * 0.48;
          if (d < range && d > 1e-3) {
            const w = (1 - d / range) * 3.1;
            dx += (ox / d) * w;
            dy += (oy / d) * w;
          }
        }
      }

      const ex = (hx - cxW) / (W * 0.3);
      const ey = (hy - cyW) / (H * 0.16);
      const e2 = ex * ex + ey * ey;
      if (this.clearCentre && e2 < 1) {
        const e = Math.sqrt(e2) || 1e-3;
        const w = (1 - e) * (hunting ? 1 : 2.5);
        dx += (ex / e) * w;
        dy += (ey / e) * w;
      }

      const inset = this.insetFor(cr.kind, L);
      if (this.contain) {
        const band = L * 0.62;
        let minX = hx;
        let maxX = hx;
        let minY = hy;
        let maxY = hy;
        for (let k = 1; k < SPINE_NODES; k++) {
          const x = nodes[k * 2];
          const y = nodes[k * 2 + 1];
          if (x < minX) minX = x;
          else if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          else if (y > maxY) maxY = y;
        }
        let px = 0;
        let py = 0;
        if (minX - inset < band) px += 1 - (minX - inset) / band;
        if (W - inset - maxX < band) px -= 1 - (W - inset - maxX) / band;
        if (minY - inset < band) py += 1 - (minY - inset) / band;
        if (H - inset - maxY < band) py -= 1 - (H - inset - maxY) / band;
        const m = Math.hypot(px, py);
        if (m > 1e-3) {
          const w = Math.sqrt(Math.min(1, m)) * 8;
          dx += (px / m) * w;
          dy += (py / m) * w;
        }
      } else {
        const over = Math.max(-hx, hx - W, -hy, hy - H);
        if (over > -L * 0.05) {
          const w = clamp((over + L * 0.05) / (L * 0.35), 0, 1) * 3.5;
          const toX = cxW - hx;
          const toY = cyW - hy;
          const d = Math.hypot(toX, toY) || 1;
          dx += (toX / d) * w;
          dy += (toY / d) * w;
        }
      }

      const desired = Math.atan2(dy, dx);
      const baseAgility = (hunting ? 1.55 + closing : 0.78) * meta.agilityScale;
      const agility = Math.min(baseAgility, Math.max(0.35, cr.speed / (L * 0.22)));
      const maxTurn = agility * dt;
      const turned = clamp(angleDiff(cr.heading, desired), -maxTurn, maxTurn);
      cr.heading += turned;
      cr.turn += (turned / dt - cr.turn) * Math.min(1, dt * 3);

      // Species-specific cruising speed & rhythmic propulsion surges!
      const cruise = (30 + L * 0.04) * meta.speedScale;
      let targetSpeed = hunting ? cruise * (1.42 + closing * 1.35) : cruise;
      if (meta.locomotion === "jellyfish") {
        // Bell contraction sends a smooth forward surge, then glides gently!
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(cr.phase * 1.35), 1.6);
        targetSpeed = cruise * (0.48 + 1.25 * pulse);
      } else if (meta.locomotion === "octopus") {
        const jet = 0.5 + 0.5 * Math.sin(cr.phase * 1.45);
        targetSpeed *= 0.75 + 0.55 * jet;
      } else if (meta.locomotion === "turtle") {
        // Gentle surge on the power downstroke of the front flippers.
        const strokeSurge = Math.max(0, Math.sin(cr.phase * 1.08));
        targetSpeed *= 0.80 + 0.42 * strokeSurge;
      }

      cr.speed += (targetSpeed - cr.speed) * Math.min(1, dt * 1.6);
      // Upstream sharks keep their world.ts tail-beat rate verbatim.
      const phaseRate = isUpstreamSharkKind(cr.kind)
        ? 2 + cr.speed / 24
        : meta.locomotion === "jellyfish"
          ? 1.65
          : 1.9 + cr.speed / 26;
      cr.phase += dt * phaseRate;

      nodes[0] += Math.cos(cr.heading) * cr.speed * dt;
      nodes[1] += Math.sin(cr.heading) * cr.speed * dt;
      if (this.contain) {
        nodes[0] = clamp(nodes[0], inset, W - inset);
        nodes[1] = clamp(nodes[1], inset, H - inset);
      }

      // Follow-the-leader spine with species-specific joint stiffness (turtle rigid, jelly supple).
      const seg = L / (SPINE_NODES - 1);
      const maxBend = meta.maxBend;
      let prevAngle = cr.heading + Math.PI;
      for (let k = 1; k < SPINE_NODES; k++) {
        const px = nodes[(k - 1) * 2];
        const py = nodes[(k - 1) * 2 + 1];
        let angle = Math.atan2(nodes[k * 2 + 1] - py, nodes[k * 2] - px);
        // Rays keep front disc joints very stiff and let whip tail flex freely!
        const jointBend =
          (meta.locomotion === "ray" || meta.locomotion === "disc_ray") && k < 9
            ? maxBend * 0.45
            : meta.locomotion === "turtle" && k > 2 && k < 18
              ? maxBend * 0.35
              : maxBend;
        angle = prevAngle + clamp(angleDiff(prevAngle, angle), -jointBend, jointBend);
        nodes[k * 2] = px + Math.cos(angle) * seg;
        nodes[k * 2 + 1] = py + Math.sin(angle) * seg;
        prevAngle = angle;
      }
      if (this.contain) this.fitInFrame(nodes, inset);

      // Predators & filter feeders interact with fish near the mouth.
      if ((meta.huntStyle === "predator" || meta.huntStyle === "filter") && cr.hunger > 0.18) {
        const mouthR = L * (meta.huntStyle === "filter" ? 0.065 : 0.05) + 8;
        const mx = nodes[0];
        const my = nodes[1];
        for (const f of this.fish) {
          if (!f.alive) continue;
          if ((f.x - mx) ** 2 + (f.y - my) ** 2 < mouthR * mouthR) {
            f.alive = false;
            f.respawnAt = time + rand(3, 8);
            cr.hunger = Math.max(0, cr.hunger - 0.14);
            this.events.push({ kind: "eat", x: f.x, y: f.y });
          }
        }
      }
    }
  }

  private findPrey(cr: Creature, preferDense: boolean): Fish | null {
    const range = cr.length * 0.95 + 160;
    const hx = cr.nodes[0];
    const hy = cr.nodes[1];
    const fx = Math.cos(cr.heading);
    const fy = Math.sin(cr.heading);
    const inset = this.contain ? this.insetFor(cr.kind, cr.length) : 0;
    let best: Fish | null = null;
    let bestScore = Infinity;
    let currentScore = Infinity;

    for (const f of this.fish) {
      if (!f.alive) continue;
      if (inset && (f.x < inset || f.x > this.width - inset || f.y < inset || f.y > this.height - inset)) continue;
      const dx = f.x - hx;
      const dy = f.y - hy;
      const d = Math.hypot(dx, dy);
      if (d > range || d < 1e-3) continue;
      const cos = (dx * fx + dy * fy) / d;
      if (cos < 0.2) continue;
      const crowd = this.bucketCount[this.bucketOf(f.x, f.y)];
      // Filter-feeders gravitate toward dense bait clouds; predators pick off sparse stragglers!
      const crowdFactor = preferDense ? 1 / (1 + crowd * 0.14) : 1 + crowd * 0.07;
      const score = d * (1 + (1 - cos) * 0.8) * crowdFactor;
      if (score < bestScore) {
        bestScore = score;
        best = f;
      }
      if (f === cr.target) currentScore = score;
    }
    if (cr.target && currentScore < bestScore * 1.3) return cr.target;
    return best;
  }

  private respawn() {
    const { time, width: W, height: H } = this;
    const due: Fish[] = [];
    for (const f of this.fish) if (!f.alive && f.respawnAt <= time) due.push(f);
    if (due.length === 0) return;
    if (due.length < 6 && time - this.lastSpawn < 9) return;
    this.lastSpawn = time;

    const side = randInt(0, 3);
    const along = rand(0.15, 0.85);
    const x = side === 0 ? -20 : side === 1 ? W + 20 : along * W;
    const y = side === 2 ? -20 : side === 3 ? H + 20 : along * H;
    const inward = Math.atan2(H / 2 - y, W / 2 - x) + rand(-0.5, 0.5);
    const species = pickSpecies();
    const sp = SPECIES[species];
    const millDir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    for (const f of due.slice(0, sp.schoolSize[1])) {
      f.alive = true;
      f.species = species;
      f.alarm = 0;
      f.turn = 0;
      f.millDir = millDir;
      f.x = x + rand(-1, 1) * this.perception;
      f.y = y + rand(-1, 1) * this.perception;
      f.vx = Math.cos(inward) * sp.cruise * 1.4;
      f.vy = Math.sin(inward) * sp.cruise * 1.4;
    }
  }
}
