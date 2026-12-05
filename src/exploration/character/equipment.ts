import { putInto } from "../../factory/containers/chests/chest-transfer";
import type { Inventory } from "../../inventory/model";
import { fitsEquipmentSlot, newExpedition, toolSlots, type EquipmentSlot } from "../world/world";

export type EquipmentSource = number | "hand" | "unload";
const equipmentSlots = new Set<EquipmentSlot>([...toolSlots, "helm", "body", "legs", "boots", "weapon", "offhand",
  "amulet", "ringLeft", "ringRight", "belt"]);

export function changeEquipment(bag: Inventory, slot: EquipmentSlot, source: EquipmentSource):
  Inventory | { error: string } | undefined {
  if (!equipmentSlots.has(slot) || (source !== "hand" && source !== "unload" &&
    (!Number.isInteger(source) || source < 0 || source >= bag.slots.length))) return;
  const current = bag.expedition;
  const index = typeof source === "number" ? source : undefined;
  const from = index !== undefined ? bag.slots[index] : source === "hand" ? bag.held : null;
  if (index !== undefined && !from) return;
  if (from && !fitsEquipmentSlot(slot, from)) return { error: "这件物品不能放在该装备槽。" };

  const old = current?.gear[slot];
  if (!from && !old) return;
  const slots = bag.slots.slice();
  const remainder = from && from.count > 1 ? { ...from, count: from.count - 1 } : null;
  if (index !== undefined) slots[index] = remainder;
  const swapInHand = source === "hand" && !remainder;
  const returned = old && !swapInHand ? putInto(slots, old) : { slots, rest: null };
  if (returned.rest) return { error: "背包已满" };

  const gear = { ...current?.gear };
  if (from) gear[slot] = { ...from, count: 1 };
  else delete gear[slot];
  const held = source === "hand" ? swapInHand ? old ?? null : remainder : bag.held;
  const expedition = current ?? newExpedition(crypto.getRandomValues(new Uint32Array(1))[0]);
  return { ...bag, slots: returned.slots, held, expedition: { ...expedition, gear } };
}
