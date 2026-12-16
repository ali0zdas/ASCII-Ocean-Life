import { CREATURE_KINDS, CREATURE_META, type CreatureKind, type CreatureSpec } from "../src";

const ALIASES: Record<string, CreatureKind> = {
  whale: "whale_shark",
  whaleshark: "whale_shark",
  whale_shark: "whale_shark",
  manta: "manta_ray",
  manta_ray: "manta_ray",
  eagle: "eagle_ray",
  eagle_ray: "eagle_ray",
  spotted_eagle_ray: "eagle_ray",
  ribbontail: "ribbontail_ray",
  ribbontail_ray: "ribbontail_ray",
  bluespotted: "ribbontail_ray",
  honeycomb: "honeycomb_ray",
  honeycomb_ray: "honeycomb_ray",
  whipray: "honeycomb_ray",
  turtle: "leatherback",
  leatherback: "leatherback",
  jelly: "jellyfish",
  jellyfish: "jellyfish",
  octopus: "octopus",
  orca: "orca",
  killer_whale: "orca",
  // Upstream stackedlol/ascii-sharks roster (ids verbatim in src/sharks.ts).
  // Note: "whale" above stays whale_shark for backward compatibility; the
  // upstream whale-shark drawing is reachable as "original_whale".
  classic: "classic",
  hammerhead: "hammerhead",
  greathammer: "greathammer",
  great_hammerhead: "greathammer",
  tiger: "tiger",
  zebra: "zebra",
  mako: "mako",
  original_whale: "whale",
  upstream_whale: "whale",
};

const params = () => new URLSearchParams(location.search);

export const flag = (name: string) => {
  const v = params().get(name);
  return v !== null && v !== "0" && v !== "false";
};

export const queryParam = (name: string) => params().get(name);

export function creaturesFromQuery(): CreatureSpec[] | undefined {
  const p = params();
  if (p.has("all")) {
    return CREATURE_KINDS.map((kind, i) => ({
      kind,
      size: Math.max(0.72, CREATURE_META[kind].defaultSize * (0.92 - i * 0.02)),
    }));
  }
  const raw = p.get("creatures") ?? p.get("sharks");
  if (!raw) return undefined;
  const resolved = raw
    .split(",")
    .map((token) => ALIASES[token.trim().toLowerCase()])
    .filter((k): k is CreatureKind => Boolean(k));
  if (!resolved.length) return undefined;
  if (resolved.length === 1) {
    const k = resolved[0];
    return [{ kind: k, size: k === "whale_shark" ? 1.72 : Math.min(1.44, CREATURE_META[k].defaultSize * 1.24) }];
  }
  return resolved.map((kind, i) => ({
    kind,
    size: Math.max(0.72, CREATURE_META[kind].defaultSize * (1 - i * 0.05)),
  }));
}
