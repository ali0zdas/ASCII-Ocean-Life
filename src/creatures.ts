/**
 * Anatomical silhouettes, surface markings, and species-specific kinematics for
 * sixteen iconic marine creatures, designed for top-down ASCII cell rasterisation.
 * The nine originals are joined by the seven upstream sharks from
 * stackedlol/ascii-sharks, ported verbatim in src/sharks.ts.
 *
 * Every creature is sampled in spine-local coordinates (s along the spine 0..1,
 * v signed perpendicular distance, plus head-axis extension for forward features
 * like manta cephalic lobes, eagle-ray snouts, and pulsing jellyfish domes).
 */
import { clamp, hash3, sampleCurve, smoothstep } from "./math";
import { isUpstreamSharkKind, sampleUpstreamShark } from "./sharks";

export type CreatureKind =
  | "whale_shark"
  | "manta_ray"
  | "eagle_ray"
  | "ribbontail_ray"
  | "honeycomb_ray"
  | "leatherback"
  | "jellyfish"
  | "octopus"
  | "orca"
  // Upstream stackedlol/ascii-sharks roster (src/sharks.ts), ids verbatim.
  // "whale" is the upstream whale-shark drawing; "whale_shark" above is the extended one.
  | "whale"
  | "greathammer"
  | "hammerhead"
  | "tiger"
  | "classic"
  | "mako"
  | "zebra";

export const CREATURE_KINDS: CreatureKind[] = [
  "whale_shark",
  "manta_ray",
  "eagle_ray",
  "ribbontail_ray",
  "honeycomb_ray",
  "leatherback",
  "jellyfish",
  "octopus",
  "orca",
  "whale",
  "greathammer",
  "hammerhead",
  "tiger",
  "classic",
  "mako",
  "zebra",
];

// Cell material flags shared with AsciiRenderer.
export const FLAG_BODY = 1;
export const FLAG_EDGE = 2;
export const FLAG_FIN = 3;
export const FLAG_RIDGE = 4;
export const FLAG_EYE = 5;
export const FLAG_MARK = 6;       // Dark markings: honeycomb webs, tail bands, gills
export const FLAG_SPOT = 7;       // Luminous pale spots: whale shark, spotted eagle ray
export const FLAG_FLECK = 8;      // Fine head flecks & leatherback speckles
export const FLAG_MOUTH = 9;      // Broad filter-feeding mouth line
export const FLAG_BLAZE = 10;     // Stark ivory/white patches: manta chevrons, orca eye patches
export const FLAG_ELECTRIC = 11;  // Electric cyan spots & tail stripes (blue-spotted ribbontail ray)
export const FLAG_BIOLUM = 12;    // Bioluminescent jellyfish bell rim, gonads, tentacles
export const FLAG_CHROME = 13;    // Living chromatophore wave on octopus
export const FLAG_KEEL = 14;      // Raised carapace keels / bright dorsal crests
export const FLAG_SADDLE = 15;    // Orca silver-grey saddle patch & pale pineal spot
export const FLAG_TENTACLE = 16;  // Translucent jellyfish filaments / trailing arms
export const FLAG_BAR = 17;       // Whale shark pale transverse checkerboard stripes

export type LocomotionMode =
  | "shark"       // Deep travelling S-wave growing toward tail (whale shark)
  | "ray"         // Steady pectoral disc, undulating wingbeat, sinuous whip tail
  | "disc_ray"    // Rounded disc with rajiform rippling margin + ribbon tail
  | "turtle"      // Rigid teardrop shell + synchronized avian rowing flippers
  | "jellyfish"   // Pulsing translucent dome + jet-surge + trailing tentacle curtain
  | "octopus"     // Pulsing bulbous mantle + 8 curling articulated arms
  | "cetacean";   // Tight taut spine + vertical fluke beat (orca)

export interface CreatureMeta {
  kind: CreatureKind;
  name: string;
  latin: string;
  category: "shark" | "ray" | "turtle" | "surprise";
  blurb: string;
  locomotion: LocomotionMode;
  /** Max lateral reach as a fraction of body length L (used for bounding box & framing). */
  reach: number;
  /** Forward reach ahead of spine node 0 as a fraction of L. */
  frontReach: number;
  /** Default relative scale when spawned in mixed scenes. */
  defaultSize: number;
  /** Base cruising speed multiplier relative to standard cruise. */
  speedScale: number;
  /** Turning agility multiplier. */
  agilityScale: number;
  /** Spine bend limit per joint (radians). Smaller = stiffer body. */
  maxBend: number;
  /** Whether this creature hunts straggler fish or peacefully filter-feeds/cruises. */
  huntStyle: "filter" | "graze" | "predator" | "drift";
  /** Skin colour tint multipliers (r, g, b). */
  tint: [number, number, number];
  /** Optional bioluminescent / electric accent RGB for dark mode. */
  accentRgb?: [number, number, number];
}

