import {
  CREATURE_KINDS,
  CREATURE_META,
  DEFAULT_CREATURES,
  OceanEngine,
  type CreatureKind,
  type CreatureSpec,
  type Stage,
  type Theme,
} from "./src";
import { creaturesFromQuery, flag, queryParam } from "./pages/query";

const PRESETS: Record<string, { specs: CreatureSpec[]; blurb: string }> = {
  pelagic: {
    specs: DEFAULT_CREATURES,
    blurb: "Whale Shark, Giant Oceanic Manta, Spotted Eagle Ray & Leatherback Sea Turtle gliding through schooling fish.",
  },
  whale_solo: {
    specs: [{ kind: "whale_shark", size: 1.72 }],
    blurb: CREATURE_META.whale_shark.blurb,
  },
  rays: {
    specs: [
      { kind: "manta_ray", size: 1.06 },
      { kind: "eagle_ray", size: 0.96 },
      { kind: "ribbontail_ray", size: 0.90 },
      { kind: "honeycomb_ray", size: 0.94 },
    ],
    blurb: "Four rays: Giant Oceanic Manta, Spotted Eagle Ray, Blue-Spotted Ribbontail & Honeycomb Whipray.",
  },
  turtle_solo: {
    specs: [{ kind: "leatherback", size: 1.38 }],
    blurb: CREATURE_META.leatherback.blurb,
  },
  wow: {
    specs: [
      { kind: "orca", size: 1.12 },
      { kind: "jellyfish", size: 1.04 },
      { kind: "octopus", size: 1.02 },
    ],
    blurb: "Surprise trio: Bioluminescent Pelagic Jellyfish, Giant Pacific Octopus & Orca.",
  },
  sharks: {
    // Upstream ALL_SHARKS cast from stackedlol/ascii-sharks, verbatim sizes.
    specs: [
      { kind: "whale", size: 1.3 },
      { kind: "greathammer", size: 1.1 },
      { kind: "hammerhead", size: 1 },
      { kind: "tiger", size: 0.95 },
      { kind: "classic", size: 0.85 },
      { kind: "mako", size: 0.8 },
      { kind: "zebra", size: 0.7 },
    ],
    blurb:
      "The original stackedlol/ascii-sharks roster, ported verbatim: whale shark, great hammerhead, hammerhead, tiger, classic, mako and zebra.",
  },
  all: {
    specs: CREATURE_KINDS.map((kind, i) => ({
      kind,
      size: Math.max(0.74, CREATURE_META[kind].defaultSize * (0.86 - i * 0.015)),
    })),
    blurb: "All sixteen marine species sharing the same ASCII ocean.",
  },
};

const STAGES: Stage[] = ["full", "shaded", "silhouette", "spine"];

const canvas = document.querySelector<HTMLCanvasElement>("#ocean")!;
const initialTheme: Theme = queryParam("theme") === "light" ? "light" : "dark";
const initialSpecs = creaturesFromQuery() ?? PRESETS.pelagic.specs;
const still = flag("still");

let currentTheme: Theme = initialTheme;
let currentStageIdx = 0;
let fishOn = queryParam("fish") !== "0";
let activeKinds = new Set<CreatureKind>(initialSpecs.map((s) => s.kind));
let activePreset: string | null = creaturesFromQuery() ? null : "pelagic";

function applySchemeMeta(theme: Theme) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = theme;
}
applySchemeMeta(currentTheme);

const engine = new OceanEngine(canvas, initialSpecs, {
  theme: currentTheme,
  fish: fishOn ? undefined : 0,
  still,
  contain: false,
});

// Build species toggle chips dynamically.
const speciesContainer = document.querySelector<HTMLElement>("#species-chips")!;
const blurbEl = document.querySelector<HTMLElement>("#species-blurb")!;
const presetBtns = [...document.querySelectorAll<HTMLButtonElement>("[data-preset]")];
const btnTheme = document.querySelector<HTMLButtonElement>("#btn-theme")!;
const btnStage = document.querySelector<HTMLButtonElement>("#btn-stage")!;
const btnFish = document.querySelector<HTMLButtonElement>("#btn-fish")!;
const btnZen = document.querySelector<HTMLButtonElement>("#btn-zen")!;
const btnRestore = document.querySelector<HTMLButtonElement>("#btn-restore")!;

