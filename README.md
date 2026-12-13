<div align="center">

```text
              ~        ~                   ~
         :  ;  t  %  S  X  8  #  @
    ~          .-~~-._                   ~        .-~~-._
                ~      ~                     ~          ~
```

# ASCII Ocean Life

### Nine marine giants, rendered live as ASCII art

A real-time ocean of whale sharks, manta rays & marine megafauna —<br/>
painted entirely from text glyphs on an HTML canvas, with **zero runtime dependencies**.

<br/>

[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev)
[![Species](https://img.shields.io/badge/Marine%20Species-9-0e7490?style=for-the-badge)](src/creatures.ts)
[![Runtime Dependencies](https://img.shields.io/badge/Runtime%20Deps-0-16a34a?style=for-the-badge)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](LICENSE)

[Interactive Stage](#routes) · [Blueprints Atlas](#routes) · [Species](#-the-species) · [Quick Start](#-quick-start) · [Under the Hood](#-under-the-hood)

</div>

---

## 🌊 What is this?

**ASCII Ocean Life** turns a browser tab into a living pelagic ecosystem. Nine anatomically distinct megafauna — from the checkerboard skin of a whale shark to the bioluminescent dome of a jellyfish — glide, hunt and drift across a canvas where every pixel of light is actually a character:

```text
Light  : ; t % S X 8 # @  Shadow
```

Each cell picks its glyph from a density ramp, so bodies are **sculpted by shade**, edges are **anti-aliased punctuation**, and markings — constellation spots, honeycomb webs, electric-cyan stripes, orca eye patches — ride the hide as the creature moves.

> Inspired by [`stackedlol/ascii-sharks`](https://github.com/stackedlol/ascii-sharks), extended into a full nine-species ocean with schooling fish, wake fields, and even Conway's Game of Life seeded in the same water.

### ✨ Highlights

| | |
|---|---|
| 🐋 **9 species, 7 locomotion modes** | Travelling S-wave sharks, 3D mobuliform wingbeats, rajiform skirt ripples, avian rowing, pulsing domes, jet-propelled mantles & vertical fluke beats |
| 🎨 **4 render stages** | `Full` · `Shaded` · `Silhouette` · `Spine` — cycle them live from the dock |
| 🌗 **Dark & paper themes** | Obsidian deep-sea or graphite-on-paper, switchable without reloading |
| 🐟 **5 schooling species** | Reynolds boids in Couzin zones — sardines mill into bait balls, alarm waves ripple through anchovies |
| 🌀 **Wake field** | Wingtip vortices diffuse through a neighbour-averaging field — move your pointer to paint ripples |
| 🧬 **Conway's Life (B3/S23)** | Gliders launch from the corners and bloom into the abyssal bleed |
| ⚡ **Zero runtime deps** | TypeScript + Vite for tooling only; the ocean itself ships as pure `src/` |

---

## 🐠 The Species

| # | Creature | Latin | Kind | Signature markings | Locomotion |
|---|----------|-------|------|--------------------|------------|
| 01 | **Whale Shark** | *Rhincodon typus* | `whale_shark` | Checkerboard bars, constellation spots, 3 dorsal ridges, filter mouth | Shark S-wave |
| 02 | **Giant Oceanic Manta** | *Mobula birostris* | `manta_ray` | Cephalic horns, white shoulder chevrons | Ray wingbeat |
| 03 | **Spotted Eagle Ray** | *Aetobatus narinari* | `eagle_ray` | Duck-bill snout, starry white ocelli | Ray wingbeat |
| 04 | **Blue-Spotted Ribbontail** | *Taeniura lymma* | `ribbontail_ray` | Golden disc, electric-cyan spots & tail stripes | Disc ray |
| 05 | **Honeycomb Whipray** | *Himantura uarnak* | `honeycomb_ray` | Procedural Voronoi honeycomb, banded whip tail | Disc ray |
| 06 | **Leatherback Turtle** | *Dermochelys coriacea* | `leatherback` | 7-keeled shell, pale crown spot, speckled hide | Avian rowing |
| 07 | **Bioluminescent Jellyfish** | *Chrysaora fuscescens* | `jellyfish` | Glowing horseshoe gonads, trailing tentacles | Pulsing dome |
| 08 | **Giant Pacific Octopus** | *Enteroctopus dofleini* | `octopus` | Living chromatophore waves, 8 curling arms | Jet propulsion |
| 09 | **Orca** | *Orcinus orca* | `orca` | White eye patches, silver saddle, notched flukes | Cetacean fluke beat |

---

## 🚀 Quick Start

```sh
git clone https://github.com/ali0zdas/ASCII-Ocean-Life.git
cd ASCII-Ocean-Life
npm install
npm run dev
```

Then open the printed local URL — click the water to splash, press **`H`** for Zen mode, and toggle species & scenes from the dock.

### Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite dev server with clean-URL routing |
| `npm run build` | Production build — all four pages into `dist/` |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`) |

---

## 🗺️ Routes

| Route | View |
|---|---|
| `/` | Full-screen interactive ocean — presets, species toggles, theme & stage switches, Zen mode |
| `/blueprints` | Editorial 10-plate showcase & clickable 3×3 Species Atlas |
| `/dark` | Pure full-screen obsidian stage |
| `/light` | Pure full-screen graphite-on-paper stage |

### Query parameters

| Parameter | Example | Effect |
|---|---|---|
| `?creatures=` | `?creatures=whale_shark,manta_ray` | Spawn only the listed species (aliases: `whale`, `manta`, `eagle`, `turtle`, `jelly`, `killer_whale`, …) |
| `?sharks=` | `?sharks=orca` | Legacy alias of `?creatures=` |
| `?all` | `?all` | All nine species at once |
| `?theme=` | `?theme=light` | Start in paper theme |
| `?still=1` | `?still=1` | Freeze the simulation |
| `?fish=0` | `?fish=0` | Hide the schooling fish |
| `?zen=1` | `?zen=1` | Start with the UI hidden (press `H` to toggle) |

---

## 🎛️ Controls

- **Click the water** — make a splash in the wake field
- **`H`** — Zen mode: hide / show all controls
- **Scene chips** — Pelagic Giants · Whale Shark Solo · Ray Fever (4) · Leatherback Solo · Abyssal WOW · All 9
- **Species chips** — toggle any of the nine; **`Shift + Click`** to view a species solo
- **Stage / Theme / Fish** — cycle render stage, flip dark ↔ paper, show or hide the schools

---

## 🔬 Under the Hood

- **Spine articulation** — only the head is steered; twenty joints follow under species-tuned stiffness limits, keeping the whale shark's broad snout steady while its lunate tail sweeps.
- **Sub-cell sampling** — five samples per grid cell separate solid hide from anti-aliased edges, sculpting beveled snouts, curved pectorals and crescent tails.
- **Top-left lighting** — directional illumination catches the three dorsal ridges and the leatherback's raised keels.
- **Parametric anatomy** — every creature is sampled in spine-local coordinates (`s` along the spine, `v` perpendicular), so markings stay glued to the body through every bend.
- **Boids & fields** — Couzin-zone schooling with alarm propagation, plus a diffusing wake field that the creatures themselves seed as they glide.

---

## 📁 Project Structure

```text
.
├── index.html          # Interactive stage
├── blueprints.html     # 10-plate atlas & showcase
├── dark.html           # Obsidian stage
├── light.html          # Paper stage
├── demo.ts             # Stage UI: presets, chips, zen mode
├── vite.config.ts      # Multi-page build + clean URLs
├── pages/
│   ├── blueprints.ts   # Atlas figure scenes
│   ├── figures.ts      # Figure helpers
│   ├── hud.css         # Stage controls styling
│   ├── query.ts        # URL params & species aliases
│   ├── stage.ts        # Mounts the pure dark/light stages
│   └── style.css       # Blueprints editorial styling
└── src/
    ├── index.ts        # Public API
    ├── math.ts         # Vectors, curves & noise helpers
    ├── creatures.ts    # 9 species: anatomy, markings, kinematics
    ├── world.ts        # Spine following & simulation world
    ├── renderer.ts     # ASCII canvas renderer (stages & themes)
    ├── engine.ts       # OceanEngine — the running simulation
    ├── species.ts      # Schooling-fish behaviour profiles
    └── life.ts         # Conway's Game of Life on the same grid
```

---

## 🧰 Tech Stack

**TypeScript · Vite · HTML Canvas** — no runtime frameworks, no UI libraries. Fonts (Geist Mono, Montserrat) load from Google Fonts for the stage chrome only.

<div align="center">

```text
          ~   ~   ~        : ; t % S X 8 # @        ~   ~   ~
```

**MIT License** — see [LICENSE](LICENSE) · Inspired by [stackedlol/ascii-sharks](https://github.com/stackedlol/ascii-sharks)

</div>