export const CREATURE_META: Record<CreatureKind, CreatureMeta> = {
  whale_shark: {
    kind: "whale_shark",
    name: "Whale Shark",
    latin: "Rhincodon typus",
    category: "shark",
    blurb: "Colossal dark-slate filter-feeder with iconic checkerboard pale stripes, luminous constellation spots, three dorsal ridges, and a soaring lunate tail.",
    locomotion: "shark",
    reach: 0.39,
    frontReach: 0.03,
    defaultSize: 1.48,
    speedScale: 0.78,
    agilityScale: 0.60,
    maxBend: 0.125,
    huntStyle: "filter",
    tint: [0.54, 0.68, 0.94],
  },
  manta_ray: {
    kind: "manta_ray",
    name: "Giant Oceanic Manta",
    latin: "Mobula birostris",
    category: "ray",
    blurb: "Expansive mobuliform wings beating in 3D waves, twin cephalic horns, stark white shoulder blazes, and a slender whip tail.",
    locomotion: "ray",
    reach: 0.68,
    frontReach: 0.09,
    defaultSize: 1.05,
    speedScale: 0.9,
    agilityScale: 0.82,
    maxBend: 0.12,
    huntStyle: "filter",
    tint: [0.74, 0.85, 1.08],
  },
  eagle_ray: {
    kind: "eagle_ray",
    name: "Spotted Eagle Ray",
    latin: "Aetobatus narinari",
    category: "ray",
    blurb: "Short blunt duck-bill snout, prominent spiracles behind lateral eyes, falcate chevron wings blanketed in starry white ocelli, and a long whip tail armed with a basal sting spine.",
    locomotion: "ray",
    // Reach covers the banked wingtip (span 0.55 × breath 1.0 × bank 1.25 ≈ 0.69),
    // so a hard bank never clips a tip outside the raster bounding box.
    reach: 0.70,
    frontReach: 0.06,
    defaultSize: 0.95,
    speedScale: 1.06,
    agilityScale: 1.0,
    maxBend: 0.15,
    huntStyle: "graze",
    tint: [0.60, 0.74, 1.10],
  },
  ribbontail_ray: {
    kind: "ribbontail_ray",
    name: "Blue-Spotted Ribbontail",
    latin: "Taeniura lymma",
    category: "ray",
    blurb: "Rounded golden-ochre disc with rajiform rippling margins, iridescent electric-cyan spots, and twin blue tail stripes.",
    locomotion: "disc_ray",
    reach: 0.42,
    frontReach: 0.03,
    defaultSize: 0.88,
    speedScale: 0.88,
    agilityScale: 1.05,
    maxBend: 0.16,
    huntStyle: "graze",
    tint: [1.14, 0.99, 0.66],
    accentRgb: [38, 232, 255],
  },
  honeycomb_ray: {
    kind: "honeycomb_ray",
    name: "Honeycomb Whipray",
    latin: "Himantura uarnak",
    category: "ray",
    blurb: "Sculpted spade disc patterned in procedural Voronoi honeycomb reticulation, trailing a long dark-and-ivory banded whip.",
    locomotion: "disc_ray",
    reach: 0.48,
    frontReach: 0.04,
    defaultSize: 0.96,
    speedScale: 0.86,
    agilityScale: 0.92,
    maxBend: 0.15,
    huntStyle: "graze",
    tint: [1.12, 1.02, 0.80],
  },
  leatherback: {
    kind: "leatherback",
    name: "Leatherback Sea Turtle",
    latin: "Dermochelys coriacea",
    category: "turtle",
    blurb: "Rigid seven-keeled teardrop carapace, pale pineal crown spot, speckled leathery hide, and synchronized rowing hydrofoil flippers.",
    locomotion: "turtle",
    reach: 0.56,
    frontReach: 0.04,
    defaultSize: 0.92,
    speedScale: 0.80,
    agilityScale: 0.88,
    maxBend: 0.08,
    huntStyle: "graze",
    tint: [0.78, 0.87, 1.04],
  },
  jellyfish: {
    kind: "jellyfish",
    name: "Pelagic Bioluminescent Jelly",
    latin: "Chrysaora fuscescens",
    category: "surprise",
    blurb: "Rhythmically pulsing translucent dome with four glowing horseshoe gonads and seven trailing sinusoidal tentacles.",
    locomotion: "jellyfish",
    reach: 0.34,
    frontReach: 0.05,
    defaultSize: 0.95,
    speedScale: 0.54,
    agilityScale: 0.60,
    maxBend: 0.18,
    huntStyle: "drift",
    tint: [0.84, 0.72, 1.24],
    accentRgb: [130, 235, 255],
  },
  octopus: {
    kind: "octopus",
    name: "Giant Pacific Octopus",
    latin: "Enteroctopus dofleini",
    category: "surprise",
    blurb: "Pulsing jet-propelled mantle, raised horizontal-pupil eyes, living chromatophore waves, and eight curling articulated arms.",
    locomotion: "octopus",
    reach: 0.46,
    frontReach: 0.04,
    defaultSize: 0.94,
    speedScale: 0.76,
    agilityScale: 1.12,
    maxBend: 0.18,
    huntStyle: "predator",
    tint: [1.18, 0.74, 0.62],
    accentRgb: [255, 118, 72],
  },
  orca: {
    kind: "orca",
    name: "Orca",
    latin: "Orcinus orca",
    category: "surprise",
    blurb: "Obsidian apex cetacean with stark white eye patches, pale silver saddle, rounded paddle flippers, and vertically beating flukes.",
    locomotion: "cetacean",
    reach: 0.34,
    frontReach: 0.03,
    defaultSize: 1.08,
    speedScale: 1.18,
    agilityScale: 1.08,
    maxBend: 0.12,
    huntStyle: "predator",
    tint: [0.76, 0.82, 0.96],
  },
  // ── Upstream sharks (stackedlol/ascii-sharks, ported verbatim in src/sharks.ts) ──
  // Metadata mirrors upstream world.ts behaviour for every shark: uniform cruise,
  // predator hunting, and the 0.16 rad per-joint bend limit.
  whale: {
    kind: "whale",
    name: "Whale Shark (Original)",
    latin: "Rhincodon typus",
    category: "shark",
    blurb: "Upstream original: a broad flat wedge cut straight across at the mouth, ridges down the back, pale lattice spots, long swept pectorals and a crescent tail.",
    locomotion: "shark",
    reach: 0.3,
    frontReach: 0,
    defaultSize: 1.3,
    speedScale: 1,
    agilityScale: 1,
    maxBend: 0.16,
    huntStyle: "predator",
    tint: [0.8, 0.92, 1.12],
  },
  greathammer: {
    kind: "greathammer",
    name: "Great Hammerhead",
    latin: "Sphyrna mokarran",
    category: "shark",
    blurb: "Broader, nearly straight-edged cephalofoil with a centre notch, towering sickle first dorsal, and cooler slate skin.",
    locomotion: "shark",
    reach: 0.24,
    frontReach: 0,
    defaultSize: 1.1,
    speedScale: 1,
    agilityScale: 1,
    maxBend: 0.16,
    huntStyle: "predator",
    tint: [0.86, 0.93, 1.02],
  },
  hammerhead: {
    kind: "hammerhead",
    name: "Hammerhead",
    latin: "Sphyrna sp.",
    category: "shark",
    blurb: "Slim neck under a wide, swept-back cephalofoil, tall first dorsal, long upper tail lobe, and blue-grey skin.",
    locomotion: "shark",
    reach: 0.22,
    frontReach: 0,
    defaultSize: 1,
    speedScale: 1,
    agilityScale: 1,
    maxBend: 0.16,
    huntStyle: "predator",
    tint: [0.8, 0.9, 1.16],
  },
  tiger: {
    kind: "tiger",
    name: "Tiger Shark",
    latin: "Galeocerdo cuvier",
    category: "shark",
    blurb: "Blunt, square snout on a heavy body with dark wavy bars over the back half. Warm grey-brown.",
    locomotion: "shark",
    reach: 0.25,
    frontReach: 0,
    defaultSize: 0.95,
    speedScale: 1,
    agilityScale: 1,
    maxBend: 0.16,
    huntStyle: "predator",
    tint: [1.02, 0.95, 0.84],
  },
  classic: {
    kind: "classic",
    name: "Classic Shark",
    latin: "Generic archetype",
    category: "shark",
    blurb: "The upstream archetype: classic top-down half-width, falcate pectorals, forked caudal fin, and cool blue-grey skin.",
    locomotion: "shark",
    reach: 0.26,
    frontReach: 0,
    defaultSize: 0.85,
    speedScale: 1,
    agilityScale: 1,
    maxBend: 0.16,
    huntStyle: "predator",
    tint: [0.92, 0.97, 1.05],
  },
  mako: {
    kind: "mako",
    name: "Shortfin Mako",
    latin: "Isurus oxyrinchus",
    category: "shark",
    blurb: "Long conical snout, torpedo body narrowing hard to the tail stalk, and a tall crescent tail. Metallic indigo back.",
    locomotion: "shark",
    reach: 0.21,
    frontReach: 0,
    defaultSize: 0.8,
    speedScale: 1,
    agilityScale: 1,
    maxBend: 0.16,
    huntStyle: "predator",
    tint: [0.78, 0.9, 1.2],
  },
  zebra: {
    kind: "zebra",
    name: "Zebra Shark",
    latin: "Stegostoma tigrinum",
    category: "shark",
    blurb: "Short rounded head, body done by half-length, then a long ribbon tail fin. Broad rounded pectorals, pale back ridges and spotted sandy skin.",
    locomotion: "shark",
    reach: 0.19,
    frontReach: 0,
    defaultSize: 0.7,
    speedScale: 1,
    agilityScale: 1,
    maxBend: 0.16,
    huntStyle: "predator",
    tint: [1.08, 0.97, 0.74],
  },
};

export interface SampleInput {
  kind: CreatureKind;
  /** Normalized arc-length along spine [0..1]. */
  s: number;
  /** Signed axial coordinate extending negative ahead of node 0 (in fractions of L). */
  sExt: number;
  /** Signed perpendicular distance from spine (in px). */
  v: number;
  /** Unsigned perpendicular distance |v| (in px). */
  a: number;
  /** Sign of v: +1 right / -1 left. */
  sign: number;
  /** Unit outward normal (nx, ny) in world space for top-left lighting. */
  nx: number;
  ny: number;
  /** True when the closest point on the spine clamped ahead of the snout. */
  ahead: boolean;
  /** Creature total length in px. */
  L: number;
  /** Current swimming phase (radians). */
  phase: number;
  /** Smoothed angular turn rate (rad/s). */
  turn: number;
  /** World time (s) for shimmer & chromatophore waves. */
  time: number;
  /** Stable per-creature ID for deterministic markings. */
  id: number;
  /** Cell dimensions in px so lattice spots scale crisply to the grid. */
  cw: number;
  ch: number;
}

export interface SampleOutput {
  hit: boolean;
  flag: number;
  shade: number;
}

// ── Shared outline curves ───────────────────────────────────────────────────

const WHALE_SHARK_OUTLINE: readonly (readonly [number, number])[] = [
  [0.0, 0.088],
  [0.02, 0.112],
  [0.06, 0.128],
  [0.13, 0.139],
  [0.24, 0.142],
  [0.37, 0.128],
  [0.50, 0.102],
  [0.62, 0.076],
  [0.74, 0.049],
  [0.82, 0.030],
  [0.88, 0.021],
  [1.0, 0.010],
];

const ORCA_OUTLINE: readonly (readonly [number, number])[] = [
  [0.0, 0.008],
  [0.03, 0.056],
  [0.08, 0.094],
  [0.16, 0.122],
  [0.26, 0.138],
  [0.38, 0.136],
  [0.52, 0.114],
  [0.66, 0.078],
  [0.78, 0.042],
  [0.86, 0.023],
  [0.93, 0.018],
  [1.0, 0.008],
];

