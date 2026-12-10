import { usableHatch } from "./hatch-data";
export const MATERIAL_HATCH_PORT_PREFIX = "special:material-hatch:";

export const sharedHatchLabels = {
  itemInput: "物品输入总线",
  itemOutput: "物品输出总线",
  fluidInput: "流体输入仓",
  fluidOutput: "流体输出仓",
  energy: "能源仓",
};
export type HatchKind = keyof typeof sharedHatchLabels;

export function hatchKind(id: string): HatchKind | undefined {
  const role=usableHatch(id)?.role;
  return role && Object.hasOwn(sharedHatchLabels,role) ? role as HatchKind : undefined;
}
