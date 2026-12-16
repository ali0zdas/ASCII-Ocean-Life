export { OceanEngine, type OceanOptions } from "./engine";
export { AsciiRenderer, paintGrid, type Stage, type Theme } from "./renderer";
export { World, DEFAULT_CREATURES, SPINE_NODES, type Creature, type CreatureSpec } from "./world";
export {
  CREATURE_KINDS,
  CREATURE_META,
  type CreatureKind,
  type CreatureMeta,
  type LocomotionMode,
} from "./creatures";
export {
  UPSTREAM_ALL_SHARKS,
  UPSTREAM_SHARK_KINDS,
  UPSTREAM_SHARK_SHAPES,
  isUpstreamSharkKind,
  sampleUpstreamShark,
  type SampleSharkInput,
  type SampleSharkOutput,
  type UpstreamSharkKind,
  type UpstreamSharkShape,
} from "./sharks";
export { Life, GLIDER, LWSS, flipH, flipV, type Pattern } from "./life";