const LEATHERBACK_CARAPACE: readonly (readonly [number, number])[] = [
  [0.15, 0.044],
  [0.19, 0.145],
  [0.26, 0.200],
  [0.36, 0.214],
  [0.49, 0.202],
  [0.62, 0.166],
  [0.74, 0.118],
  [0.84, 0.066],
  [0.92, 0.028],
  [0.98, 0.006],
];

/** Compute base directional lighting for a rounded dorsal cross-section. */
function dorsalLight(nx: number, ny: number, across: number, base = 0.58) {
  const facing = (nx * -0.6 + ny * -0.8) * across;
  return clamp(base - across * across * 0.42 + facing * 0.26, 0.04, 1);
}

/** Crescent caudal lobe helper (curved leading edge, concave trailing edge). */
function inCrescentLobe(
  s: number,
  r: number,
  lead0: number,
  trail0: number,
  tipS: number,
  tipR: number,
  curve = 0.022,
) {
  if (r < 0 || r > tipR) return false;
  const k = r / tipR;
  const lead = lead0 + (tipS - lead0) * Math.pow(k, 1.12) - curve * Math.sin(k * Math.PI);
  const trail = trail0 + (tipS - trail0) * Math.pow(k, 0.85) - curve * 1.45 * Math.sin(k * Math.PI);
  return s >= lead && s <= trail;
}

// ── 1. WHALE SHARK (Rhincodon typus) ────────────────────────────────────────

/**
 * Biologically inspired Rhincodon typus constellation & checkerboard markings:
 *  - Zone A (broad flat head): tight fine freckles (FLAG_FLECK)
 *  - Zone B (back & flanks): orderly checkerboard lattice of crisp pale transverse
 *    stripes (FLAG_BAR) framing luminous round cream-white spots (FLAG_SPOT)
 *  - Zone C (pectorals & dorsal): graceful rows of spots sweeping out across the fins
 */
function whaleSharkPattern(s: number, v: number, L: number, cw: number, ch: number, across: number, onFin = false): number {
  if (s < 0.028 || s > 0.87) return 0;

  // Zone A: Fine dense constellation of starry flecks across the broad flat head.
  if (!onFin && s < 0.175) {
    const pu = Math.max(cw * 1.48, L * 0.023);
    const pv = Math.max(ch * 1.12, L * 0.022);
    const gu = (s * L) / pu;
    const gv = v / pv;
    const cu = Math.floor(gu);
    const cv = Math.floor(gv);
    if (hash3(cu, cv, 29) < 0.14) return 0;
    const du = (gu - cu - 0.34 - 0.32 * hash3(cu, cv, 5)) * pu;
    const dv = (gv - cv - 0.34 - 0.32 * hash3(cu, cv, 17)) * pv;
    const r = Math.max(3.6, cw * 0.44);
    return du * du + dv * dv < r * r ? FLAG_FLECK : 0;
  }

  // Zone B & C: Orderly checkerboard columns & longitudinal rows of luminous spots!
  const pu = onFin ? Math.max(cw * 1.95, L * 0.032) : Math.max(cw * 2.35, L * 0.040);
  const pv = onFin ? Math.max(ch * 1.25, L * 0.028) : Math.max(ch * 1.45, L * 0.033);
  const gu = (s * L) / pu;
  const gv = v / pv;
  const cu = Math.floor(gu);
  const cv = Math.floor(gv);
  const fracU = gu - cu;

  // 1. Primary bright circular constellation spots centered cleanly inside each checkerboard square.
  if (hash3(cu, cv, 31) >= 0.06) {
    const jx = 0.5 + (hash3(cu, cv, 7) - 0.5) * 0.22;
    const jy = 0.5 + (hash3(cu, cv, 19) - 0.5) * 0.24;
    const du = (fracU - jx) * pu;
    const dv = (gv - cv - jy) * pv;
    const baseR = onFin ? Math.max(4.1, cw * 0.48) : Math.max(4.7, cw * 0.56);
    const spotR = baseR * (0.90 + 0.22 * hash3(cu, cv, 43));
    if (du * du + dv * dv < spotR * spotR) {
      return FLAG_SPOT;
    }
  }

  // 2. Signature pale transverse checkerboard cross-bars running neatly between spot columns!
  if (!onFin && s > 0.195 && s < 0.77 && across < 0.78) {
    const distToBar = Math.min(fracU, 1 - fracU);
    if (distToBar < 0.115) {
      // Faint organic breaks so the pale bars feel like living skin, not rigid graph paper.
      if (hash3(cu, Math.floor(gv * 1.6), 73) > 0.20) {
        return FLAG_BAR;
      }
    }
  }

  // 3. Delicate secondary pinpoint fleck on the broad dorsal back for natural depth.
  if (!onFin && s > 0.18 && s < 0.72 && across < 0.86) {
    const g2u = gu + 0.5;
    const g2v = gv + 0.5;
    const c2u = Math.floor(g2u);
    const c2v = Math.floor(g2v);
    if (hash3(c2u, c2v, 53) > 0.62) {
      const d2u = (g2u - c2u - 0.5) * pu;
      const d2v = (g2v - c2v - 0.5) * pv;
      const r2 = Math.max(3.1, cw * 0.34);
      if (d2u * d2u + d2v * d2v < r2 * r2) return FLAG_FLECK;
    }
  }
  return 0;
}

function sampleWhaleShark(inp: SampleInput, out: SampleOutput) {
  const { s, sExt, v, a, sign, nx, ny, L, phase, turn, cw, ch } = inp;
  // Flat beveled snout cut nearly straight across at sExt = 0.
  if (sExt < -0.005) return;

  const w = sampleCurve(WHALE_SHARK_OUTLINE, s) * L;

  // Smooth corner bevel right at the broad flat mouth edge.
  let inBody = a <= w;
  if (inBody && sExt < 0.015) {
    const corner = smoothstep(0.68, 1.0, a / (w || 1));
    if (sExt < corner * 0.014) inBody = false;
  }

  if (inBody) {
    const across = a / (w || 1);
    // Deep rich dark pelagic slate-indigo dorsal hide so pale spots & bars gleam unmistakably!
    let shade = clamp(dorsalLight(nx, ny, across, 0.36), 0.05, 0.72);
    let flag = FLAG_BODY;

    // Gentle filter-feeding breath pulses mouth depth slightly.
    const mouthDepth = 0.023 + 0.005 * (0.5 + 0.5 * Math.sin(phase * 0.45));

    if (s < mouthDepth && across < 0.85) {
      flag = FLAG_MOUTH;
      shade = 0.14;
    } else if (s > 0.455 && s < 0.565 && across < 0.17) {
      // Prominent first dorsal fin (carries spots too, with sunlit ridge edge!).
      const dorsalSpot = whaleSharkPattern(s, v, L, cw, ch, across, true);
      if (dorsalSpot === FLAG_SPOT) {
        flag = FLAG_SPOT;
        shade = 0.72;
      } else {
        flag = FLAG_RIDGE;
        shade = 0.78;
      }
    } else if (s > 0.72 && s < 0.775 && across < 0.34) {
      flag = FLAG_RIDGE;
      shade = 0.68;
    } else if (s > 0.036 && s < 0.064 && across > 0.80) {
      // Wide-set eyes on the corners of the flat head.
      flag = FLAG_EYE;
      shade = 0;
    } else if (s > 0.115 && s < 0.205 && across > 0.60) {
      // Five broad gill slits.
      const slit = Math.floor(((s - 0.115) / 0.09) * 5);
      if (slit % 2 === 0) {
        flag = FLAG_MARK;
        shade *= 0.35;
      }
    } else {
      // Three subtle raised longitudinal dermal ridges catching directional moonlight.
      const onRidge =
        s > 0.19 &&
        s < 0.80 &&
        (across < 0.055 || Math.abs(across - 0.44) < 0.044 || Math.abs(across - 0.75) < 0.038);
      const spot = whaleSharkPattern(s, v, L, cw, ch, across, false);
      if (spot) {
        flag = spot;
        shade = clamp(shade + (spot === FLAG_SPOT ? 0.18 : 0.08), 0.12, 0.85);
      } else if (onRidge) {
        shade = clamp(shade + 0.16, 0.14, 0.68);
      }
    }

    out.hit = true;
    out.flag = flag;
    out.shade = shade;
    return;
  }

  // Broad, powerful, heavily-spotted swept pectoral fins (distinctive whale shark silhouette!).
  const bank = clamp(turn * 0.22, -0.14, 0.14);
  const flex = 1 + 0.035 * Math.sin(phase * 0.5);
  const pectSpan = L * 0.365 * flex * (sign > 0 ? 1 - bank : 1 + bank);
  if (a <= pectSpan) {
    const k = a / (pectSpan || 1);
    const leadS = 0.145 + 0.345 * Math.pow(k, 1.12);
    const trailS = 0.405 + 0.115 * Math.pow(k, 0.85) - 0.024 * Math.sin(k * Math.PI);
    if (s >= leadS && s <= trailS) {
      const chordPos = (s - leadS) / Math.max(0.01, trailS - leadS);
      const spot = k < 0.90 && chordPos < 0.88 ? whaleSharkPattern(s, v, L, cw, ch, 0.85, true) : 0;
      out.hit = true;
      out.flag = spot || FLAG_FIN;
      out.shade = clamp(0.20 + 0.20 * (1 - k) + (s < leadS + 0.022 ? 0.09 : 0), 0.06, 0.58);
      return;
    }
  }

  // Sculpted pelvic fins.
  const pelvSpan = L * 0.098;
  if (a <= pelvSpan && s >= 0.57 && s <= 0.73) {
    const k = a / pelvSpan;
    const leadS = 0.575 + 0.135 * Math.pow(k, 1.1);
    const trailS = 0.67 + 0.055 * k - 0.015 * Math.sin(k * Math.PI);
    if (s >= leadS && s <= trailS) {
      out.hit = true;
      out.flag = FLAG_FIN;
      out.shade = 0.22 + 0.14 * (1 - k);
      return;
    }
  }

  // Majestic asymmetrical lunate crescent caudal tail (with subtle spots near tail base).
  const r = a / L;
  const hitTail =
    sign > 0
      ? inCrescentLobe(s, r, 0.835, 0.96, 1.0, 0.30, 0.026)
      : inCrescentLobe(s, r, 0.855, 0.955, 0.99, 0.195, 0.020);
  if (hitTail) {
    const maxR = sign > 0 ? 0.30 : 0.195;
    const tailSpot = r < 0.12 && s < 0.91 ? whaleSharkPattern(s, v, L, cw, ch, 0.9, true) : 0;
    out.hit = true;
    out.flag = tailSpot === FLAG_SPOT ? FLAG_FLECK : FLAG_FIN;
    out.shade = clamp(0.20 + 0.22 * (1 - clamp(r / maxR, 0, 1)), 0.08, 0.58);
  }
}

