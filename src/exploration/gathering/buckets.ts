import type { Stack } from "../../inventory/model";

const CLAY_BUCKET = "iguanatweakstconstruct:claybucketfired";
const CLAY_WATER = {
  kind: "item", id: "iguanatweakstconstruct:claybucketwater", recipeCount: 0,
  translatedName: "水黏土桶",
  iconPath: "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/water_clay_bucket-0f84aea9979e.png",
};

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
