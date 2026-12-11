import type { Inventory } from "../../inventory/model";
import { newExpedition } from "../../exploration/world/world";
import type { MachineNode } from "./MachineCard";

export const NETHER_PORTAL_ITEM = "minecraft:obsidian";
export const portalMaterials = [
  { id: NETHER_PORTAL_ITEM, name: "黑曜石", count: 9 },
  { id: "minecraft:flint_and_steel", name: "打火石", count: 1 },
] as const;

/** Older normalized saves dropped netherPortal but retained machineItemId and
 * actual construction payments. Obsidian machine cards are exclusively portals.
 * The permanent world unlock is not evidence that this individual card was built. */
export function restoreNetherPortal(node: MachineNode): MachineNode {
  if (node.data.machineItemId !== NETHER_PORTAL_ITEM || node.data.netherPortal !== undefined) return node;
  const built = portalMaterials.every(({ id, count }) => (node.data.paidParts?.[id] ?? 0) >= count);
  return { ...node, data: { ...node.data, netherPortal: built ? "built" : "pending" } };
}

export function buildNetherPortal(node: MachineNode, inventory: Inventory) {
  if (node.data.netherPortal !== "pending") return "下界传送门已成型";
  const slots = inventory.slots.slice();
  for (const material of portalMaterials) {
    let left: number = material.count;
    for (let i = 0; i < slots.length && left > 0; i++) {
      const stack = slots[i];
      if (stack?.resource.id !== material.id) continue;
      const used = Math.min(stack.count, left);
      slots[i] = stack.count > used ? { ...stack, count: stack.count - used } : null;
      left -= used;
    }
    if (left) return "背包缺少 " + material.name + " ×" + left;
  }
  const paidParts = Object.fromEntries(portalMaterials.map(({ id, count }) => [id, count]));
  const expedition = inventory.expedition ?? newExpedition(Math.floor(Math.random() * 0x100000000));
  return { node: { ...node, data: { ...node.data, netherPortal: "built" as const, paidParts } },
    complete: true, inventory: { ...inventory, slots, expedition: { ...expedition, netherUnlocked: true as const } } };
}