// ── 2. GIANT OCEANIC MANTA RAY (Mobula birostris) ───────────────────────────

function sampleMantaRay(inp: SampleInput, out: SampleOutput) {
  const { s, sExt, a, sign, nx, ny, L, phase, turn } = inp;
  const bank = clamp(turn * 0.45, -0.25, 0.25);

  // Mobuliform 3D wingbeat: foreshortens outer wingspan and rolls sunlight across the wing!
  const beatPhase = phase * 1.15;
  const wingBreath = 0.87 + 0.13 * Math.cos(beatPhase);
  const maxSpan = L * 0.62 * wingBreath * (sign > 0 ? 1 - bank : 1 + bank);

  // Twin forward-projecting cephalic horn lobes flanking the wide mouth.
  if (sExt >= -0.072 && sExt <= 0.055) {
    const tHorn = clamp((0.05 - sExt) / 0.122, 0, 1); // 0 at head base -> 1 at horn tip
    const hornCenter = L * (0.095 - 0.024 * Math.pow(tHorn, 1.5)); // gently curls inward!
    const hornHalfW = L * (0.025 * (1 - 0.55 * tHorn) + 0.004);
    if (Math.abs(a - hornCenter) <= hornHalfW) {
      // Eyes sit right on the outer base of the cephalic lobes.
      if (sExt > 0.005 && sExt < 0.036 && a > hornCenter + hornHalfW * 0.25) {
        out.hit = true;
        out.flag = FLAG_EYE;
        out.shade = 0;
        return;
      }
      out.hit = true;
      out.flag = FLAG_FIN;
      out.shade = 0.46 + 0.20 * (1 - Math.abs(a - hornCenter) / (hornHalfW || 1));
      return;
    }
    // Wide terminal filter-feeding mouth between the cephalic lobes.
    if (sExt >= -0.006 && sExt <= 0.030 && a < L * 0.072) {
      out.hit = true;
      out.flag = FLAG_MOUTH;
      out.shade = 0.18;
      return;
    }
  }

  if (sExt < -0.006) return;

  // Sweeping mobuliform diamond chevron wings (s = 0.015 .. 0.47).
  if (a <= maxSpan && s <= 0.49) {
    const k = a / (maxSpan || 1);
    const tipWave = 0.028 * Math.sin(beatPhase - k * 2.15) * k;
    const leadS = 0.018 + 0.268 * Math.pow(k, 1.12) - 0.028 * Math.sin(k * Math.PI) + tipWave;
    const trailS = 0.465 - 0.135 * Math.pow(k, 0.85) - 0.052 * Math.sin(k * Math.PI) + tipWave;

    if (s >= leadS && s <= trailS) {
      // 3D wing camber shading: travelling elevation wave tilts wing surface toward/away from light.
      const wingSlope = Math.cos(beatPhase - k * 2.15) * smoothstep(0.08, 0.85, k);
      const chordPos = (s - leadS) / Math.max(0.01, trailS - leadS);
      const arch = 1 - Math.pow(chordPos * 2 - 1, 2);
      const centralSpine = Math.exp(-k * k * 26);

      // Deep velvety midnight-slate back so the iconic white shoulder blazes pop!
      let shade = clamp(
        0.24 + 0.24 * centralSpine + 0.14 * arch + 0.24 * wingSlope + (nx * -0.1 + ny * -0.14) * k,
        0.08,
        0.95,
      );
      let flag = k > 0.32 ? FLAG_FIN : FLAG_BODY;

      // Iconic symmetrical stark white/ivory chevron shoulder blazes!
      if (k > 0.055 && k < 0.37 && s > 0.06 && s < 0.245) {
        const bk = (k - 0.055) / 0.315;
        const bLead = 0.070 + 0.085 * bk - 0.014 * Math.sin(bk * Math.PI);
        const bTrail = 0.230 - 0.035 * bk - 0.042 * Math.sin(bk * Math.PI);
        if (s >= bLead && s <= bTrail) {
          flag = FLAG_BLAZE;
          shade = clamp(0.76 + 0.16 * wingSlope + 0.1 * arch, 0.65, 1.0);
        }
      }

      // Small raised dorsal fin right at the base of the tail.
      if (s > 0.425 && s < 0.475 && k < 0.045) {
        flag = FLAG_RIDGE;
        shade = 0.94;
      }

      out.hit = true;
      out.flag = flag;
      out.shade = shade;
      return;
    }
  }

  // Small rounded pelvic paddles flanking the tail root.
  if (s >= 0.43 && s <= 0.525 && a <= L * 0.082) {
    const t = (s - 0.43) / 0.095;
    const pw = L * 0.082 * Math.sin(t * Math.PI) * (0.65 + 0.35 * (1 - t));
    if (a <= pw) {
      out.hit = true;
      out.flag = FLAG_FIN;
      out.shade = 0.34;
      return;
    }
  }

  // Long slender tapering whip tail (s = 0.45 .. 1.0) with minimum cell floor so it stays unbroken!
  if (s >= 0.45) {
    const kt = (s - 0.45) / 0.55;
    const tw = Math.max(inp.cw * 0.46 * (1 - 0.35 * kt), L * (0.020 * Math.pow(1 - kt, 1.25) + 0.006));
    if (a <= tw) {
      out.hit = true;
      out.flag = FLAG_FIN;
      out.shade = 0.34 + 0.24 * (1 - a / (tw || 1));
    }
  }
}

// ── 3. SPOTTED EAGLE RAY (Aetobatus narinari) ───────────────────────────────

