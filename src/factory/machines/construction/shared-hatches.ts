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
  const meta = Number(/^gregtech:gt\.blockmachines@(\d+)$/.exec(id)?.[1]);
  if (meta >= 40 && meta < 50 || meta >= 11300 && meta <= 11303) return "energy";
  if (meta >= 50 && meta < 60 || [12097, 12098, 12099, 12100, 12102].includes(meta)) return "fluidInput";
  if (meta >= 60 && meta < 70 || [12103, 12104, 12105, 12106, 12108].includes(meta)) return "fluidOutput";
  if (meta >= 70 && meta < 80) return "itemInput";
  if (meta >= 80 && meta < 90) return "itemOutput";
}
