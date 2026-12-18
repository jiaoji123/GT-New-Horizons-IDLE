import type { IndexedResource } from "../../items/types";
import type { Inventory } from "../../inventory/model";
import type { BufferNode } from "./BufferCard";
import { insertStack } from "../../recipes/crafting/craft";
const CHEST_LEVELS: Record<string, number> = {
  "minecraft:chest": 1,
  "ironchest:blockironchest@3": 2,
  "ironchest:blockironchest": 3,
  "ironchest:blockironchest@4": 4,
  "ironchest:blockironchest@1": 5,
  "ironchest:blockironchest@2": 6,
  "ironchest:blockironchest@5": 7,
  "ironchest:blockironchest@6": 8,
  "ironchest:blockironchest@9": 9,
  "gregtech:gt.blockmachines@135": 10,
  "gregtech:gt.blockmachines@136": 11,
  "gregtech:gt.blockmachines@137": 12,
  "gregtech:gt.blockmachines@138": 13,
  "gregtech:gt.blockmachines@139": 14,
  "gregtech:gt.blockmachines@125": 15,
  "gregtech:gt.blockmachines@126": 16,
  "gregtech:gt.blockmachines@127": 17,
  "gregtech:gt.blockmachines@128": 18,
  "gregtech:gt.blockmachines@129": 19,
};
export function chestLevel(resource: IndexedResource | undefined) {
  return resource?.kind === "item" && Object.hasOwn(CHEST_LEVELS, resource.id)
    ? CHEST_LEVELS[resource.id]
    : 0;
}
// Capacity is this game's tier curve; item identity, not translated names, controls upgrades.
const VOID = "storagedrawers:upgradevoid";
const PACKED = "fzgtnh:drawer:";
export const isDrawerItem = (id: string) => /^storagedrawers\w*:(?:fulldrawers1[a-z]?|fullcustom1)(?:@\d+)?$/i.test(id);
export function drawerMultiplier(id: string) {
  const tier = /^storagedrawers:upgrade@([2-8])$/.exec(id);
  return tier ? 2 ** (Number(tier[1]) - 1) : 0;
}
export const isDrawerUpgrade = (id: string) => id === VOID || drawerMultiplier(id) > 0;
export const bufferCapacity = (data: BufferStorage) => data.debugUnlimited ? Infinity : data.upgrade
  ? 64 * 2 ** chestLevel(data.upgrade.resource)
  : 4096 * (data.drawerUpgrades?.reduce((sum, item) => sum + (item ? drawerMultiplier(item.id) : 0), 0) || 1);
export const validBufferUpgrade = (value: unknown) => {
  if (value === undefined) return true;
  if (!value || typeof value !== "object") return false;
  return chestLevel((value as { resource?: IndexedResource }).resource) > 0;
};

type BufferStorage = Pick<BufferNode["data"], "count" | "upgrade" | "debugUnlimited" | "drawerUpgrades">;
export const bufferVoids = (data: BufferStorage) => data.drawerUpgrades?.some(item => item?.id === VOID) === true;

export function bufferInputRoom(data: BufferStorage) {
  return bufferVoids(data) ? Infinity : Math.max(0, bufferCapacity(data) - data.count);
}

export function bufferCountAfterDeposit(data: BufferStorage, amount: number) {
  if (data.debugUnlimited) return data.count;
  return data.count + Math.min(amount, Math.max(0, bufferCapacity(data) - data.count));
}