function eagleRayOcelli(s: number, v: number, L: number, cw: number, ch: number): number {
  if (s < 0.045 || s > 0.41) return 0;
  // Denser jittered lattice than a plain grid, with per-spot size variation:
  // the real disc is blanketed in white spots of many sizes, not uniform dots.
  const pu = cw * 1.28;
  const pv = ch * 1.02;
  const gu = (s * L) / pu;
  const gv = v / pv;
  const cu = Math.floor(gu);
  const cv = Math.floor(gv);
  if (hash3(cu, cv, 41) >= 0.08) {
    const du = (gu - cu - 0.28 - 0.44 * hash3(cu, cv, 11)) * pu;
    const dv = (gv - cv - 0.28 - 0.44 * hash3(cu, cv, 23)) * pv;
    const sizeVar = 0.72 + 0.65 * hash3(cu, cv, 71);
    const r = Math.max(3.4, cw * 0.40) * sizeVar;
    if (du * du + dv * dv <= r * r) {
      return hash3(cu, cv, 59) > 0.22 ? FLAG_SPOT : FLAG_FLECK;
    }
  }
  // Satellite pinpoint flecks on the half-offset lattice, for a finer speckle field.
  const gu2 = gu + 0.5;
  const gv2 = gv + 0.5;
  const c2u = Math.floor(gu2);
  const c2v = Math.floor(gv2);
  if (hash3(c2u, c2v, 53) > 0.55) {
    const du2 = (gu2 - c2u - 0.3 - 0.4 * hash3(c2u, c2v, 67)) * pu;
    const dv2 = (gv2 - c2v - 0.3 - 0.4 * hash3(c2u, c2v, 79)) * pv;
    const r2 = Math.max(2.2, cw * 0.24);
    if (du2 * du2 + dv2 * dv2 <= r2 * r2) return FLAG_FLECK;
  }
  return 0;
}

function sampleEagleRay(inp: SampleInput, out: SampleOutput) {
  const { s, sExt, v, a, sign, nx, ny, L, phase, turn, cw, ch } = inp;
  const bank = clamp(turn * 0.42, -0.25, 0.25);

  // Short, blunt, rounded duck-bill snout ahead of the wings: the fast initial
  // flare (pow 0.48) gives the blunt face of Aetobatus instead of a point.
  if (sExt >= -0.058 && sExt <= 0.055) {
    const tSnout = clamp((sExt + 0.058) / 0.113, 0, 1);
    const sw = L * 0.070 * Math.pow(tSnout, 0.48);
    if (a <= sw) {
      const across = a / (sw || 1);
      // Prominent lateral eyes just behind the bill, at the widest part of the head.
      if (sExt > 0.008 && sExt < 0.038 && across > 0.66) {
        out.hit = true;
        out.flag = FLAG_EYE;
        out.shade = 0;
        return;
      }
      out.hit = true;
      out.flag = FLAG_BODY;
      out.shade = dorsalLight(nx, ny, across, 0.48);
      // White head spots run right up the bill base.
      const headSpot = eagleRayOcelli(sExt, v, L, cw, ch);
      if (headSpot && across < 0.82) {
        out.flag = headSpot;
        out.shade = clamp(out.shade + 0.28, 0.45, 1.0);
      }
      return;
    }
  }

  if (sExt < -0.058) return;

  // Razor-sleek angular chevron wings with brisk soaring beat.
  const beatPhase = phase * 1.45;
  const wingBreath = 0.88 + 0.12 * Math.cos(beatPhase);
  const maxSpan = L * 0.55 * wingBreath * (sign > 0 ? 1 - bank : 1 + bank);

  if (a <= maxSpan && s <= 0.42) {
    const k = a / (maxSpan || 1);
    // Quadratic tip lag: the falcate tips flick through the beat well behind the root.
    const tipWave = 0.030 * Math.sin(beatPhase - k * 2.6) * k * k;
    const leadS = 0.020 + 0.255 * Math.pow(k, 1.08) - 0.012 * Math.sin(k * Math.PI) + tipWave;
    const trailS = 0.410 - 0.115 * Math.pow(k, 0.9) - 0.034 * Math.sin(k * Math.PI) + tipWave;

    if (s >= leadS && s <= trailS) {
      const wingSlope = Math.cos(beatPhase - k * 2.6) * smoothstep(0.08, 0.9, k);
      const chordPos = (s - leadS) / Math.max(0.01, trailS - leadS);
      const arch = 1 - Math.pow(chordPos * 2 - 1, 2);
      // Sunlit leading-edge band fading into the disc.
      const leadGlow = (1 - smoothstep(0, 0.18, chordPos)) * 0.09;
      let shade = clamp(
        0.26 + 0.20 * Math.exp(-k * k * 20) + 0.14 * arch + 0.24 * wingSlope + leadGlow + (nx * -0.1 + ny * -0.14) * k,
        0.08,
        0.94,
      );
      let flag = k > 0.35 ? FLAG_FIN : FLAG_BODY;

      // Large oval spiracles just behind and outside the eyes — the ray's
      // intake openings, missing from a plain chevron disc.
      const spS = (s - 0.070) / 0.024;
      const spA = (a - L * 0.074) / (L * 0.021);
      if (spS * spS + spA * spA < 1) {
        flag = FLAG_MARK;
        shade *= 0.32;
      } else if (k < 0.90 && chordPos > 0.06 && chordPos < 0.94) {
        // Starry white ocelli spots across the deep navy disc (leaving leading edge & tips crisp).
        const spot = eagleRayOcelli(s, v, L, cw, ch);
        if (spot) {
          flag = spot;
          shade = clamp(shade + 0.28, 0.48, 1.0);
        }
      }

      // Small dorsal finlet on the centreline at the tail root.
      if (s > 0.37 && s < 0.435 && k < 0.05) {
        flag = FLAG_RIDGE;
        shade = 0.88;
      }

      out.hit = true;
      out.flag = flag;
      out.shade = shade;
      return;
    }
  }

  // Stinging spine on the centreline at the tail base — a narrow dark blade
  // riding the first stretch of the whip (checked before the paired pelvic
  // fins so the centreline stripe wins over their inner edges).
  if (s >= 0.42 && s <= 0.50 && a <= Math.max(cw * 0.28, L * 0.008)) {
    out.hit = true;
    out.flag = FLAG_MARK;
    out.shade = 0.18;
    return;
  }

  // Pelvic fins at the tail root, root-lit like the fins they trail.
  if (s >= 0.37 && s <= 0.46 && a <= L * 0.072) {
    const t = (s - 0.37) / 0.09;
    const pwHalf = L * 0.072 * Math.sin(t * Math.PI);
    if (a <= pwHalf) {
      out.hit = true;
      out.flag = FLAG_FIN;
      out.shade = 0.26 + 0.20 * (1 - a / (pwHalf || 1));
      return;
    }
  }

  // Extra-long sinuous whip tail (60% of length!) with a muscular base bulge
  // tapering into the unbroken-cell floor.
  if (s >= 0.39) {
    const kt = (s - 0.39) / 0.61;
    const tw = Math.max(
      cw * 0.45 * (1 - 0.35 * kt),
      L * (0.017 * Math.pow(1 - kt, 1.3) + 0.0055 + 0.009 * Math.exp(-kt * 5)),
    );
    if (a <= tw) {
      out.hit = true;
      out.flag = FLAG_FIN;
      out.shade = 0.32 + 0.24 * (1 - a / (tw || 1));
    }
  }
}

// ── 4. BLUE-SPOTTED RIBBONTAIL RAY (Taeniura lymma) ─────────────────────────

function blueSpotPattern(s: number, v: number, L: number, cw: number, ch: number): boolean {
  if (s < 0.05 || s > 0.47) return false;
  const pu = cw * 2.15;
  const pv = ch * 1.65;
  const gu = (s * L) / pu;
  const gv = v / pv;
  const cu = Math.floor(gu);
  const cv = Math.floor(gv);
  if (hash3(cu, cv, 67) < 0.22) return false;
  const du = (gu - cu - 0.28 - 0.44 * hash3(cu, cv, 13)) * pu;
  const dv = (gv - cv - 0.28 - 0.44 * hash3(cu, cv, 29)) * pv;
  const r = Math.max(3.8, cw * 0.42);
  return du * du + dv * dv < r * r;
}

