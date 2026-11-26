import type { Node, XYPosition } from "@xyflow/react";
import type { Inventory, Stack } from "../../../inventory/model";
import { insertStackRemainder } from "../../../recipes/crafting/craft";
import { rollLootBag } from "../../../inventory/loot-bag";

export const LOOT_CARD_LIFETIME_MS = 5 * 60 * 1000;

export type LootNode = Node<{ title: string; prizes: Stack[]; expiresAt: number }, "loot"> & { board?: string };

export function openHeldLootBag(inventory: Inventory, position: XYPosition, board?: string) {
  const held = inventory.held;
  if (!held || held.resource.kind !== "item") return;
  const result = rollLootBag(held.resource, inventory.lootClaims ?? {});
  if (!result?.rewards.length) return;
  const prizes: Stack[] = [];
  for (const reward of result.rewards) {
    // Each occupied reward slot must fit in the player's hand as a single stack.
    for (let left = reward.count; left > 0; left -= 64)
      prizes.push({ ...reward, count: Math.min(left, 64) });
  }
  const node: LootNode = {
    id: crypto.randomUUID(),
    type: "loot",
    position,
    ...(board ? { board } : {}),
    dragHandle: ".card-drag",
    data: { title: "战利品", prizes, expiresAt: Date.now() + LOOT_CARD_LIFETIME_MS },
  };
  return {
    node,
    inventory: { ...inventory, held: held.count > 1 ? { ...held, count: held.count - 1 } : null, lootClaims: result.claims },
  };
}

export function takeLootPrize(node: LootNode, inventory: Inventory, index: number) {
  if (node.data.expiresAt <= Date.now() || inventory.held || !Number.isSafeInteger(index) || index < 0) return;
  const prize = node.data.prizes[index];
  if (!prize) return;
  const prizes = node.data.prizes.filter((_, slot) => slot !== index);
  return { prizes, inventory: { ...inventory, held: prize } };
}

export function takeAllLootPrizes(node: LootNode, inventory: Inventory) {
  const result = takeSelectedLoot([node], inventory);
  if (!result?.received || result.remaining) return;
  return { prizes: [], inventory: result.inventory };
}

export function takeSelectedLoot(nodes: readonly LootNode[], inventory: Inventory) {
  if (inventory.held) return;
  const next = { ...inventory, slots: inventory.slots.slice() };
  const updates = new Map<string, Stack[]>();
  let received = 0;
  let remaining = 0;
  const now = Date.now();
  for (const node of nodes) {
    if (node.data.expiresAt <= now) continue;
    const prizes: Stack[] = [];
    for (const prize of node.data.prizes) {
      const left = insertStackRemainder(next, { ...prize.resource, amount: prize.count });
      received += prize.count - left;
      remaining += left;
      if (left) prizes.push(left === prize.count ? prize : { ...prize, count: left });
    }
    updates.set(node.id, prizes);
  }
  return { inventory: next, updates, received, remaining };
}

export function validLootPrizes(prizes: unknown): prizes is Stack[] {
  return Array.isArray(prizes) && prizes.length > 0 && prizes.length <= 4096 &&
    prizes.every((stack) => stack?.resource?.kind === "item" &&
      typeof stack.resource.id === "string" && Number.isInteger(stack.count) &&
      stack.count > 0 && stack.count <= 64 &&
      (stack.resource.nbt === undefined ||
        (typeof stack.resource.nbt === "string" && stack.resource.nbt.length <= 65536)));
}