const speciesBtns = new Map<CreatureKind, HTMLButtonElement>();
for (const kind of CREATURE_KINDS) {
  const meta = CREATURE_META[kind];
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "chip species-chip";
  btn.dataset.cat = meta.category;
  btn.title = `${meta.name} (${meta.latin}) — Shift+Click for solo`;
  btn.innerHTML = `<span class="cat-dot" aria-hidden="true"></span>${meta.name}`;
  btn.setAttribute("aria-pressed", String(activeKinds.has(kind)));
  btn.addEventListener("click", (e) => {
    if (e.shiftKey) {
      activeKinds = new Set([kind]);
      activePreset = null;
      applyActiveKinds(`${meta.name} (${meta.latin}) — ${meta.blurb}`);
      return;
    }
    if (activeKinds.has(kind) && activeKinds.size > 1) {
      activeKinds.delete(kind);
    } else {
      activeKinds.add(kind);
    }
    activePreset = null;
    applyActiveKinds(`${meta.name} (${meta.latin}) — ${meta.blurb}`);
  });
  speciesContainer.appendChild(btn);
  speciesBtns.set(kind, btn);
}

function syncUI() {
  for (const b of presetBtns) {
    b.setAttribute("aria-pressed", String(b.dataset.preset === activePreset));
  }
  for (const [kind, b] of speciesBtns) {
    b.setAttribute("aria-pressed", String(activeKinds.has(kind)));
  }
  btnTheme.textContent = `Theme: ${currentTheme === "dark" ? "Dark" : "Paper"}`;
  btnTheme.setAttribute("aria-pressed", String(currentTheme === "light"));
  const stage = STAGES[currentStageIdx];
  btnStage.textContent = `Stage: ${stage[0].toUpperCase()}${stage.slice(1)}`;
  btnStage.setAttribute("aria-pressed", String(stage !== "full"));
  btnFish.textContent = `Fish: ${fishOn ? "On" : "Off"}`;
  btnFish.setAttribute("aria-pressed", String(fishOn));
}

function applyActiveKinds(blurb: string) {
  const list = [...activeKinds];
  const specs: CreatureSpec[] =
    list.length === 1
      ? [{ kind: list[0], size: list[0] === "whale_shark" ? 1.72 : Math.min(1.44, CREATURE_META[list[0]].defaultSize * 1.24) }]
      : list.map((kind, i) => ({
          kind,
          size: Math.max(0.74, CREATURE_META[kind].defaultSize * (0.98 - i * 0.025)),
        }));
  engine.setCreatures(specs);
  blurbEl.textContent = blurb;
  syncUI();
}

for (const btn of presetBtns) {
  btn.addEventListener("click", () => {
    const key = btn.dataset.preset!;
    const preset = PRESETS[key];
    if (!preset) return;
    activePreset = key;
    activeKinds = new Set(preset.specs.map((s) => s.kind));
    engine.setCreatures(preset.specs);
    blurbEl.textContent = preset.blurb;
    syncUI();
  });
}

btnTheme.addEventListener("click", () => {
  currentTheme = currentTheme === "dark" ? "light" : "dark";
  applySchemeMeta(currentTheme);
  engine.setTheme(currentTheme);
  syncUI();
});

btnStage.addEventListener("click", () => {
  currentStageIdx = (currentStageIdx + 1) % STAGES.length;
  engine.setStage(STAGES[currentStageIdx]);
  syncUI();
});

btnFish.addEventListener("click", () => {
  fishOn = !fishOn;
  engine.setFishCount(fishOn ? undefined : 0);
  syncUI();
});

function toggleZen() {
  document.body.classList.toggle("zen");
}

btnZen.addEventListener("click", toggleZen);
btnRestore.addEventListener("click", toggleZen);
window.addEventListener("keydown", (e) => {
  if (e.key === "h" || e.key === "H") toggleZen();
});

if (flag("zen")) document.body.classList.add("zen");
syncUI();
