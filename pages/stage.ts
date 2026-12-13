import { OceanEngine, type Theme } from "../src";
import { creaturesFromQuery, flag } from "./query";

export function mountStage(theme: Theme) {
  const canvas = document.querySelector<HTMLCanvasElement>("canvas")!;
  new OceanEngine(canvas, creaturesFromQuery(), {
    theme,
    still: flag("still"),
    contain: flag("contain"),
    fish: flag("nofish") ? 0 : undefined,
  });
}