function sampleRibbontailRay(inp: SampleInput, out: SampleOutput) {
  const { s, sExt, v, a, sign, nx, ny, L, phase, cw, ch } = inp;
  if (sExt < -0.01) return;

  // Rounded oval/heart-shaped golden-sand disc with rajiform undulating skirt margin!
  if (s <= 0.52) {
    const u = clamp(s / 0.50, 0, 1);
    const oval = Math.sin(Math.pow(u, 0.88) * Math.PI);
    // Travelling rajiform ripple wave along the outer rim.
    const rimWave = Math.sin(phase * 2.4 - u * 10.5 + sign * 0.35);
    const discW = L * (0.315 * oval + 0.022 * oval * rimWave);

    if (a <= discW) {
      const across = a / (discW || 1);
      // Outer skirt catches shimmering rajiform wave light.
      const skirtShade = smoothstep(0.55, 1.0, across) * 0.22 * Math.cos(phase * 2.4 - u * 10.5 + sign * 0.35);
      let shade = clamp(dorsalLight(nx, ny, across, 0.64) + skirtShade, 0.12, 0.98);
      let flag = across > 0.72 ? FLAG_FIN : FLAG_BODY;

      // Prominent periscopic eyes high on the head.
      if (s > 0.105 && s < 0.155 && a > L * 0.028 && a < L * 0.066) {
        flag = FLAG_EYE;
        shade = 0;
      } else if (across < 0.88 && blueSpotPattern(s, v, L, cw, ch)) {
        // Electric iridescent cyan-blue spots!
        flag = FLAG_ELECTRIC;
        shade = 0.92;
      } else if (across < 0.08 && s > 0.18 && s < 0.46) {
        // Subtle central dorsal ridge.
        shade = clamp(shade + 0.12, 0, 1);
      }

      out.hit = true;
      out.flag = flag;
      out.shade = shade;
      return;
    }
  }

  // Sturdy ribbon tail with twin electric-blue lateral stripes!
  if (s >= 0.46) {
    const kt = (s - 0.46) / 0.54;
    const ribbonFlare = 0.011 * Math.sin(clamp((kt - 0.35) / 0.65, 0, 1) * Math.PI);
    const tw = L * (0.044 * Math.pow(1 - kt, 0.92) + 0.009 + ribbonFlare);
    if (a <= tw) {
      const across = a / (tw || 1);
      // Twin signature neon-blue stripes flanking the tail!
      const onStripe = kt > 0.04 && kt < 0.92 && across > 0.40 && across < 0.84;
      out.hit = true;
      out.flag = onStripe ? FLAG_ELECTRIC : FLAG_BODY;
      out.shade = onStripe ? 0.95 : dorsalLight(nx, ny, across, 0.58);
    }
  }
}

// ── 5. HONEYCOMB WHIPRAY (Himantura uarnak) ─────────────────────────────────

/** Procedural 2D Voronoi edge detector for crisp reticulated honeycomb skin. */
function honeycombWeb(s: number, v: number, L: number, cw: number, ch: number): boolean {
  const scaleU = cw * 2.1;
  const scaleV = ch * 1.65;
  const x = (s * L) / scaleU;
  const y = v / scaleV;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let d1 = 9;
  let d2 = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const px = cx + 0.18 + 0.64 * hash3(cx, cy, 83);
      const py = cy + 0.18 + 0.64 * hash3(cx, cy, 97);
      const d = Math.hypot(x - px, y - py);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  // True on dark hexagonal cell walls (reticulated leopard-honeycomb mosaic).
  return d2 - d1 < 0.21;
}

function sampleHoneycombRay(inp: SampleInput, out: SampleOutput) {
  const { s, sExt, v, a, sign, nx, ny, L, phase, cw, ch } = inp;
  if (sExt < -0.015) return;

  // Broad sculptural spade / rounded-diamond disc (s = 0..0.46).
  if (s <= 0.48) {
    const u = clamp((sExt + 0.012) / 0.472, 0, 1);
    const spade = Math.pow(Math.sin(u * Math.PI), 0.72) * (1 - 0.16 * Math.abs(u - 0.48));
    const rimWave = Math.sin(phase * 2.0 - u * 9.0 + sign * 0.3);
    const discW = L * (0.41 * spade + 0.02 * spade * rimWave);

    if (a <= discW) {
      const across = a / (discW || 1);
      const waveLight = smoothstep(0.5, 1.0, across) * 0.20 * Math.cos(phase * 2.0 - u * 9.0 + sign * 0.3);
      let shade = clamp(dorsalLight(nx, ny, across, 0.66) + waveLight, 0.12, 0.98);
      let flag = across > 0.75 ? FLAG_FIN : FLAG_BODY;

      if (s > 0.095 && s < 0.135 && a > L * 0.030 && a < L * 0.062) {
        flag = FLAG_EYE;
        shade = 0;
      } else if (s > 0.04 && across < 0.94 && honeycombWeb(s, v, L, cw, ch)) {
        // Dark reticulated honeycomb mosaic walls over luminous sand-ivory cells!
        flag = FLAG_MARK;
        shade *= 0.42;
      }

      out.hit = true;
      out.flag = flag;
      out.shade = shade;
      return;
    }
  }

  // Extra-long banded whip tail (alternating dark & ivory rings) with unbroken floor.
  if (s >= 0.44) {
    const kt = (s - 0.44) / 0.56;
    const tw = Math.max(cw * 0.45 * (1 - 0.3 * kt), L * (0.022 * Math.pow(1 - kt, 1.25) + 0.006));
    if (a <= tw) {
      const darkBand = Math.sin(s * 66) > 0.1;
      out.hit = true;
      out.flag = darkBand ? FLAG_MARK : FLAG_BODY;
      out.shade = darkBand ? 0.24 : 0.76;
    }
  }
}

// ── 6. LEATHERBACK SEA TURTLE (Dermochelys coriacea) ────────────────────────

function sampleLeatherback(inp: SampleInput, out: SampleOutput) {
  const { s, sExt, v, a, sign, nx, ny, L, phase, turn, cw, ch } = inp;
  if (sExt < -0.015) return;

  // Rounded muscular head & neck (sExt = -0.01 .. 0.18).
  if (sExt <= 0.185) {
    const uHead = clamp((sExt + 0.01) / 0.19, 0, 1);
    const headW =
      uHead < 0.55
        ? L * 0.072 * Math.pow(Math.sin(((uHead / 0.55) * Math.PI) / 2), 0.68)
        : L * (0.072 - 0.022 * smoothstep(0.55, 1.0, uHead));
    if (a <= headW) {
      const across = a / (headW || 1);
      let flag = FLAG_BODY;
      let shade = dorsalLight(nx, ny, across, 0.52);

      // Dark lateral eyes.
      if (s > 0.032 && s < 0.065 && across > 0.66) {
        flag = FLAG_EYE;
        shade = 0;
      } else if (s > 0.055 && s < 0.095 && across < 0.34) {
        // Iconic leatherback pale pink pineal crown spot!
        flag = FLAG_SADDLE;
        shade = 0.88;
      }

      out.hit = true;
      out.flag = flag;
      out.shade = shade;
      return;
    }
  }

  // Rigid teardrop leathery carapace with SEVEN prominent longitudinal keels!
  if (s >= 0.15 && s <= 0.985) {
    const cwShell = sampleCurve(LEATHERBACK_CARAPACE, s) * L;
    if (a <= cwShell) {
      const across = a / (cwShell || 1);
      // 7 longitudinal ridges: center (0.0) + 3 pairs (0.30, 0.58, 0.84).
      const d0 = across;
      const d1 = Math.abs(across - 0.30);
      const d2 = Math.abs(across - 0.58);
      const d3 = Math.abs(across - 0.84);
      const nearKeel = Math.min(d0, d1, d2, d3);
      const onKeel = s > 0.185 && s < 0.93 && nearKeel < 0.055;

      // Sculpted fluted trough shading between the 7 ridges on deep obsidian-slate leather.
      const flute = Math.cos(across * Math.PI * 6.4) * 0.12;
      let shade = clamp(dorsalLight(nx, ny, across, 0.36) + flute, 0.06, 0.88);
      let flag = FLAG_BODY;

      if (onKeel) {
        flag = FLAG_KEEL;
        shade = clamp(shade + 0.26, 0.45, 0.92);
      } else {
        // Scattered pale silver-pink speckles on dark leathery skin.
        const gu = Math.floor((s * L) / (cw * 1.9));
        const gv = Math.floor(v / (ch * 1.5));
        if (hash3(gu, gv, 109) > 0.83) {
          flag = FLAG_FLECK;
          shade = 0.78;
        }
      }

      out.hit = true;
      out.flag = flag;
      out.shade = shade;
      return;
    }
  }

  // Enormous synchronized avian-rowing front hydrofoil flippers!
  const stroke = Math.sin(phase * 1.08);       // -1 forward recovery -> +1 backward power stroke
  const lift = Math.cos(phase * 1.08);         // vertical stroke foreshortening
  const bank = clamp(turn * 0.32, -0.2, 0.2);
  const flipSpan = L * (0.47 + 0.06 * lift) * (sign > 0 ? 1 - bank : 1 + bank);
  const rootOuter = L * 0.15;

  if (a >= rootOuter * 0.7 && a <= flipSpan && s >= 0.08 && s <= 0.72) {
    const k = clamp((a - rootOuter * 0.7) / Math.max(1, flipSpan - rootOuter * 0.7), 0, 1);
    // Flippers sweep dramatically forward & backward in synchronized strokes!
    const sweepTip = 0.34 + 0.18 * stroke;
    const leadS = 0.195 + (sweepTip - 0.195) * Math.pow(k, 1.15) - 0.045 * Math.sin(k * Math.PI);
    const chord = 0.125 * (1 - 0.72 * Math.pow(k, 1.25)) + 0.015;
    const trailS = leadS + chord;

    if (s >= leadS && s <= trailS) {
      const gu = Math.floor((s * L) / (cw * 1.8));
      const gv = Math.floor(v / (ch * 1.4));
      const fleck = hash3(gu, gv, 131) > 0.84;
      out.hit = true;
      out.flag = fleck ? FLAG_FLECK : FLAG_FIN;
      out.shade = clamp(0.36 + 0.24 * (1 - k) + 0.16 * lift, 0.12, 0.9);
      return;
    }
  }

  // Compact paddle rear flippers acting as rudders on turns.
  const rudder = clamp(turn * 0.05 * sign, -0.04, 0.04);
  const rearSpan = L * 0.175;
  if (a <= rearSpan && s >= 0.73 && s <= 0.97) {
    const k = a / rearSpan;
    const leadS = 0.74 + 0.13 * Math.pow(k, 0.9) + rudder;
    const trailS = 0.85 + 0.105 * Math.pow(k, 0.75) + rudder;
    if (s >= leadS && s <= trailS) {
      out.hit = true;
      out.flag = FLAG_FIN;
      out.shade = 0.34 + 0.18 * (1 - k);
    }
  }
}

