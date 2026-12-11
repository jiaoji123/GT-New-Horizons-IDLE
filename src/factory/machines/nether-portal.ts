import { putInto } from "../containers/chests/chest-transfer";
import type { Inventory } from "../../inventory/model";
import { newExpedition } from "../../exploration/world/world";
import type { MachineNode } from "./MachineCard";

export const NETHER_PORTAL_ITEM = "minecraft:obsidian";
export const TWILIGHT_PORTAL_ITEM = "dreamcraft:twilightcrystal";
export const isPortalItem = (id?: string) => id === NETHER_PORTAL_ITEM || id === TWILIGHT_PORTAL_ITEM;
export const portalTitle = (id?: string) => id === TWILIGHT_PORTAL_ITEM ? "暮色森林传送门" : "下界传送门";
export const twilightMaterials = [
  { id: "minecraft:water_bucket", name: "水桶（返还空桶）", count: 4, alternatives: ["minecraft:water_bucket", "iguanatweakstconstruct:claybucketwater"] },
  { id: "minecraft:grass", name: "草方块或泥土", count: 8, alternatives: ["minecraft:grass", "minecraft:dirt"] },
  { id: "minecraft:yellow_flower", name: "花草或树苗", count: 8, alternatives: ["minecraft:yellow_flower", "minecraft:red_flower", "minecraft:tallgrass", "minecraft:sapling", "minecraft:brown_mushroom", "minecraft:red_mushroom", "minecraft:double_plant", "minecraft:leaves", "minecraft:leaves2", "minecraft:vine"] },
];
export const portalMaterials = [
  { id: NETHER_PORTAL_ITEM, name: "黑曜石", count: 9 },
  { id: "minecraft:flint_and_steel", name: "打火石", count: 1 },
] as const;

/** Older normalized saves dropped netherPortal but retained machineItemId and
 * actual construction payments. Obsidian machine cards are exclusively portals.
 * The permanent world unlock is not evidence that this individual card was built. */
export function restoreNetherPortal(node: MachineNode): MachineNode {
  if (!isPortalItem(node.data.machineItemId) || node.data.netherPortal !== undefined) return node;
  const built = node.data.machineItemId === TWILIGHT_PORTAL_ITEM ? !!node.data.paidParts : portalMaterials.every(({ id, count }) => (node.data.paidParts?.[id] ?? 0) >= count);
  return { ...node, data: { ...node.data, netherPortal: built ? "built" : "pending" } };
}

export function buildNetherPortal(node: MachineNode, inventory: Inventory) {
  if (node.data.netherPortal !== "pending") return portalTitle(node.data.machineItemId) + "已成型";
  let slots = inventory.slots.slice();
  const twilight = node.data.machineItemId === TWILIGHT_PORTAL_ITEM;
  const materials = twilight ? twilightMaterials : portalMaterials;
  const paidParts: Record<string,number> = {};
  const emptyBuckets: Record<string,number> = {};
  for (const material of materials) {
    let left: number = material.count;
    for (let i = 0; i < slots.length && left > 0; i++) {
      const stack = slots[i];
      if (!stack || ("alternatives" in material ? !material.alternatives.includes(stack.resource.id.split("@")[0]) : stack.resource.id !== material.id)) continue;
      const used = Math.min(stack.count, left);
      slots[i] = stack.count > used ? { ...stack, count: stack.count - used } : null;
      left -= used;
      const empty = stack.resource.id === "minecraft:water_bucket" ? "minecraft:bucket" :
        stack.resource.id === "iguanatweakstconstruct:claybucketwater" ? "iguanatweakstconstruct:claybucketfired" : undefined;
      if (empty) emptyBuckets[empty] = (emptyBuckets[empty] ?? 0) + used;
      else paidParts[stack.resource.id] = (paidParts[stack.resource.id] ?? 0) + used;
    }
    if (left) return "背包缺少 " + material.name + " ×" + left;
  }
  for (const [id,count] of Object.entries(emptyBuckets)) {
    const returned = putInto(slots, { resource: { kind: "item", id, recipeCount: 0 }, count });
    if (returned.rest) return "背包空间不足，无法返还空桶";
    slots = returned.slots;
  }
  const expedition = inventory.expedition ?? newExpedition(Math.floor(Math.random() * 0x100000000));
  return { node: { ...node, data: { ...node.data, netherPortal: "built" as const, paidParts } },
    complete: true, inventory: { ...inventory, slots, expedition: { ...expedition, ...(twilight ? { twilightUnlocked: true as const } : { netherUnlocked: true as const }) } } };
}
