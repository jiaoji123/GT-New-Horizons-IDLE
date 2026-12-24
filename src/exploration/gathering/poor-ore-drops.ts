import { loadItemResource } from "../../factory/machines/useMachinePicture";
import type { Stack } from "../../inventory/model";
import spaceOres from "../world/space-ores.json";
import poorOreData from "../world/poor-ore-drops.json";
import { isSpaceDimension, randomAt, type Chunk, type Dimension } from "../world/world";

const profiles = poorOreData as Readonly<Record<string, { count: number; items: readonly (readonly (string | number)[])[] } | undefined>>;
const stoneDust = ["gregtech:gt.metaitem.01@2299", "gregtech:gt.metaitem.01@3299"];
const netherDust = ["gregtech:gt.metaitem.01@2807", "gregtech:gt.metaitem.01@3807"];

export async function loadPoorOreDrops(id: string, dimension: Dimension | undefined) {
  const spaceRule = isSpaceDimension(dimension)
    ? spaceOres.smallOres.find((row) => row.ore.id === id && row.dimensions.includes(dimension)) : undefined;
  const profile = profiles[id] ?? (isSpaceDimension(dimension)
    ? { count: 1, items: (spaceRule?.drops.length ? spaceRule.drops : [id]).map((item) => [item, 1] as const) }
    : undefined);
  if (!profile) throw new Error("贫瘠矿缺少掉落数据");
  const [items, dust] = await Promise.all([
    Promise.all(profile.items.map(async ([itemId, weight]) => ({ resource: await loadItemResource(String(itemId)), weight: Number(weight) }))),
    Promise.all((dimension === "nether" ? netherDust : stoneDust).map(loadItemResource)),
  ]);
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  const salt = [...id].reduce((value, char) => (Math.imul(value, 31) + char.charCodeAt(0)) | 0, 0);
  return (seed: number, chunk: Chunk, mined: number): Stack[] => {
    const roll = (index: number) => randomAt(seed, chunk.x, chunk.z, salt + mined * (profile.count + 2) + index);
    const drops: Stack[] = [];
    for (let i = 0; i < profile.count; i++) {
      let point = roll(i) * total;
      const item = items.find(({ weight }) => (point -= weight) < 0)!;
      drops.push({ resource: item.resource, count: 1 });
    }
    if (roll(profile.count) < 1 / 3) {
      drops.push({ resource: dust[roll(profile.count + 1) < 1 / 3 ? 0 : 1], count: 1 });
    }
    return drops;
  };
}
