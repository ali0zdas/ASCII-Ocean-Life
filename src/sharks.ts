/**
 * Upstream shark roster ported verbatim from stackedlol/ascii-sharks
 * (src/renderer.ts: SHAPES, sampleShark, spotted, marked, and the fin-bank /
 * flex formulas from rasterizeSharks; upstream src/world.ts: SharkKind).
 *
 * Copyright (c) 2026 drewdi — MIT License (credited in README). Adaptations are
 * limited to plumbing: renderer fields (shape, shark id, cell size, fin tips)
 * arrive via SampleSharkInput, and points ahead of the snout reconstruct the
 * upstream euclidean distance to spine node 0 from the axial/perpendicular
 * projection. Shape tables, markings and shading formulas are unchanged.
 */
import { clamp, hash3, smoothstep } from "./math";

/** Upstream `SharkKind` from stackedlol/ascii-sharks src/world.ts, verbatim. */
export type UpstreamSharkKind =
  | "classic"
  | "hammerhead"
  | "zebra"
  | "tiger"
  | "greathammer"
  | "mako"
  | "whale";

export const UPSTREAM_SHARK_KINDS: UpstreamSharkKind[] = [
  "whale",
  "greathammer",
  "hammerhead",
  "tiger",
  "classic",
  "mako",
  "zebra",
];

export function isUpstreamSharkKind(kind: string): kind is UpstreamSharkKind {
  return (UPSTREAM_SHARK_KINDS as string[]).includes(kind);
}

// Cell material flags shared with creatures.ts / AsciiRenderer (same values upstream).
const FLAG_BODY = 1;
const FLAG_FIN = 3;
const FLAG_RIDGE = 4;
const FLAG_EYE = 5;
/** Dark skin markings: tiger bars, zebra-shark spots. */
const FLAG_MARK = 6;
/** Whale shark: pale spots down the body, finer flecks on the head, and the mouth across the front. */
const FLAG_SPOT = 7;
const FLAG_FLECK = 8;
const FLAG_MOUTH = 9;

/** Mirrors creatures.ts SampleInput for the fields the upstream sampler reads. */
export interface SampleSharkInput {
  kind: UpstreamSharkKind;
  s: number;
  sExt: number;
  v: number;
  a: number;
  sign: number;
  nx: number;
  ny: number;
  ahead: boolean;
  L: number;
  phase: number;
  turn: number;
  id: number;
  cw: number;
  ch: number;
}

export interface SampleSharkOutput {
  hit: boolean;
  flag: number;
  shade: number;
}

/** Classic top-down half-width at s ∈ [0, 1] (snout → tail), as a fraction of length. */
function classicHalfWidth(s: number) {
  if (s < 0.13) return 0.09 * Math.pow(Math.sin(((s / 0.13) * Math.PI) / 2), 0.95);
  if (s < 0.3) return 0.09 + 0.016 * smoothstep(0.13, 0.3, s);
  if (s < 0.84) return 0.019 + 0.087 * Math.pow(1 - (s - 0.3) / 0.54, 1.25);
  const k = (s - 0.84) / 0.16;
  return 0.019 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
}

/**
 * Whale shark from above: a broad flat wedge, cut nearly straight across at the mouth, flaring to the
 * pectorals and tapering to a narrow tail stalk. Half-width at s ∈ [0, 1] as a fraction of length.
 */
const WHALE_OUTLINE: [number, number][] = [
  [0, 0.074], [0.025, 0.1], [0.06, 0.115], [0.12, 0.125], [0.22, 0.128], [0.35, 0.118],
  [0.5, 0.096], [0.62, 0.074], [0.74, 0.05], [0.82, 0.032], [0.88, 0.024], [1, 0.012],
];
function whaleHalfWidth(s: number) {
  for (let i = 1; i < WHALE_OUTLINE.length; i++) {
    const [s1, w1] = WHALE_OUTLINE[i];
    if (s > s1) continue;
    const [s0, w0] = WHALE_OUTLINE[i - 1];
    return w0 + (w1 - w0) * smoothstep(s0, s1, s);
  }
  return WHALE_OUTLINE[WHALE_OUTLINE.length - 1][1];
}

/** One lobe of a crescent tail: where its tip sits, how far it reaches, and its leading and trailing roots. */
interface Lobe { tipS: number; tipR: number; lead: number; trail: number }

/** Inside a tail lobe, in body fractions: s along, r out from the spine on the lobe's side. */
function inLobe(s: number, r: number, lobe: Lobe) {
  if (r < 0 || r > lobe.tipR) return false;
  const k = r / lobe.tipR;
  const lead = lobe.lead + (lobe.tipS - lobe.lead) * k;
  const trail = lobe.trail + (lobe.tipS - lobe.trail) * k * k;
  return s >= lead && s <= trail;
}

