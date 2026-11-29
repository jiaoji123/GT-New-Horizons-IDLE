import { clickSlot, distribute, gather, sameItem, type Inventory, type Stack } from "../../../inventory/model";

export function gestureChestSlots(slots: Inventory["slots"], inventory: Inventory, indices: number[], right: boolean, collect: boolean, accepts?: (stack: Stack) => boolean) {
  if (!collect && inventory.held && accepts && !accepts(inventory.held)) return { slots, inventory };
  if (!indices.length || indices.length > slots.length || new Set(indices).size !== indices.length ||
    indices.some((index) => !Number.isInteger(index) || index < 0 || index >= slots.length))
    return { slots, inventory };
  const chest = { ...inventory, slots };
  const next = collect ? gather(chest.held ? chest : clickSlot(chest, indices[0], false)) : distribute(chest, indices, right);
  return { slots: next.slots, inventory: { ...inventory, held: next.held } };
}

export function putInto(slots: (Stack | null)[], stack: Stack) {
  const next = slots.slice();
  let amount = stack.count;
  for (let i = 0; i < next.length && amount > 0; i++) {
    const slot = next[i];
    if (!slot || !sameItem(slot, stack) || slot.count >= 64) continue;
    const moved = Math.min(amount, 64 - slot.count);
    next[i] = { ...slot, count: slot.count + moved };
    amount -= moved;
  }
  for (let i = 0; i < next.length && amount > 0; i++) {
    if (next[i]) continue;
    const moved = Math.min(amount, 64);
    next[i] = { ...stack, count: moved };
    amount -= moved;
  }
  return { slots: amount === stack.count ? slots : next, rest: amount ? { ...stack, count: amount } : null };
}

export function transferChestSlot(slots: (Stack | null)[], inventory: Inventory,
  area: "chest" | "bag", index: number, right: boolean, shift: boolean, accepts?: (stack: Stack) => boolean) {
  const chest = area === "chest";
  const source = chest ? slots : inventory.slots;
  if (!Number.isInteger(index) || index < 0 || index >= source.length) return { slots, inventory };
  const stack = source[index];
  if (!shift) {
    const held = inventory.held;
    if (chest && held && accepts && !accepts(held)) return { slots, inventory };
    if (held && stack && (sameItem(held, stack) ? stack.count >= 64 : right)) return { slots, inventory };
    if (!chest) return { slots, inventory: clickSlot(inventory, index, right) };
    const next = clickSlot({ ...inventory, slots }, index, right);
    return { slots: next.slots, inventory: { ...inventory, held: next.held } };
  }
  if (!stack || (!chest && accepts && !accepts(stack))) return { slots, inventory };
  const target = putInto(chest ? inventory.slots : slots, stack);
  if (target.rest?.count === stack.count) return { slots, inventory };
  const remaining = source.slice();
  remaining[index] = target.rest;
  return { slots: chest ? remaining : target.slots, inventory: { ...inventory, slots: chest ? target.slots : remaining } };
}

export function settleChestHand(slots: (Stack | null)[], inventory: Inventory, accepts?: (stack: Stack) => boolean) {
  if (!inventory.held) return { slots, inventory };
  const bag = putInto(inventory.slots, inventory.held);
  const chest = bag.rest && (!accepts || accepts(bag.rest)) ? putInto(slots, bag.rest) : { slots, rest: bag.rest };
  return { slots: chest.slots, inventory: { ...inventory, slots: bag.slots, held: chest.rest } };
}
