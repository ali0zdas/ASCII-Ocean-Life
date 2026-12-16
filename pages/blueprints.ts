import { CREATURE_KINDS, flipH, flipV, GLIDER, LWSS, type CreatureKind, type Life } from "../src";
import { loop, mountFigures, ramp, type Figure } from "./figures";
import { flag } from "./query";

const still = flag("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;

// ── Page theme (editorial chrome only; the ASCII plates stay on the obsidian
// stage in both themes). Dark is the default; light is the alternative.
// Initial value is set pre-paint by the inline script in blueprints.html:
// ?theme= > saved toggle > dark. ──
const THEME_KEY = "ascii-ocean-blueprints-theme";
type PageTheme = "light" | "dark";

const themeBtn = document.querySelector<HTMLButtonElement>("#btn-theme");
const schemeMeta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');

function applyPageTheme(theme: PageTheme, save = false) {
  document.documentElement.dataset.theme = theme;
  if (schemeMeta) schemeMeta.content = theme;
  if (themeBtn) {
    themeBtn.textContent = `Theme: ${theme === "dark" ? "Dark" : "Paper"}`;
    themeBtn.setAttribute("aria-pressed", String(theme === "dark"));
  }
  if (save) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Non-fatal: the toggle still applies for this visit.
    }
  }
}

applyPageTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
themeBtn?.addEventListener("click", () => {
  applyPageTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true);
});

const seed = (life: Life) => {
  const { cols, rows } = life;
  life.put(GLIDER, 2, 2);
  life.put(flipH(GLIDER), cols - 6, Math.floor(rows * 0.15));
  life.put(flipV(GLIDER), Math.floor(cols * 0.2), rows - 6);
  life.put(flipH(flipV(GLIDER)), cols - 10, rows - 8);
  life.put(LWSS, cols - 8, Math.floor(rows * 0.5));
  life.put(flipH(LWSS), 2, Math.floor(rows * 0.72));
  life.soup(cols * 0.36, rows * 0.3, cols * 0.64, rows * 0.7, 0.32);
};

// Sized cleanly so every wide-winged ray, rowing turtle, and giant whale shark stays framed!
const ATLAS_SIZE: Record<CreatureKind, number> = {
  whale_shark: 1.40,
  manta_ray: 1.06,
  eagle_ray: 1.08,
  ribbontail_ray: 1.18,
  honeycomb_ray: 1.16,
  leatherback: 1.10,
  jellyfish: 1.24,
  octopus: 1.22,
  orca: 1.28,
  // Upstream atlas size (ascii-sharks pages/blueprints.ts): 1.25 for every kind.
  whale: 1.25,
  greathammer: 1.25,
  hammerhead: 1.25,
  tiger: 1.25,
  classic: 1.25,
  mako: 1.25,
  zebra: 1.25,
};

const whaleStudy = (extra: Partial<Figure> = {}): Figure => ({
  creatures: [{ kind: "whale_shark", size: 1.62 }],
  fish: 0,
  pointer: false,
  clearCentre: false,
  contain: true,
  still,
  ...extra,
});

const engines = mountFigures({
  ...Object.fromEntries(
    CREATURE_KINDS.map((kind) => [
      `species-${kind}`,
      {
        creatures: [{ kind, size: ATLAS_SIZE[kind] }],
        fish: 0,
        pointer: false,
        clearCentre: false,
        contain: true,
        still,
      } satisfies Figure,
    ]),
  ),
  spine: whaleStudy({ stage: "spine" }),
  silhouette: whaleStudy({ stage: "silhouette" }),
  shaded: whaleStudy({ stage: "shaded" }),
  glyphs: whaleStudy(),
  flight: {
    creatures: [
      { kind: "manta_ray", size: 1.04 },
      { kind: "eagle_ray", size: 0.92 },
      { kind: "leatherback", size: 0.92 },
    ],
    fish: 0,
    pointer: false,
    clearCentre: false,
    contain: true,
    still,
  },
  field: { creatures: [], fish: 0, draw: true, drip: true, still },
  agents: { creatures: [], still },
  life: { creatures: [], fish: 0, pointer: false, still, life: seed },
  bleed: {
    creatures: [
      { kind: "jellyfish", size: 1.18 },
      { kind: "octopus", size: 1.12 },
    ],
    fish: 0,
    pointer: false,
    clearCentre: false,
    contain: true,
    still,
    life: seed,
  },
});

if (!still) {
  {
    const { renderer } = engines.life;
    const life = renderer.life!;
    let reseeded = true;
    loop(30, (t) => {
      renderer.lifeOpacity = t < 27 ? ramp(t, 0, 1.5) : 1 - ramp(t, 27, 29.5);
      if (t < 27) reseeded = false;
      else if (t >= 29.5 && !reseeded) {
        life.reset();
        reseeded = true;
      }
    });
  }

  {
    const { renderer } = engines.bleed;
    const life = renderer.life!;
    const tag = document.querySelector<HTMLElement>('[data-tag="bleed"]')!;
    let phase = "";
    const show = (label: string) => {
      if (label === phase) return;
      phase = label;
      tag.textContent = label;
    };
    renderer.creatureOpacity = 0;
    let reseeded = true;
    loop(36, (t) => {
      if (t < 10) {
        renderer.creatureOpacity = 0;
        renderer.lifeOpacity = ramp(t, 0, 1.5);
        life.sowing = false;
        show("Fig. 10 · Life · B3/S23");
      } else if (t < 30) {
        renderer.creatureOpacity = ramp(t, 10, 13);
        renderer.lifeOpacity = 1;
        life.sowing = t < 24;
        show(t < 19 ? "Fig. 10 · Bleed · wake seeds cells" : "Fig. 10 · Jellyfish & Octopus clear cells");
        reseeded = false;
      } else {
        renderer.creatureOpacity = 1 - ramp(t, 30, 33);
        renderer.lifeOpacity = 1 - ramp(t, 32, 35);
        life.sowing = false;
        if (t >= 35 && !reseeded) {
          life.reset();
          reseeded = true;
        }
      }
    });
  }
}