/** Body outline and fin layout per species. All values are fractions of length. */
export interface UpstreamSharkShape {
  halfWidth: (s: number) => number;
  /** Pectoral fin: leading root, trailing root, tip position along the body, and reach. */
  pectoral: [number, number, number, number];
  /** Notched (falcate) trailing edge on the pectorals. */
  falcate: boolean;
  /** Pelvic fins: leading root, trailing root, tip, reach. */
  pelvic: [number, number, number, number];
  /** Forked caudal fin reach, or 0 when the tail is a ribbon (zebra shark). */
  caudal: number;
  dorsal: [number, number];
  secondDorsal: [number, number];
  /**
   * Hammerheads' cephalofoil: half-span, how far its tips sweep back, its depth, and the
   * notch in the middle of the front edge. All fractions of length; absent for other sharks.
   */
  head?: { span: number; sweep: number; depth: number; notch: number };
  /** null when the eyes sit somewhere else (hammerhead: on the cephalofoil tips). */
  eye: [number, number] | null;
  gills: [number, number];
  /** Skin colour multipliers (r, g, b). */
  tint: [number, number, number];
  /** The head is cut straight across ahead of the snout instead of rounded (whale shark). */
  flatHead?: boolean;
  /** A mouth line across the front of the head, reaching this far along the body. */
  mouth?: number;
  /** A crescent tail of two lobes, instead of the forked `caudal` triangle. */
  lobes?: { upper: Lobe; lower: Lobe };
  /** How far across the back the first dorsal's blade reads (default 0.3). */
  dorsalAcross?: number;
  /** How far out across the body the eye sits (default 0.6). */
  eyeAcross?: number;
  /** Ridges down the back that catch the light. */
  ridges?: boolean;
  /** Pale spots on a lattice, sized to the raster so each is one cell. */
  spots?: boolean;
}

