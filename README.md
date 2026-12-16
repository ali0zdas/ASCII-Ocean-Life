<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="ASCII Ocean Life — sixteen marine giants drawn in pure text: whale sharks, manta rays, hammerheads, makos, a leatherback and an orca rendered live as ASCII glyphs on an HTML canvas, with zero runtime dependencies.">
</p>

<p align="center">
  <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"></a>
  <a href="https://vite.dev"><img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite"></a>
  <a href="src/creatures.ts"><img src="https://img.shields.io/badge/Marine%20Species-16-0e7490?style=for-the-badge" alt="16 marine species"></a>
  <img src="https://img.shields.io/badge/Runtime%20Deps-0-16a34a?style=for-the-badge" alt="0 runtime dependencies">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge" alt="MIT License"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#the-species">Species</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#routes-and-parameters">Routes</a> ·
  <a href="#use-it-as-a-library">Library</a>
</p>

<p align="center">
  🌐 <a href="https://aliozdas.is-a.dev/ASCII-Ocean-Life/"><strong>Live demo</strong></a>
</p>

<p align="center">
  <img src="./assets/readme/stage.png" width="100%" alt="Actual still frames from the stage: a whale shark (left) and a giant oceanic manta ray (right), each body built entirely from ASCII glyphs on a dark grid.">
</p>

<p align="center"><sub>Actual still frames from the stage — whale shark (left) and giant oceanic manta (right), frozen with <code>?still=1</code>. In the browser they swim, turn and beat their fins.</sub></p>

Eighteen marine giants swim through a living ASCII ocean. Every creature is drawn cell by cell
from a density ramp of text glyphs — shade becomes `: ; t % S X 8 # @` — so bodies are
sculpted by light, edges are anti-aliased punctuation, and markings such as the whale
shark's checkerboard bars and constellation spots ride the hide as the animal moves.
Schooling fish, a diffusing wake field and even Conway's Game of Life share the same grid.

