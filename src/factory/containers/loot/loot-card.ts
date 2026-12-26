import { acceptsPattern } from "../../../recipes/tinkers/pattern-chest";
import type { BoardNode } from "../../board/node-types";
import { chestById } from "../chests/chests";
import { putInto } from "../chests/chest-transfer";
import type { Node, XYPosition } from "@xyflow/react";
import { transferFluidContainer } from "../../../inventory/fluid-containers";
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
  if (node.data.expiresAt <= Date.now() || !Number.isSafeInteger(index) || index < 0) return;
  const prize = node.data.prizes[index];
  if (!prize) return;
  if (prize.resource.kind === "fluid") {
    const transfer = transferFluidContainer(inventory, "outputs", prize.resource, prize.count, prize.count);
    if (!transfer) return;
    const prizes = node.data.prizes.flatMap((stack, slot) => slot !== index ? [stack] :
      transfer.volume > 0 ? [{ ...prize, count: transfer.volume }] : []);
    return { prizes, inventory: transfer.inventory };
  }
  if (inventory.held) return;
  const prizes = node.data.prizes.filter((_, slot) => slot !== index);
  return { prizes, inventory: { ...inventory, held: prize } };
}

export function takeAllLootPrizes(node: LootNode, inventory: Inventory) {
  const result = takeSelectedLoot([node], inventory);
  if (!result?.received || (result.remaining && !node.data.prizes.some((prize) => prize.resource.kind === "fluid"))) return;
  return { prizes: result.updates.get(node.id) ?? node.data.prizes, inventory: result.inventory };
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
      if (prize.resource.kind === "fluid") { prizes.push(prize); remaining += prize.count; continue; }
      const left = insertStackRemainder(next, { ...prize.resource, amount: prize.count });
      received += prize.count - left;
      remaining += left;
      if (left) prizes.push(left === prize.count ? prize : { ...prize, count: left });
    }
    updates.set(node.id, prizes);
  }
  return { inventory: next, updates, received, remaining };
}

export function transferLootIntoChest(nodes: BoardNode[], lootId: string, chestId: string) {
  const loot = nodes.find((node) => node.id === lootId);
  const chest = nodes.find((node) => node.id === chestId);
  if (loot?.type !== "loot" || chest?.type !== "chest" ||
      (loot.board ?? "main") !== (chest.board ?? "main") || loot.data.expiresAt <= Date.now()) return nodes;
  const patternOnly = chestById(chest.data.chestId).patternOnly;
  let slots = chest.data.slots;
  const prizes: Stack[] = [];
  for (const prize of loot.data.prizes) {
    if (prize.resource.kind !== "item" || (patternOnly && !acceptsPattern(prize))) {
      prizes.push(prize);
      continue;
    }
    const result = putInto(slots, prize);
    slots = result.slots;
    if (result.rest) prizes.push(result.rest);
  }
  if (slots === chest.data.slots) return nodes;
  return nodes.flatMap<BoardNode>((node) => {
    if (node === chest) return [{ ...chest, data: { ...chest.data, slots } }];
    if (node === loot) return prizes.length ? [{ ...loot, data: { ...loot.data, prizes } }] : [];
    return [node];
  });
}

export function validLootPrizes(prizes: unknown): prizes is Stack[] {
  return Array.isArray(prizes) && prizes.length > 0 && prizes.length <= 4096 &&
    prizes.every((stack) => (stack?.resource?.kind === "item" || stack?.resource?.kind === "fluid") &&
      typeof stack.resource.id === "string" && Number.isFinite(stack.count) && stack.count > 0 &&
      (stack.resource.kind === "fluid" || (Number.isInteger(stack.count) && stack.count <= 64)) &&
      (stack.resource.nbt === undefined ||
        (typeof stack.resource.nbt === "string" && stack.resource.nbt.length <= 65536)));
}