export const UPSTREAM_SHARK_SHAPES: Record<UpstreamSharkKind, UpstreamSharkShape> = {
  classic: {
    halfWidth: classicHalfWidth,
    pectoral: [0.15, 0.43, 0.55, 0.26],
    falcate: true,
    pelvic: [0.57, 0.65, 0.69, 0.085],
    caudal: 0.085,
    dorsal: [0.33, 0.47],
    secondDorsal: [0.71, 0.76],
    eye: [0.1, 0.14],
    gills: [0.19, 0.29],
    tint: [0.92, 0.97, 1.05],
  },
  // Slim neck under a wide, swept-back cephalofoil (drawn in sampleShark),
  // tall first dorsal, long upper tail lobe. Blue-grey.
  hammerhead: {
    halfWidth: (s) => {
      if (s < 0.06) return 0.045;
      if (s < 0.3) return 0.045 + 0.061 * smoothstep(0.06, 0.3, s);
      return classicHalfWidth(s) * 0.92;
    },
    head: { span: 0.17, sweep: 0.035, depth: 0.09, notch: 0 },
    pectoral: [0.17, 0.4, 0.5, 0.22],
    falcate: true,
    pelvic: [0.56, 0.63, 0.67, 0.075],
    caudal: 0.11,
    dorsal: [0.28, 0.44],
    secondDorsal: [0.7, 0.74],
    eye: null,
    gills: [0.16, 0.26],
    tint: [0.8, 0.9, 1.16],
  },
  // Blunt, square snout on a heavy body; barred back. Warm grey-brown.
  tiger: {
    halfWidth: (s) => {
      if (s < 0.13) return 0.1 * Math.pow(Math.sin(((s / 0.13) * Math.PI) / 2), 0.45);
      if (s < 0.3) return 0.1 + 0.014 * smoothstep(0.13, 0.3, s);
      if (s < 0.84) return 0.019 + 0.095 * Math.pow(1 - (s - 0.3) / 0.54, 1.2);
      const k = (s - 0.84) / 0.16;
      return 0.019 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
    },
    pectoral: [0.15, 0.42, 0.53, 0.25],
    falcate: true,
    pelvic: [0.57, 0.65, 0.69, 0.085],
    caudal: 0.095,
    dorsal: [0.33, 0.46],
    secondDorsal: [0.71, 0.75],
    eye: [0.08, 0.12],
    gills: [0.19, 0.28],
    tint: [1.02, 0.95, 0.84],
  },
  // Short rounded head, body done by half-length, then a long ribbon of a
  // tail fin. Broad rounded pectorals, spotted sandy skin.
  zebra: {
    halfWidth: (s) => {
      if (s < 0.1) return 0.075 * Math.pow(Math.sin(((s / 0.1) * Math.PI) / 2), 0.7);
      if (s < 0.28) return 0.075 + 0.025 * smoothstep(0.1, 0.28, s);
      if (s < 0.55) return 0.022 + 0.078 * Math.pow(1 - (s - 0.28) / 0.27, 1.1);
      const k = (s - 0.55) / 0.45;
      return 0.022 * (1 - k * k) + 0.012 * Math.sin(k * Math.PI);
    },
    pectoral: [0.12, 0.3, 0.36, 0.19],
    falcate: false,
    pelvic: [0.42, 0.48, 0.51, 0.065],
    caudal: 0,
    dorsal: [0.36, 0.44],
    secondDorsal: [0.49, 0.53],
    eye: [0.06, 0.09],
    gills: [0.13, 0.2],
    tint: [1.08, 0.97, 0.74],
  },
  // Great hammerhead: a broader, nearly straight-edged cephalofoil with a notch at the centre,
  // a towering sickle first dorsal (drawn long and bright from above), and a cooler slate skin.
  greathammer: {
    halfWidth: (s) => {
      if (s < 0.05) return 0.04;
      if (s < 0.3) return 0.04 + 0.07 * smoothstep(0.05, 0.3, s);
      return classicHalfWidth(s) * 0.95;
    },
    head: { span: 0.21, sweep: 0.006, depth: 0.085, notch: 0.014 },
    pectoral: [0.16, 0.38, 0.49, 0.24],
    falcate: true,
    pelvic: [0.55, 0.62, 0.67, 0.085],
    caudal: 0.13,
    dorsal: [0.24, 0.45],
    secondDorsal: [0.68, 0.74],
    eye: null,
    gills: [0.15, 0.25],
    tint: [0.86, 0.93, 1.02],
  },
  // Shortfin mako: a long conical snout, a torpedo body that narrows hard to the tail stalk,
  // and a tall crescent tail. Metallic indigo back.
  mako: {
    halfWidth: (s) => {
      if (s < 0.17) return 0.088 * Math.pow(Math.sin(((s / 0.17) * Math.PI) / 2), 1.5);
      if (s < 0.32) return 0.088 + 0.012 * smoothstep(0.17, 0.32, s);
      if (s < 0.86) return 0.014 + 0.086 * Math.pow(1 - (s - 0.32) / 0.54, 1.45);
      const k = (s - 0.86) / 0.14;
      return 0.014 * (1 - k) + 0.01 * Math.sin(k * Math.PI);
    },
    pectoral: [0.18, 0.4, 0.5, 0.21],
    falcate: true,
    pelvic: [0.58, 0.64, 0.68, 0.06],
    caudal: 0.13,
    dorsal: [0.34, 0.45],
    secondDorsal: [0.76, 0.79],
    eye: [0.11, 0.15],
    gills: [0.2, 0.3],
    tint: [0.78, 0.9, 1.2],
  },
  // Whale shark: a broad flat wedge cut straight across at the mouth, ridges down the back, pale spots on a
  // lattice, long swept pectorals and a crescent tail. Cool blue-grey from above. Ported from haj's whale.ts.
  whale: {
    halfWidth: whaleHalfWidth,
    flatHead: true,
    mouth: 0.024,
    pectoral: [0.17, 0.36, 0.52, 0.3],
    falcate: false,
    pelvic: [0.6, 0.68, 0.74, 0.07],
    caudal: 0,
    lobes: {
      upper: { tipS: 0.99, tipR: 0.27, lead: 0.85, trail: 0.965 },
      lower: { tipS: 0.985, tipR: 0.17, lead: 0.865, trail: 0.96 },
    },
    dorsal: [0.47, 0.57],
    dorsalAcross: 0.16,
    secondDorsal: [0.74, 0.77],
    eye: [0.035, 0.062],
    eyeAcross: 0.8,
    gills: [0.11, 0.2],
    ridges: true,
    spots: true,
    tint: [0.8, 0.92, 1.12],
  },
};

/** Upstream ALL_SHARKS cast (pages/query.ts), verbatim sizes. */
export const UPSTREAM_ALL_SHARKS: { kind: UpstreamSharkKind; size: number }[] = [
  { kind: "whale", size: 1.3 },
  { kind: "greathammer", size: 1.1 },
  { kind: "hammerhead", size: 1 },
  { kind: "tiger", size: 0.95 },
  { kind: "classic", size: 0.85 },
  { kind: "mako", size: 0.8 },
  { kind: "zebra", size: 0.7 },
];

