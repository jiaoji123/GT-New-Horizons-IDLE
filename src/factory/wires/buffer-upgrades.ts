import type { IndexedResource } from "../../items/types";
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
export const bufferCapacity = (resource?: IndexedResource, unlimited = false) => unlimited ? Infinity : 64 * 2 ** chestLevel(resource);
export const validBufferUpgrade = (value: unknown) => {
  if (value === undefined) return true;
  if (!value || typeof value !== "object") return false;
  return chestLevel((value as { resource?: IndexedResource }).resource) > 0;
};

type BufferStorage = { count: number; upgrade?: { resource: IndexedResource }; debugUnlimited?: boolean; voidOverflow?: boolean };

export function bufferInputRoom(data: BufferStorage) {
  return data.voidOverflow ? Infinity :
    Math.max(0, bufferCapacity(data.upgrade?.resource, data.debugUnlimited) - data.count);
}

export function bufferCountAfterDeposit(data: BufferStorage, amount: number) {
  if (data.debugUnlimited) return data.count;
  return data.count + Math.min(amount, Math.max(0, bufferCapacity(data.upgrade?.resource) - data.count));
}
