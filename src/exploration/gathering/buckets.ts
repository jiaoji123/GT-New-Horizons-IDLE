import type { Stack } from "../../inventory/model";
import { putInto } from "../../factory/containers/chests/chest-transfer";

const CLAY_BUCKET = "iguanatweakstconstruct:claybucketfired";
const CLAY_WATER = {
  kind: "item", id: "iguanatweakstconstruct:claybucketwater", recipeCount: 0,
  translatedName: "水黏土桶",
  iconPath: "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/water_clay_bucket-0f84aea9979e.png",
};

export function fillExplorationWater(slots: (Stack | null)[], water: Stack["resource"], limit: number) {
  let hasBucket = false;
  let best: { slots: (Stack | null)[]; count: number } | undefined;
  for (const [id, resource] of [["minecraft:bucket", water], [CLAY_BUCKET, CLAY_WATER]] as const) {
    const sources = slots.flatMap((stack, index) => stack?.resource.id === id ? [{ index, stack }] : [])
      .sort((a, b) => a.stack.count - b.stack.count);
    const available = sources.reduce((sum, source) => sum + source.stack.count, 0);
    hasBucket ||= available > 0;
    for (let count = Math.min(64, limit, available); count > (best?.count ?? 0); count--) {
      const emptied = slots.slice();
      let left = count;
      for (const { index, stack } of sources) {
        const used = Math.min(left, stack.count);
        emptied[index] = used === stack.count ? null : { ...stack, count: stack.count - used };
        left -= used;
        if (!left) break;
      }
      const filled = putInto(emptied, { resource, count });
      if (!filled.rest) { best = { slots: filled.slots, count }; break; }
    }
  }
  return best ?? { error: hasBucket ? "背包空间不足。" : "背包里没有空桶。" };
}

export function fillExplorationBucket(slots: (Stack | null)[], filled: Stack) {
  const water = filled.resource.id === "minecraft:water_bucket";
  const isEmptyBucket = (stack: Stack | null) => stack?.resource.kind === "item" &&
    (stack.resource.id === "minecraft:bucket" || (water && stack.resource.id === CLAY_BUCKET));
  // Use up a lone bucket first so its slot can hold the filled bucket.
  let source = slots.findIndex((stack) => isEmptyBucket(stack) && stack?.count === 1);
  if (source < 0) source = slots.findIndex(isEmptyBucket);
  if (source < 0) return { error: "背包里没有空桶。" } as const;
  const bucket = slots[source]!;
  const target = bucket.count === 1 ? source : slots.indexOf(null);
  if (target < 0) return { error: "背包没有空格放入装满的桶。" } as const;
  const updated = slots.slice();
  if (source !== target) updated[source] = { ...bucket, count: bucket.count - 1 };
  updated[target] = bucket.resource.id === CLAY_BUCKET ? { ...filled, resource: CLAY_WATER } : filled;
  return { slots: updated } as const;
}