function inTriangle(
  px: number, py: number,
  ax: number, ay: number, bx: number, by: number, cx: number, cy: number,
) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

/**
 * Classify one point against an upstream shark. Port of upstream
 * AsciiRenderer.sampleShark + spotted + marked: body coordinates s along the
 * spine (0 snout → 1 tail), v across it. Writes hit/flag/shade.
 */
export function sampleUpstreamShark(inp: SampleSharkInput, out: SampleSharkOutput) {
  out.hit = false;
  out.flag = 0;
  out.shade = 0;
  const { kind, L } = inp;
  const shape = UPSTREAM_SHARK_SHAPES[kind];
  const s = inp.s;
  const u = s * L;
  // Upstream measured a as the euclidean distance to the closest spine point;
  // ahead of the snout that is the distance to node 0, rebuilt here from the
  // axial (sExt) / perpendicular (a) decomposition.
  const a = inp.ahead ? Math.hypot(inp.sExt * L, inp.a) : inp.a;
  const v = a * inp.sign;
  const ahead = inp.ahead;
  const w = shape.halfWidth(s) * L;
  // A flat head is cut straight across: nothing lands ahead of the snout.
  if (shape.flatHead && ahead) return false;

  const head = shape.head;
  if (head && u < L * (head.sweep + head.depth + head.notch)) {
    // Cephalofoil: a wide wing across the snout, its tips swept back toward the eyes,
    // and on a great hammerhead a shallow notch in the middle of the front edge.
    const span = L * head.span;
    const r = a / span;
    const front = L * head.sweep * r * r + L * head.notch * Math.max(0, 1 - r / 0.14);
    // Full depth almost to the tips, so the wing reads as a solid bar rather than a thin line.
    const depth = L * head.depth * (1 - 0.2 * r * r * r * r);
    if (r <= 1 && u >= front && u <= front + depth) {
      out.hit = true;
      out.flag = r > 0.84 ? FLAG_EYE : FLAG_BODY;
      out.shade = r > 0.84 ? 0 : 0.62 - 0.2 * r + (u < front + L * 0.012 ? 0.1 : 0);
      return true;
    }
  }

  if (a <= w) {
    const across = a / (w || 1);
    // Rounded back lit from the top-left; flanks fall off into shadow.
    const facing = (inp.nx * -0.6 + inp.ny * -0.8) * across;
    let shade = 0.58 - across * across * 0.42 + facing * 0.26;
    let flag = FLAG_BODY;
    const spot = shape.spots ? spotted(inp, s, v, L) : 0;
    if (shape.mouth && s < shape.mouth && across < 0.86) {
      // The mouth: a pale line across the front of the head.
      flag = FLAG_MOUTH;
      shade = 0;
    } else if (s > shape.dorsal[0] && s < shape.dorsal[1] && across < (shape.dorsalAcross ?? 0.3)) {
      // First dorsal fin, catching the light.
      flag = FLAG_RIDGE;
      shade = 1;
    } else if (s > shape.secondDorsal[0] && s < shape.secondDorsal[1] && across < 0.4) {
      shade = Math.max(shade, 0.82);
    } else if (shape.eye && s > shape.eye[0] && s < shape.eye[1] && across > (shape.eyeAcross ?? 0.6)) {
      flag = FLAG_EYE;
      shade = 0;
    } else if (s > shape.gills[0] && s < shape.gills[1] && across > 0.58) {
      // Five gill slits.
      if (Math.floor(((s - shape.gills[0]) / (shape.gills[1] - shape.gills[0])) * 5) % 2 === 0) shade *= 0.45;
    } else if (spot) {
      flag = spot;
    } else if (!shape.flatHead && s < 0.05) {
      // Pale snout tip.
      shade = Math.max(shade, 0.7);
    } else if (shape === UPSTREAM_SHARK_SHAPES.zebra && s > 0.08 && s < 0.55 && (across < 0.1 || Math.abs(across - 0.6) < 0.08)) {
      // Zebra sharks carry pale ridges down the back.
      shade = Math.max(shade, 0.8);
    } else if (shape.ridges && s > 0.2 && s < 0.8 && (across < 0.09 || Math.abs(across - 0.5) < 0.07)) {
      // Ridges down the back catch the light.
      shade = Math.min(1, shade + 0.14);
    } else if (marked(inp, s, v, L, across)) {
      flag = FLAG_MARK;
    }
    out.hit = true;
    out.flag = flag;
    out.shade = shade;
    return true;
  }

  // Bank into turns: the inside fin foreshortens, the outside one spreads.
  // (Upstream rasterizeSharks fin-tip formulas, verbatim.)
  const bank = clamp(inp.turn * 0.45, -0.35, 0.35);
  const flex = 1 + 0.06 * Math.sin(inp.phase * 0.5);
  const reachFin = shape.pectoral[3];
  const finTipRight = L * reachFin * flex * (1 - bank);
  const finTipLeft = L * reachFin * flex * (1 + bank);
  const tip = inp.sign > 0 ? finTipRight : finTipLeft;
  const [p0, p1, p2] = shape.pectoral;
  if (
    inTriangle(u, a, L * p0, 0, L * p1, 0, L * p2, tip) &&
    // Falcate (sickle) fins get a concave trailing edge.
    !(shape.falcate && inTriangle(u, a, L * p1, 0, L * (p1 + (p2 - p1) * 0.33), tip * 0.55, L * p2, tip))
  ) {
    out.hit = true;
    out.flag = shape.spots
      ? spotted(inp, s, v, L) || FLAG_FIN
      : marked(inp, s, v, L, 0) ? FLAG_MARK : FLAG_FIN;
    out.shade = 0.38 + 0.22 * (1 - clamp(a / tip, 0, 1));
    return true;
  }
  const [v0, v1, v2, vr] = shape.pelvic;
  if (
    inTriangle(u, a, L * v0, 0, L * v1, 0, L * v2, L * vr) ||
    // Forked caudal fin.
    (shape.caudal > 0 && inTriangle(u, a, L * 0.86, 0, L * 0.95, 0, L, L * shape.caudal))
  ) {
    out.hit = true;
    out.flag = FLAG_FIN;
    out.shade = 0.36;
    return true;
  }
  if (shape.lobes) {
    const lobe = inp.sign > 0 ? shape.lobes.upper : shape.lobes.lower;
    if (inLobe(s, a / L, lobe)) {
      out.hit = true;
      out.flag = FLAG_FIN;
      out.shade = 0.3 + 0.2 * (1 - a / (L * lobe.tipR));
      return true;
    }
  }
  return false;
}