> Inspired by [`stackedlol/ascii-sharks`](https://github.com/stackedlol/ascii-sharks),
> extended into a sixteen-species ocean with parametric anatomy and spine-driven
> locomotion — including the upstream seven-shark roster (`classic`, `hammerhead`,
> `greathammer`, `tiger`, `zebra`, `mako`, `whale`) ported
> verbatim in [`src/sharks.ts`](src/sharks.ts).

## Quick start

```sh
git clone https://github.com/ali0zdas/ASCII-Ocean-Life.git
cd ASCII-Ocean-Life
npm install
npm run dev
```

Open the printed local URL, then:

- **Click or sweep the water** — splash, and paint the wake field by moving the pointer
- **`H`** — Zen mode: hide / show all controls
- **Scene chips** — Pelagic Giants · Whale Shark Solo · Ray Fever (4) · Leatherback Solo · Abyssal WOW · Shark Pack (7 upstream) · All 16
- **Species chips** — toggle any of the sixteen; **`Shift + Click`** to view one solo
- **Stage / Theme / Fish** — cycle render stage (`Full`, `Shaded`, `Silhouette`, `Spine`), flip dark ↔ paper, show or hide the schools

## Highlights

| | |
|---|---|
| 🐋 **16 species, 7 locomotion modes** | Travelling S-wave sharks (incl. the verbatim upstream seven), 3D mobuliform wingbeats, rajiform skirt ripples, avian rowing, pulsing domes, jet-propelled mantles and vertical fluke beats |
| 🎨 **4 render stages, 2 themes** | `Full` · `Shaded` · `Silhouette` · `Spine` on an obsidian stage or graphite-on-paper |
| 🐟 **5 schooling species** | Reynolds boids in Couzin zones — sardines mill into bait balls, alarm waves ripple through anchovies |
| 🌀 **Wake field** | Wingtip vortices diffuse through a neighbour-averaging field the creatures themselves seed |
| 🧬 **Conway's Life (B3/S23)** | Gliders launch from the corners and bloom into the same water |
| ⚡ **Zero runtime deps** | TypeScript + Vite for tooling only; the ocean ships as pure `src/` |

## The species

| # | Creature | Latin | Kind | Signature markings | Locomotion |
|---|----------|-------|------|--------------------|------------|
| 01 | **Whale Shark** | *Rhincodon typus* | `whale_shark` | Checkerboard bars, constellation spots, 3 dorsal ridges, filter mouth | Shark S-wave |
| 02 | **Giant Oceanic Manta** | *Mobula birostris* | `manta_ray` | Cephalic horns, white shoulder chevrons | Ray wingbeat |
| 03 | **Spotted Eagle Ray** | *Aetobatus narinari* | `eagle_ray` | Duck-bill snout, starry white ocelli | Ray wingbeat |
| 04 | **Blue-Spotted Ribbontail** | *Taeniura lymma* | `ribbontail_ray` | Golden disc, electric-cyan spots and tail stripes | Disc ray |
| 05 | **Honeycomb Whipray** | *Himantura uarnak* | `honeycomb_ray` | Procedural Voronoi honeycomb, banded whip tail | Disc ray |
| 06 | **Leatherback Sea Turtle** | *Dermochelys coriacea* | `leatherback` | 7-keeled shell, pale crown spot, speckled hide | Avian rowing |
| 07 | **Pelagic Bioluminescent Jelly** | *Chrysaora fuscescens* | `jellyfish` | Glowing horseshoe gonads, trailing tentacles | Pulsing dome |
| 08 | **Giant Pacific Octopus** | *Enteroctopus dofleini* | `octopus` | Living chromatophore waves, 8 curling arms | Jet propulsion |
| 09 | **Orca** | *Orcinus orca* | `orca` | White eye patches, silver saddle, notched flukes | Cetacean fluke beat |
| 10 | **Whale Shark (Original)** | *Rhincodon typus* | `whale` | Upstream: flat-cut mouth, back ridges, pale lattice spots, crescent tail lobes | Shark S-wave |
| 11 | **Great Hammerhead** | *Sphyrna mokarran* | `greathammer` | Broad straight cephalofoil with centre notch, towering sickle dorsal | Shark S-wave |
| 12 | **Hammerhead** | *Sphyrna sp.* | `hammerhead` | Swept-back cephalofoil, eyes on the foil tips, long upper tail lobe | Shark S-wave |
| 13 | **Tiger Shark** | *Galeocerdo cuvier* | `tiger` | Blunt square snout, dark wavy bars over the back half | Shark S-wave |
| | 14 | | **Classic Shark** | *Generic archetype* | `classic` | The upstream archetype: falcate pectorals, forked caudal fin, five gill slits | Shark S-wave |
| | 15 | | **Shortfin Mako** | *Isurus oxyrinchus* | `mako` | Long conical snout, torpedo body, tall crescent tail, metallic indigo back | Shark S-wave |
| | 16 | | **Zebra Shark** | *Stegostoma tigrinum* | `zebra` | Leopard spots on sandy skin, pale back ridges, long ribbon tail fin | Shark S-wave |

## How it works

<p align="center">
  <img src="./assets/readme/how-it-works.svg" width="100%" alt="How ASCII Ocean Life works, in four steps: parametric anatomy sampled in spine-local coordinates in src/creatures.ts; a spine world in src/world.ts where only the head is steered and 20 joints follow; a density ramp in src/renderer.ts mapping shade to glyphs; then canvas, boids, wake field and Conway's Life in src/engine.ts and src/life.ts.">
</p>

- **Parametric anatomy** — every creature is sampled in spine-local coordinates (`s` along the spine, `v` perpendicular), so markings stay glued to the body through every bend.
- **Spine articulation** — only the head is steered; twenty joints follow under species-tuned stiffness limits, keeping the whale shark's broad snout steady while its lunate tail sweeps.
- **Sub-cell sampling** — five samples per grid cell separate solid hide from anti-aliased edges, sculpting beveled snouts, curved pectorals and crescent tails. Directional top-left light catches the dorsal ridges and the leatherback's raised keels.
- **Boids and fields** — Couzin-zone schooling with alarm propagation, plus a diffusing wake field seeded by the creatures themselves as they glide.

## Routes and parameters

| Route | View |
|---|---|
| `/` | Full-screen interactive ocean — presets, species toggles, theme and stage switches, Zen mode |
| `/blueprints` | Editorial 10-plate showcase and clickable 16-cell Species Atlas; page chrome is dark by default (header toggle or `?theme=light` for paper, choice persisted; plates stay obsidian) |
| `/dark` | Pure full-screen obsidian stage |
| `/light` | Pure full-screen graphite-on-paper stage |

In production these routes are served from the `gh-pages` branch at
<https://aliozdas.is-a.dev/ASCII-Ocean-Life/> (relative base `./`, so the
build works under the project subpath). To redeploy: `npm run build`, then
publish `dist/` to the `gh-pages` branch.

