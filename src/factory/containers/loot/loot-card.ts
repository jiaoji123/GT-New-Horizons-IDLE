import type { Node, XYPosition } from "@xyflow/react";
import type { Inventory, Stack } from "../../../inventory/model";
import { insertStack } from "../../../recipes/crafting/craft";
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
  if (node.data.expiresAt <= Date.now() || inventory.held) return;
  const next = { ...inventory, slots: inventory.slots.slice() };
  for (const prize of node.data.prizes)
    if (!insertStack(next, { ...prize.resource, amount: prize.count })) return;
  return { prizes: [], inventory: next };
}

export function validLootPrizes(prizes: unknown): prizes is Stack[] {
  return Array.isArray(prizes) && prizes.length > 0 && prizes.length <= 4096 &&
    prizes.every((stack) => stack?.resource?.kind === "item" &&
      typeof stack.resource.id === "string" && Number.isInteger(stack.count) &&
      stack.count > 0 && stack.count <= 64 &&
      (stack.resource.nbt === undefined ||
        (typeof stack.resource.nbt === "string" && stack.resource.nbt.length <= 65536)));
}