/**
 * The whale shark's pale spots: rows of them down the body and over the pectorals, finer and denser on
 * the head. The lattice is sized to the raster so each spot takes one cell and reads as a dot.
 */
function spotted(inp: SampleSharkInput, s: number, v: number, L: number) {
  if (s < 0.03 || s > 0.84) return 0;
  const head = s < 0.2;
  const pu = inp.cw * (head ? 1.5 : 1.9);
  const pv = inp.ch * (head ? 1.15 : 1.45);
  const gu = (s * L) / pu;
  const gv = v / pv;
  const cu = Math.floor(gu);
  const cv = Math.floor(gv);
  // The odd gap keeps the rows from reading as a grid.
  if (hash3(cu, cv, 29) < 0.14) return 0;
  const du = (gu - cu - 0.25 - 0.5 * hash3(cu, cv, 5)) * pu;
  const dv = (gv - cv - 0.25 - 0.5 * hash3(cu, cv, 17)) * pv;
  const r = head ? 3.2 : 4.1;
  if (du * du + dv * dv >= r * r) return 0;
  return head ? FLAG_FLECK : FLAG_SPOT;
}

/** Whether a body point (s along, v across) falls on a dark marking. */
function marked(inp: SampleSharkInput, s: number, v: number, L: number, across: number) {
  if (inp.kind === "tiger") {
    // Wavy vertical bars over the back half, fading out toward the head.
    if (s < 0.2 || s > 0.9 || across > 0.85) return false;
    const wobble = 0.35 * Math.sin((v / L) * 25 + s * 5);
    const bar = Math.sin(s * Math.PI * 2 * 9 + wobble);
    return bar > 0.65 - 0.5 * smoothstep(0.2, 0.42, s) + 0.4 * smoothstep(0.8, 0.9, s);
  }
  if (inp.kind === "zebra") {
    // Leopard spots on a jittered grid, so they ride along with the skin.
    if (s < 0.07) return false;
    const gu = (s * L) / (L * 0.06);
    const gv = v / (L * 0.045);
    const cu = Math.floor(gu);
    const cv = Math.floor(gv);
    const jx = hash3(cu, cv, inp.id) * 0.5 + 0.25;
    const jy = hash3(cu, cv, inp.id + 11) * 0.5 + 0.25;
    return (gu - cu - jx) ** 2 + (gv - cv - jy) ** 2 < 0.08;
  }
  return false;
}
