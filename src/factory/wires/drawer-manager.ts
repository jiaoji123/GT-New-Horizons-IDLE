import { fluidInContainer, transferFluidContainer } from "../../inventory/fluid-containers";
import { putInto } from "../containers/chests/chest-transfer";
import { sameItem, type Inventory } from "../../inventory/model";
import { bufferCapacity } from "./buffer-upgrades";
import { tankCapacity, tankLevel, tankUpgrade } from "../containers/fluids/tank-upgrades";
import type { BoardNode } from "../board/node-types";
import { isSmelteryDrawerKey } from "../smeltery/ports";

export const DRAWER_MANAGER_ITEM = "storagedrawers:controller";
export type ManagedDrawer = Extract<BoardNode, { type: "buffer" | "tank" }>;

export function managedDrawer(node: BoardNode): node is ManagedDrawer {
  return (node.type === "buffer" || node.type === "tank") && !isSmelteryDrawerKey(node.data.resource.id);
}

export function isDrawerManager(node: BoardNode): node is Extract<BoardNode, { type: "machine" }> {
  return node.type === "machine" && node.data.machineItemId === DRAWER_MANAGER_ITEM;
}

export function managerLinks(manager: Extract<BoardNode, { type: "machine" }>, drawer: ManagedDrawer) {
  return manager.board === drawer.board && !manager.data.drawerExclusions?.includes(drawer.id);
}

type ManagedTank = Extract<ManagedDrawer, { type: "tank" }>;

export function managedTankSlots(data: ManagedTank["data"]) {
  return data.upgradeSlots ?? [data.upgrade?.resource ?? null, null, null, null, null];
}

function bestTank(slots: ReturnType<typeof managedTankSlots>) {
  return slots.reduce<NonNullable<ManagedTank["data"]["upgrade"]>["resource"] | undefined>((best, item) =>
    item && tankLevel(item) > tankLevel(best) ? item : best, undefined);
}

export function managedTankSlotLocked(data: ManagedTank["data"], index: number) {
  const slots = managedTankSlots(data);
  return !!slots[index] && !data.debugUnlimited && data.count > tankCapacity(bestTank(slots.filter((_, i) => i !== index)));
}

export function changeManagedTankUpgrade(node: ManagedTank, inventory: Inventory, index = 0, shift = false) {
  if (!Number.isInteger(index) || index < 0 || index >= 5) return;
  const slots = managedTankSlots(node.data).slice();
  const { held } = inventory;
  const installed = slots[index];
  let next: Inventory;
  if (installed) {
    if ((!shift && held) || managedTankSlotLocked(node.data, index)) return;
    const stack = { resource: installed, count: 1 };
    if (shift) {
      const result = putInto(inventory.slots, stack);
      if (result.rest) return;
      next = { ...inventory, slots: result.slots };
    } else next = { ...inventory, held: stack };
    slots[index] = null;
  } else {
    if (!held || !tankUpgrade(held.resource)) return;
    slots[index] = held.resource;
    next = { ...inventory, held: held.count > 1 ? { ...held, count: held.count - 1 } : null };
  }
  const best = bestTank(slots);
  return { node: { ...node, data: { ...node.data, upgradeSlots: slots, upgrade: best ? { resource: best } : undefined } },
    inventory: next };
}

export const managedResourceKey = (resource: ManagedDrawer["data"]["resource"]) =>
  JSON.stringify([resource.kind, resource.id, resource.nbt ?? null]);

function managedRoom(drawer: ManagedDrawer) {
  const capacity = drawer.type === "buffer" ? bufferCapacity(drawer.data) :
    tankCapacity(drawer.data.upgrade?.resource, drawer.data.debugUnlimited);
  return Math.max(0, capacity - drawer.data.count);
}

function storeManagedStock(drawers: readonly ManagedDrawer[], inventory: Inventory) {
  const first = drawers[0], held = inventory.held;
  if (!first || !held) return;
  const { resource } = first.data;
  const room = drawers.reduce((sum, drawer) => sum + managedRoom(drawer), 0);
  if (!room) return;
  let moved: number;
  let next: Inventory;
  if (first.type === "tank") {
    const transfer = transferFluidContainer(inventory, "inputs", resource, 0, Math.min(room, Number.MAX_SAFE_INTEGER));
    if (!transfer) return;
    moved = transfer.volume;
    next = transfer.inventory;
  } else {
    if (!sameItem(held, { resource, count: 1 })) return;
    moved = Math.min(held.count, room);
    next = { ...inventory, held: moved < held.count ? { ...held, count: held.count - moved } : null };
  }
  const updates = new Map<string, BoardNode>();
  for (const drawer of drawers) {
    if (!moved || drawer.data.debugUnlimited) break;
    const amount = Math.min(moved, managedRoom(drawer));
    if (amount) updates.set(drawer.id, { ...drawer, data: { ...drawer.data, count: drawer.data.count + amount } } as ManagedDrawer);
    moved -= amount;
  }
  return { inventory: next, updates };
}

export function transferManagedStock(drawers: readonly ManagedDrawer[], inventory: Inventory, shift = false, right = false) {
  const first = drawers[0];
  if (!first) return;
  const { resource } = first.data;
  const held = inventory.held;
  if (held && !right && (first.type === "buffer" || fluidInContainer(held.resource))) {
    return storeManagedStock(drawers, inventory);
  }
  const total = drawers.reduce((sum, node) => sum + (node.data.debugUnlimited ? Infinity : node.data.count), 0);
  let taken: number;
  let next: Inventory;
  if (first.type === "tank") {
    const available = Math.min(total, Number.MAX_SAFE_INTEGER);
    const result = transferFluidContainer(inventory, "outputs", resource, available, 0);
    if (!result) return;
    taken = available - result.volume;
    next = result.inventory;
  } else {
    if (inventory.held || total < 1) return;
    taken = Math.min(total, 64);
    const stack = { resource, count: taken };
    if (shift) {
      const inserted = putInto(inventory.slots, stack);
      taken -= inserted.rest?.count ?? 0;
      if (!taken) return;
      next = { ...inventory, slots: inserted.slots };
    } else next = { ...inventory, held: stack };
  }
  const updates = new Map<string, BoardNode>();
  for (const drawer of drawers) {
    if (!taken || drawer.data.debugUnlimited) break;
    const amount = Math.min(taken, drawer.data.count);
    if (amount) updates.set(drawer.id, { ...drawer, data: { ...drawer.data, count: drawer.data.count - amount } } as ManagedDrawer);
    taken -= amount;
  }
  return { inventory: next, updates };
}