export function changeDrawerUpgrade(data: BufferNode["data"], inventory: Inventory, shift = false, remove?: number, install?: number) {
  const upgrades = Array.from({ length: 5 }, (_, index) => data.drawerUpgrades?.[index] ?? null);
  const nextInventory = { ...inventory, slots: inventory.slots.slice() };
  const patch: Partial<BufferNode["data"]> = { drawerUpgrades: upgrades };
  if (remove !== undefined) {
    if (!Number.isInteger(remove) || remove < 0 || remove >= upgrades.length) return;
    const item = upgrades[remove];
    if (!item) return;
    if (drawerUpgradeLocked(data, remove)) return "请先取出超出新容量的物品";
    if (shift) {
      if (!insertStack(nextInventory, { ...item, amount: 1 })) return "背包空间不足";
    } else {
      if (inventory.held) return "请先放下手持物品";
      nextInventory.held = { resource: item, count: 1 };
    }
    upgrades[remove] = null;
  } else {
    const held = inventory.held;
    if (!held || !isDrawerUpgrade(held.resource.id)) return;
    const isVoid = held.resource.id === VOID;
    if (isVoid && bufferVoids(data)) return "已经安装虚空升级";
    const free = upgrades.flatMap((item, index) => item ? [] : [index]);
    if (install !== undefined && !free.includes(install)) return "这个升级槽已被占用";
    if (!free.length) return "升级槽已满";
    const count = install === undefined && shift && !isVoid ? free.length : 1;
    if (held.count < count) return "手持升级件数量不足";
    if (!isVoid && data.upgrade) {
      if (!insertStack(nextInventory, { ...data.upgrade.resource, amount: 1 })) return "背包空间不足，无法退回旧箱子";
      patch.upgrade = undefined;
    }
    for (const index of install === undefined ? free.slice(0, count) : [install]) upgrades[index] = held.resource;
    nextInventory.held = held.count === count ? null : { ...held, count: held.count - count };
  }
  if (data.count > bufferCapacity({ ...data, ...patch })) return "请先取出超出新容量的物品";
  return { patch, inventory: nextInventory };
}

export function unpackDrawer(item: IndexedResource): BufferNode["data"] | undefined {
  if (!isDrawerItem(item.id)) return;
  const drawerItem = { ...item, nbt: undefined };
  const base = { title: "空物品抽屉", count: 0, drawerItem,
    resource: { kind: "item", id: "auto-drawer-in-item", amount: 1, recipeCount: 0 } };
  if (!item.nbt?.startsWith(PACKED)) return base;
  try {
    const data = JSON.parse(item.nbt.slice(PACKED.length)) as BufferNode["data"];
    if (data.resource?.kind !== "item" || typeof data.resource.id !== "string" ||
      !Number.isSafeInteger(data.count) || data.count < 0 || !validBufferUpgrade(data.upgrade) ||
      !validDrawerUpgrades(data.drawerUpgrades) || data.count > bufferCapacity({ ...data, debugUnlimited: false })) return;
    return { ...base, title: typeof data.title === "string" ? data.title : base.title, resource: data.resource,
      count: data.count, drawerUpgrades: data.drawerUpgrades, upgrade: data.upgrade };
  } catch {
    return;
  }
}

export function takeDrawerForPlacement(inventory: Inventory, fromHand = false) {
  const index = fromHand ? -1 : inventory.slots.findIndex(stack => stack && isDrawerItem(stack.resource.id) && !stack.resource.nbt);
  const stack = fromHand ? inventory.held : inventory.slots[index];
  if (!stack) return;
  const data = unpackDrawer(stack.resource);
  if (!data) return;
  const remaining = stack.count > 1 ? { ...stack, count: stack.count - 1 } : null;
  if (fromHand) return { data, inventory: { ...inventory, held: remaining } };
  const slots = inventory.slots.slice();
  slots[index] = remaining;
  return { data, inventory: { ...inventory, slots } };
}

export function validDrawerUpgrades(items: unknown) {
  return items === undefined || Array.isArray(items) && items.length <= 5 &&
    items.every(item => item === null || item?.kind === "item" && typeof item.id === "string" && isDrawerUpgrade(item.id)) &&
    items.filter(item => item?.id === VOID).length <= 1;
}

export function packDrawer(data: BufferNode["data"]): IndexedResource {
  const item = data.drawerItem ?? { id: "storagedrawers:fulldrawers1", kind: "item", recipeCount: 0 };
  if (!data.count && !data.upgrade && !data.drawerUpgrades?.some(Boolean)) return { ...item, nbt: undefined };
  return { ...item, nbt: PACKED + JSON.stringify({
    title: data.title, count: data.count, resource: data.resource, upgrade: data.upgrade, drawerUpgrades: data.drawerUpgrades,
  }) };
}

export function drawerUpgradeLocked(data: BufferNode["data"], index: number) {
  const drawerUpgrades = data.drawerUpgrades?.filter((_, slot) => slot !== index);
  return data.count > bufferCapacity({ ...data, drawerUpgrades });
}