| Parameter | Example | Effect |
|---|---|---|
| `?creatures=` | `?creatures=whale_shark,manta_ray` | Spawn only the listed species (aliases: `whale`, `manta`, `eagle`, `turtle`, `jelly`, `killer_whale`, `classic`, `hammerhead`, `greathammer`, `tiger`, `zebra`, `mako`, …; `original_whale` = upstream `whale`) |
| `?sharks=` | `?sharks=orca` | Legacy alias of `?creatures=` |
| `?all` | `?all` | All sixteen species at once |
| `?theme=` | `?theme=light` | Start in paper theme (on `/blueprints` dark is the default and `?theme=light` opts into paper; the header toggle persists either way) |
| `?still=1` | `?still=1` | Freeze the simulation (also used for the still frames above) |
| `?fish=0` | `?fish=0` | Hide the schooling fish |
| `?zen=1` | `?zen=1` | Start with the UI hidden (press `H` to toggle) |

## Use it as a library

The stage pages are thin shells over a small public API in `src/index.ts`:

```ts
import { OceanEngine } from "./src";

const engine = new OceanEngine(
  canvas,
  [
    { kind: "whale_shark", size: 1.6 },
    { kind: "manta_ray", size: 1.1 },
  ],
  { theme: "dark", stage: "full" },
);

// Later: engine.setCreatures([...]), engine.setTheme("light"),
//        engine.setStage("silhouette"), engine.destroy()
```

`OceanEngine` also accepts fish count, pointer interaction, a frozen
`still` frame, `prefers-reduced-motion` handling, and an optional
Conway's Life pattern via `life` / `src/life.ts`.

## Project structure

```text
.
├── index.html            # Interactive stage
├── blueprints.html       # 10-plate atlas & showcase
├── dark.html             # Obsidian stage
├── light.html            # Paper stage
├── demo.ts               # Stage UI: presets, chips, zen mode
├── vite.config.ts        # Multi-page build + clean URLs
├── assets/readme/        # README visuals (hero, stage stills, diagram)
├── pages/
│   ├── blueprints.ts     # Atlas figure scenes
│   ├── figures.ts        # Figure helpers
│   ├── hud.css           # Stage controls styling
│   ├── query.ts          # URL params & species aliases
│   ├── stage.ts          # Mounts the pure dark/light stages
│   └── style.css         # Blueprints editorial styling
└── src/
    ├── index.ts          # Public API
    ├── math.ts           # Vectors, curves & noise helpers
    ├── creatures.ts      # 16 species: anatomy, markings, kinematics
    ├── sharks.ts         # Upstream ascii-sharks roster, ported verbatim
    ├── world.ts          # Spine following & simulation world
    ├── renderer.ts       # ASCII canvas renderer (stages & themes)
    ├── engine.ts         # OceanEngine — the running simulation
    ├── species.ts        # Schooling-fish behaviour profiles
    └── life.ts           # Conway's Game of Life on the same grid
```

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite dev server with clean-URL routing |
| `npm run build` | Production build — all four pages into `dist/` |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`) |

---

<p align="center">
  <code>: ; t % S X 8 # @</code>
</p>

**MIT License** — see [LICENSE](LICENSE) · Inspired by [stackedlol/ascii-sharks](https://github.com/stackedlol/ascii-sharks)