// ── 7. BIOLUMINESCENT PELAGIC JELLYFISH (Chrysaora / Aurelia) — WOW #1 ─────

function sampleJellyfish(inp: SampleInput, out: SampleOutput) {
  const { s, sExt, v, a, nx, ny, L, phase, time } = inp;
  if (sExt < -0.03) return;

  // Rhythmic umbrella contraction pulse!
  const pulse = Math.pow(0.5 + 0.5 * Math.sin(phase * 1.35), 1.55);
  const bellLen = 0.30 * (1 + 0.15 * pulse);
  const bellRadius = L * 0.255 * (1 - 0.22 * pulse);

  // Translucent pulsing dome umbrella (sExt = -0.025 .. bellLen).
  const uBell = (sExt + 0.025) / (bellLen + 0.025);
  if (uBell >= 0 && uBell <= 1.06) {
    // Scalloped pulsing margin at the trailing rim of the bell.
    const rNorm = a / (bellRadius || 1);
    const scallop = 0.045 * Math.sin(rNorm * Math.PI * 5.0) * smoothstep(0.55, 1.0, uBell);
    if (uBell <= 1.0 + scallop) {
      // Dome profile: smooth hemisphere that gently flares/tucks at the margin.
      const dome = Math.sqrt(Math.max(0, 1 - Math.pow(clamp(1 - uBell, 0, 1), 1.85)));
      const flare = 1 - 0.12 * pulse * smoothstep(0.65, 1.0, uBell);
      const wBell = bellRadius * dome * flare;

      if (a <= wBell) {
        const across = a / (wBell || 1);
        const rimGlow = smoothstep(0.76, 1.0, across) || smoothstep(0.80, 1.0, uBell);
        // Four glowing horseshoe-clover gonads nestled inside the translucent dome!
        const gS = (uBell - 0.48) / 0.18;
        const gR = (a / (bellRadius || 1) - 0.34) / 0.19;
        const inGonad = gS * gS + gR * gR < 1.0 && Math.abs(gS * gS + gR * gR - 0.55) < 0.36;
        // Delicate radial canal ribs.
        const radial = Math.abs(Math.sin(across * Math.PI * 4.0)) > 0.92 && uBell > 0.15;

        let flag = FLAG_BODY;
        let shade = clamp(0.28 + 0.26 * (1 - across * across) + (nx * -0.15 + ny * -0.18) * across + 0.18 * pulse, 0.12, 0.95);

        if (inGonad) {
          flag = FLAG_BIOLUM;
          shade = 0.96;
        } else if (uBell > 0.84 || across > 0.84) {
          flag = FLAG_BIOLUM;
          shade = clamp(0.72 + 0.24 * Math.sin(time * 3.0 + across * 4.0), 0.55, 1.0);
        } else if (radial || rimGlow) {
          flag = FLAG_TENTACLE;
          shade = clamp(shade + 0.22, 0, 0.95);
        }

        out.hit = true;
        out.flag = flag;
        out.shade = shade;
        return;
      }
    }
  }

  // 7 flowing sinusoidal oral arms & gossamer stinging tentacles (s = bellLen*0.82 .. 1.0).
  const startS = bellLen * 0.82;
  if (s >= startS && s <= 1.0) {
    const kt = (s - startS) / (1.0 - startS);
    // 7 distinct strands: 3 thicker central ruffled oral arms + 4 gossamer outer tentacles.
    for (let j = -3; j <= 3; j++) {
      const isOral = Math.abs(j) <= 1;
      const maxLen = isOral ? 0.96 - Math.abs(j) * 0.06 : 1.0 - (Math.abs(j) - 2) * 0.10;
      if (kt > maxLen) continue;
      const tStrand = kt / maxLen;
      const anchor = (j / 3.4) * bellRadius * (0.86 - 0.25 * tStrand);
      const waveAmp = L * (isOral ? 0.032 : 0.044) * (0.35 + 0.85 * tStrand);
      const wave = waveAmp * Math.sin(phase * 1.55 - tStrand * (isOral ? 6.2 : 8.0) + j * 1.25);
      const centerV = anchor + wave;
      const halfThick = isOral
        ? L * (0.020 * (1 - 0.65 * tStrand) * (0.78 + 0.22 * Math.sin(tStrand * 26 + j)))
        : L * (0.0085 * (1 - 0.45 * tStrand) + 0.0025);

      const d = Math.abs(v - centerV);
      if (d <= halfThick) {
        // Travelling bioluminescent shimmer pulse gliding down the tentacles!
        const pulseGlow = Math.sin(time * 4.2 - tStrand * 7.5 + j * 1.1) > 0.42;
        out.hit = true;
        out.flag = pulseGlow ? FLAG_BIOLUM : FLAG_TENTACLE;
        out.shade = clamp((isOral ? 0.62 : 0.48) * (1 - 0.45 * tStrand) + (pulseGlow ? 0.34 : 0), 0.18, 1.0);
        return;
      }
    }
  }
}

// ── 8. GIANT PACIFIC OCTOPUS (Enteroctopus dofleini) — WOW #2 ──────────────

