import type { Stack } from "../../inventory/model";

export function fillExplorationBucket(slots: (Stack | null)[], filled: Stack) {
  // Use up a lone bucket first so its slot can hold the filled bucket.
  let source = slots.findIndex((stack) => stack?.resource.id === "minecraft:bucket" && stack.count === 1);
  if (source < 0) source = slots.findIndex((stack) => stack?.resource.id === "minecraft:bucket");
  if (source < 0) return { error: "背包里没有空桶。" } as const;
  const bucket = slots[source]!;
  const target = bucket.count === 1 ? source : slots.indexOf(null);
  if (target < 0) return { error: "背包没有空格放入装满的桶。" } as const;
  const updated = slots.slice();
  if (source !== target) updated[source] = { ...bucket, count: bucket.count - 1 };
  updated[target] = filled;
  return { slots: updated } as const;
}