function sampleOctopus(inp: SampleInput, out: SampleOutput) {
  const { s, sExt, v, a, nx, ny, L, phase, time } = inp;
  if (sExt < -0.025) return;

  // Breathing / jet-propulsion pulse of the bulbous mantle.
  const jet = Math.sin(phase * 1.45);
  const mantleScale = 1 + 0.08 * jet;

  // Bulbous muscular mantle (sExt = -0.02 .. 0.28) + pinched head bridge (0.24 .. 0.36).
  if (sExt <= 0.38) {
    let w = 0;
    if (sExt <= 0.26) {
      const um = clamp((sExt + 0.02) / 0.28, 0, 1);
      // Teardrop / bulb dome widest near um = 0.42, pinching gently to head bridge.
      w = L * 0.145 * mantleScale * Math.pow(Math.sin(um * Math.PI), 0.68) * (1.08 - 0.22 * um);
      if (um > 0.72) w = Math.max(w, L * 0.072);
    } else {
      // Head bridge flaring slightly into the interbrachial web skirt.
      const uh = (sExt - 0.26) / 0.12;
      w = L * (0.074 + 0.048 * Math.sin(uh * Math.PI * 0.85));
    }

    if (a <= w) {
      const across = a / (w || 1);
      let shade = dorsalLight(nx, ny, across, 0.56);
      let flag = FLAG_BODY;

      // Prominent raised lateral eyes on the head bridge!
      if (s > 0.245 && s < 0.295 && across > 0.46 && across < 0.94) {
        flag = FLAG_EYE;
        shade = 0;
      } else {
        // Living chromatophore waves pulsing down the cephalopod's skin!
        const chromaWave = Math.sin(time * 2.6 - s * 16.0 + across * 4.5);
        if (chromaWave > 0.52) {
          flag = FLAG_CHROME;
          shade = clamp(shade + 0.24, 0.3, 1.0);
        }
      }

      out.hit = true;
      out.flag = flag;
      out.shade = shade;
      return;
    }
  }

  // Eight independently undulating, tapering, curling tentacles (4 pairs)!
  if (s >= 0.29 && s <= 1.0) {
    const kt = (s - 0.29) / 0.71;
    // Arm index kArm ∈ {0, 1, 2, 3} on each side (inner to outer).
    for (let side = -1; side <= 1; side += 2) {
      for (let kArm = 0; kArm < 4; kArm++) {
        const armMaxLen = 0.98 - kArm * 0.075;
        if (kt > armMaxLen) continue;
        const t = kt / armMaxLen;

        // Outer arms fan wider and curl more dramatically at their tips!
        const fanBase = (0.024 + kArm * 0.032) * L;
        const fanOut = (0.035 + kArm * 0.068) * L * Math.sin(Math.pow(t, 0.72) * Math.PI * 0.82);
        const curlTip = L * (0.025 + kArm * 0.035) * Math.pow(t, 2.3) * Math.sin(phase * 1.4 + kArm * 1.3 + side * 0.7);
        const undulate = L * (0.024 + kArm * 0.008) * t * Math.sin(phase * 1.85 - t * 6.2 + kArm * 1.45 + side * 0.5);
        const centerV = side * (fanBase + fanOut) + undulate + curlTip;

        // Muscular base tapering smoothly to a whip-fine curling tip.
        const halfThick = L * (0.026 * Math.pow(1 - t, 1.15) + 0.0055);
        const d = Math.abs(v - centerV);

        if (d <= halfThick) {
          const acrossArm = d / (halfThick || 1);
          // Tiny bright sucker-cup beads glinting along the arm edges!
          const sucker = acrossArm > 0.58 && t > 0.14 && t < 0.88 && Math.sin(t * 48 + kArm) > 0.55;
          const chroma = Math.sin(time * 2.6 - s * 16.0 + kArm * 0.9) > 0.55;
          out.hit = true;
          out.flag = sucker ? FLAG_FLECK : chroma ? FLAG_CHROME : FLAG_FIN;
          out.shade = clamp(0.46 * (1 - 0.35 * t) + 0.24 * (1 - acrossArm) + (chroma ? 0.18 : 0), 0.14, 0.98);
          return;
        }
      }
    }
  }
}

// ── 9. ORCA / KILLER WHALE (Orcinus orca) — WOW #3 ──────────────────────────

function sampleOrca(inp: SampleInput, out: SampleOutput) {
  const { s, sExt, a, sign, nx, ny, L, phase, turn } = inp;
  if (sExt < -0.015) return;

  const w = sampleCurve(ORCA_OUTLINE, s) * L;
  if (a <= w) {
    const across = a / (w || 1);
    // Glossy obsidian-black back: intentionally rich dark base so white eye patches & saddle pop!
    let shade = clamp(dorsalLight(nx, ny, across, 0.34), 0.05, 0.86);
    let flag = FLAG_BODY;

    // Towering jet-black dorsal fin catching sleek rim light.
    if (s > 0.39 && s < 0.54 && across < 0.15) {
      flag = FLAG_RIDGE;
      shade = 0.92;
    } else if (s > 0.072 && s < 0.098 && across > 0.72) {
      // Dark eye right ahead of the stark white eye patch.
      flag = FLAG_EYE;
      shade = 0;
    } else if (s > 0.095 && s < 0.195 && across > 0.42 && across < 0.88) {
      // Iconic stark gleaming WHITE oval eye patches!
      const es = (s - 0.145) / 0.05;
      const ea = (across - 0.65) / 0.23;
      if (es * es + ea * ea <= 1.0) {
        flag = FLAG_BLAZE;
        shade = 0.96;
      }
    } else if (s > 0.515 && s < 0.655 && across < 0.76) {
      // Signature misty silver-grey saddle patch sweeping back behind the dorsal fin!
      const saddleLead = 0.515 + 0.045 * across * across;
      const saddleTrail = 0.615 + 0.045 * Math.sin(across * Math.PI * 0.8);
      if (s >= saddleLead && s <= saddleTrail) {
        flag = FLAG_SADDLE;
        shade = clamp(0.66 - 0.18 * across * across + (nx * -0.15 + ny * -0.18) * across, 0.44, 0.86);
      }
    } else if (s > 0.62 && s < 0.77 && across > 0.74) {
      // Subtle white ventral flank sweep peeking at the sides.
      flag = FLAG_BLAZE;
      shade = 0.84;
    }

    out.hit = true;
    out.flag = flag;
    out.shade = shade;
    return;
  }

  // Broad rounded paddle-like pectoral flippers (distinctive cetacean oval paddles!).
  const bank = clamp(turn * 0.4, -0.25, 0.25);
  const pectSpan = L * 0.245 * (sign > 0 ? 1 - bank : 1 + bank);
  if (a <= pectSpan && s >= 0.17 && s <= 0.42) {
    const u = (s - 0.285) / 0.115;
    const k = a / (pectSpan || 1);
    // Swept rounded oval paddle tilted gracefully backward.
    const uSwept = u - 0.45 * k;
    if (uSwept * uSwept / 0.42 + k * k <= 1.0) {
      out.hit = true;
      out.flag = FLAG_FIN;
      out.shade = 0.24 + 0.22 * (1 - k);
      return;
    }
  }

  // Wide horizontal whale tail flukes beating vertically (foreshortened pulse + median notch!).
  const flukeBeat = Math.cos(phase * 1.35);
  const flukeSpan = L * 0.235 * (0.88 + 0.12 * flukeBeat);
  if (s >= 0.84 && a <= flukeSpan) {
    const k = a / (flukeSpan || 1);
    const leadS = 0.845 + 0.105 * Math.pow(k, 1.05);
    const trailS = 0.965 + 0.035 * Math.sin(k * Math.PI * 0.9) - 0.032 * Math.exp(-k * k * 42); // crisp median notch!
    if (s >= leadS && s <= trailS) {
      out.hit = true;
      out.flag = FLAG_FIN;
      out.shade = clamp(0.24 + 0.22 * (1 - k) + 0.18 * flukeBeat, 0.08, 0.82);
    }
  }
}

// ── Master dispatcher ───────────────────────────────────────────────────────

export function sampleCreature(inp: SampleInput, out: SampleOutput) {
  out.hit = false;
  out.flag = 0;
  out.shade = 0;
  switch (inp.kind) {
    case "whale_shark":
      sampleWhaleShark(inp, out);
      break;
    case "manta_ray":
      sampleMantaRay(inp, out);
      break;
    case "eagle_ray":
      sampleEagleRay(inp, out);
      break;
    case "ribbontail_ray":
      sampleRibbontailRay(inp, out);
      break;
    case "honeycomb_ray":
      sampleHoneycombRay(inp, out);
      break;
    case "leatherback":
      sampleLeatherback(inp, out);
      break;
    case "jellyfish":
      sampleJellyfish(inp, out);
      break;
    case "octopus":
      sampleOctopus(inp, out);
      break;
    case "orca":
      sampleOrca(inp, out);
      break;
    default: {
      // Upstream stackedlol/ascii-sharks roster, sampled verbatim (src/sharks.ts).
      const kind = inp.kind;
      if (isUpstreamSharkKind(kind)) sampleUpstreamShark({ ...inp, kind }, out);
      break;
    }
  }
}
