import { validVendingWallet, type Wallet } from "../factory/machines/vending/vending";
import { validSurvival } from "../exploration/survival/survival";
import { resourceMultiplierFields, validResourceMultiplier } from "../exploration/world/resource-multipliers";
import type { IndexedResource } from "../items/types";
import { batteryCharge, SMALL_LITHIUM_BATTERY, LITHIUM_CAPACITY } from "../factory/energy/battery-data";
import { isSpaceDimension, DIMENSIONS, chunkKey, fitsEquipmentSlot, toolSlots, MAX_VISITED_CHUNKS, validChunk, type Expedition } from "../exploration/world/world";
import { validTimeVialLedger, type TimeVialLedger } from "../factory/machines/time-vial";
import { fitsToolbox, TOOLBOX_SIZE } from "./toolbox";
export type Stack = { resource: IndexedResource; count: number; chargeEU?: number; wear?: number };
export const EXPLORATION_WAREHOUSE_SIZE = 108;
export type ExplorationStorage = {
  slots: (Stack | null)[];
  equipment: Record<string, Stack>;
  receipts: Record<string, number>;
};
export type Inventory = { slots: (Stack | null)[]; toolbox?: (Stack | null)[]; held: Stack | null; trash: Stack | null; lootClaims?: Record<string, number>; exploration?: ExplorationStorage; expedition?: Expedition; vendingWallet?: Wallet; timeVial?: TimeVialLedger; nasaPages?: number[]; nasaBlueprint?: Stack };
const KEY = "fzgtnh-base.inventory.v1";
export const sameItem = (a: Stack, b: Stack) =>
  a.resource.kind === b.resource.kind &&
  a.resource.id === b.resource.id &&
  a.resource.nbt === b.resource.nbt &&
  batteryCharge(a) === batteryCharge(b) &&
  (a.wear ?? 0) === (b.wear ?? 0);

export function sortStorageSlots(slots: Inventory["slots"]): Inventory["slots"] {
  const stacks = slots.filter((stack): stack is Stack => stack !== null).sort((a, b) =>
    (a.resource.id < b.resource.id ? -1 : a.resource.id > b.resource.id ? 1 : 0) ||
    (a.resource.nbt ?? "").localeCompare(b.resource.nbt ?? "") ||
    batteryCharge(a) - batteryCharge(b) || (a.wear ?? 0) - (b.wear ?? 0));
  const packed: Inventory["slots"] = [];
  for (const stack of stacks) {
    const previous = packed.at(-1);
    if (previous && previous.count < 64 && sameItem(previous, stack)) {
      const moved = Math.min(64 - previous.count, stack.count);
      packed[packed.length - 1] = { ...previous, count: previous.count + moved };
      if (moved < stack.count) packed.push({ ...stack, count: stack.count - moved });
    } else packed.push(stack);
  }
  while (packed.length < slots.length) packed.push(null);
  return packed.every((stack, index) => stack === slots[index]) ? slots : packed;
}
export const emptyInventory = (): Inventory => ({
  slots: Array(36).fill(null),
  held: null,
  trash: null,
});
export function loadInventory(): Inventory {
  try {
    return parseInventory(JSON.parse(localStorage.getItem(KEY) || "null")) ?? emptyInventory();
  } catch {
    return emptyInventory();
  }
}
export function parseInventory(value: unknown): Inventory | null {
  try {
    const candidate = value as Inventory;
    const valid = (s: Stack | null) =>
      s === null ||
      (s &&
        Number.isInteger(s.count) &&
        s.count > 0 &&
        s.count <= 64 &&
        s.resource?.kind === "item" &&
        typeof s.resource.id === "string" &&
        (s.resource.nbt === undefined || (typeof s.resource.nbt === "string" && s.resource.nbt.length <= 65536)) &&
        (s.wear === undefined || (Number.isSafeInteger(s.wear) && s.wear >= 0)) &&
        (s.chargeEU === undefined ||
          (s.resource.id === SMALL_LITHIUM_BATTERY &&
            Number.isFinite(s.chargeEU) &&
            s.chargeEU >= 0 &&
            s.chargeEU <= LITHIUM_CAPACITY)));
    if (
      Array.isArray(candidate?.slots) &&
      candidate.slots.length === 36 &&
      candidate.slots.every(valid) &&
      (candidate.toolbox === undefined || (Array.isArray(candidate.toolbox) && candidate.toolbox.length === TOOLBOX_SIZE &&
        candidate.toolbox.every(slot => valid(slot) && (!slot || fitsToolbox(slot.resource))))) &&
      valid(candidate.held) &&
      valid(candidate.trash ?? null) &&
      (candidate.nasaBlueprint === undefined || (valid(candidate.nasaBlueprint) && candidate.nasaBlueprint.count === 1)) &&
      (candidate.nasaPages === undefined || (Array.isArray(candidate.nasaPages) &&
        candidate.nasaPages.length <= 7 && new Set(candidate.nasaPages).size === candidate.nasaPages.length &&
        candidate.nasaPages.every((page) => [2, 4, 6, 7, 8, 9, 10].includes(page)))) &&
      (candidate.timeVial === undefined || validTimeVialLedger(candidate.timeVial)) &&
      (candidate.vendingWallet === undefined || validVendingWallet(candidate.vendingWallet))
    )
      {
        if (candidate.lootClaims !== undefined &&
          (!candidate.lootClaims || typeof candidate.lootClaims !== "object" || Array.isArray(candidate.lootClaims) ||
            !Object.entries(candidate.lootClaims).every(([id, count]) =>
              /^[\da-f-]{36}$/i.test(id) && Number.isSafeInteger(count) && count > 0))) return null;
        const storage = candidate.exploration;
        if (storage !== undefined && (!storage || !Array.isArray(storage.slots) ||
          (storage.slots.length !== 54 && storage.slots.length !== EXPLORATION_WAREHOUSE_SIZE) || !storage.slots.every(valid) ||
          !storage.equipment || !Object.entries(storage.equipment).every(([key, stack]) =>
            ["weapon", "helm", "body", "legs", "boots"].includes(key) && valid(stack) && stack?.count === 1) ||
          !storage.receipts || Object.entries(storage.receipts).length > 512 ||
          !Object.values(storage.receipts).every((count) => Number.isSafeInteger(count) && count > 0))) return null;
        const exploration = storage?.slots.length === 54
          ? { ...storage, slots: [...storage.slots, ...Array(EXPLORATION_WAREHOUSE_SIZE - 54).fill(null)] }
          : storage;
        const world = candidate.expedition;
        if (world !== undefined && (!world ||
          (world.miningId !== undefined && (typeof world.miningId !== "string" || !/^[a-f0-9-]{36}$/i.test(world.miningId))) ||
          (world.machineMined !== undefined && (!world.machineMined || typeof world.machineMined !== "object" ||
            Array.isArray(world.machineMined) || !Object.entries(world.machineMined).every(([key, ores]) => {
              const [x, z] = key.split(",").map(Number);
              return validChunk({ x, z }) && key === chunkKey({ x, z }) && ores && typeof ores === "object" &&
                !Array.isArray(ores) && Object.values(ores).every((count) => Number.isSafeInteger(count) && count > 0);
            }))) ||
          !Number.isInteger(world.seed) || world.seed < 0 ||
          world.seed > 0xffffffff || (world.worldgenVersion !== undefined && world.worldgenVersion !== 1 && world.worldgenVersion !== 2 && world.worldgenVersion !== 3) ||
          (world.resourceMultipliers !== undefined && (!world.resourceMultipliers ||
            !resourceMultiplierFields.every(([key]) => validResourceMultiplier(world.resourceMultipliers?.[key])))) ||
          !validSurvival(world.survival) || (world.mapLit !== undefined && typeof world.mapLit !== "boolean") ||
          !validChunk(world.position) || !world.chunks || Array.isArray(world.chunks) ||
          (world.structureChests !== undefined && (!world.structureChests || typeof world.structureChests !== "object" ||
            Array.isArray(world.structureChests) || !Object.entries(world.structureChests).every(([key, slots]) => {
              const [chunk, type] = key.split(":");
              return key === chunk + ":" + type && Object.hasOwn(world.chunks, chunk) &&
                /^(meteorite|[1-4])(?:\/[1-9])?$/.test(type) &&
                Array.isArray(slots) && slots.length === (type.startsWith("meteorite") ? 36 : 27) && slots.every(valid);
            }))) ||
          !Object.hasOwn(world.chunks, chunkKey(world.position)) ||
          Object.keys(world.chunks).length > MAX_VISITED_CHUNKS ||
          !Object.entries(world.chunks).every(([key, ores]) => {
            const [x, z] = key.split(",").map(Number);
            return validChunk({ x, z }) && key === chunkKey({ x, z }) && ores && typeof ores === "object" &&
              !Array.isArray(ores) && Object.keys(ores).length <= (world.resourceMultipliers ? 512 : 128) &&
              Object.values(ores).every((count) => Number.isSafeInteger(count) && count > 0);
          }) || !world.gear || Array.isArray(world.gear) ||
          !Object.entries(world.gear).every(([slot, stack]) => !!stack && valid(stack) &&
            stack.count === 1 && fitsEquipmentSlot(slot, stack)))) return null;
        if (world && ((world.dimension !== undefined && !DIMENSIONS.includes(world.dimension)) ||
          (world.netherUnlocked !== undefined && world.netherUnlocked !== true) ||
          (world.spaceUnlocked !== undefined && (!Array.isArray(world.spaceUnlocked) || world.spaceUnlocked.length > DIMENSIONS.length ||
            world.spaceUnlocked.some((dimension) => !isSpaceDimension(dimension)))) ||
          (world.dimension === "nether" && !world.netherUnlocked) || (world.twilightUnlocked !== undefined && world.twilightUnlocked !== true) || (world.dimension === "twilight" && !world.twilightUnlocked))) return null;
        if (world?.inactiveDimensions !== undefined) {
          const archived = world.inactiveDimensions;
          if (!archived || typeof archived !== "object" || Array.isArray(archived)) return null;
          for (const [dimension, terrain] of Object.entries(archived)) {
            if (!terrain) continue;
            if (!(DIMENSIONS as readonly string[]).includes(dimension) || dimension === (world.dimension ?? "overworld") ||
                !parseInventory({ ...candidate, expedition: { ...terrain, gear: {}, inactiveDimensions: undefined,
                  dimension: undefined, netherUnlocked: undefined, twilightUnlocked: undefined, spaceUnlocked: undefined } })) return null;
          }
        }
        if (world && (world.gear.tool || world.gear.spare3)) {
          const gear = { ...world.gear };
          const slots = candidate.slots.slice();
          for (const legacy of ["tool", "spare3"] as const) {
            const stack = gear[legacy];
            if (!stack) continue;
            const target = toolSlots.find((slot) => !gear[slot] && fitsEquipmentSlot(slot, stack));
            if (target) gear[target] = stack;
            else {
              const empty = slots.indexOf(null);
              if (empty < 0) continue;
              slots[empty] = stack;
            }
            delete gear[legacy];
          }
          return { ...candidate, slots, trash: candidate.trash ?? null, expedition: { ...world, gear },
            ...(exploration ? { exploration } : {}) };
        }
        return { ...candidate, trash: candidate.trash ?? null, ...(exploration ? { exploration } : {}) };
      }
  } catch {}
  return null;
}
export function clickSlot(value: Inventory, index: number, right: boolean): Inventory {
  const slots = value.slots.slice(),
    slot = slots[index],
    held = value.held;
  if (!held) {
    if (!slot) return value;
    const count = right ? Math.ceil(slot.count / 2) : slot.count;
    slots[index] = slot.count > count ? { ...slot, count: slot.count - count } : null;
    return { ...value, slots, held: { ...slot, count } };
  }
  if (!slot || sameItem(held, slot)) {
    const count = Math.min(right ? 1 : held.count, 64 - (slot?.count || 0));
    slots[index] = { ...held, count: (slot?.count || 0) + count };
    return {
      ...value,
      slots,
      held: count < held.count ? { ...held, count: held.count - count } : null,
    };
  }
  slots[index] = held;
  return { ...value, slots, held: slot };
}
export function clickToolboxSlot(value: Inventory, index: number, right: boolean): Inventory {
  if (!Number.isInteger(index) || index < 0 || index >= TOOLBOX_SIZE ||
    (value.held && !fitsToolbox(value.held.resource))) return value;
  const staging = { ...value, slots: value.toolbox ?? Array<Stack | null>(TOOLBOX_SIZE).fill(null) };
  const clicked = clickSlot(staging, index, right);
  return clicked === staging ? value : { ...value, held: clicked.held, toolbox: clicked.slots };
}

export const HOTBAR_START = 27;

export function sortBackpack(value: Inventory): Inventory {
  const slots = sortStorageSlots(value.slots.slice(0, HOTBAR_START));
  return { ...value, slots: [...slots, ...value.slots.slice(HOTBAR_START)] };
}

export function returnHeldToBackpack(value: Inventory, preferred: number | null): Inventory | undefined {
  const held = value.held;
  if (!held) return value;
  let next = value;
  const preferredSlot = preferred === null ? null : value.slots[preferred];
  if (preferred !== null && Number.isInteger(preferred) && preferred >= 0 && preferred < value.slots.length &&
    (!preferredSlot || sameItem(held, preferredSlot))) {
    next = clickSlot(next, preferred, false);
  }
  for (const empty of [false, true]) {
    for (let index = 0; next.held && index < next.slots.length; index++) {
      const slot = next.slots[index];
      if (empty ? !slot : slot && slot.count < 64 && sameItem(held, slot)) next = clickSlot(next, index, false);
    }
  }
  return next.held ? undefined : next;
}

export function selectHotbarSlot(value: Inventory, slot: number, previous: number | null): Inventory | undefined {
  const valid = (index: number) => Number.isInteger(index) && index >= HOTBAR_START && index < value.slots.length;
  if (!valid(slot) || (previous !== null && !valid(previous))) return;
  let next = value;
  if (value.held) {
    if (previous === null) return;
    const source = value.slots[previous];
    if (source && (!sameItem(source, value.held) || source.count + value.held.count > 64)) return;
    next = clickSlot(value, previous, false);
  }
  return slot === previous ? next : clickSlot(next, slot, false);
}

export function distribute(value: Inventory, indices: number[], right: boolean): Inventory {
  const held = value.held;
  if (!held) return value;
  const eligible = indices
    .filter(
      (i) => !value.slots[i] || (sameItem(held, value.slots[i]!) && value.slots[i]!.count < 64),
    )
    .slice(0, held.count);
  if (!eligible.length) return value;
  const slots = value.slots.slice(),
    perSlot = right ? 1 : Math.floor(held.count / eligible.length);
  let remaining = held.count;
  for (const i of eligible) {
    const count = Math.min(perSlot, remaining, 64 - (slots[i]?.count || 0));
    if (count) slots[i] = { ...held, count: (slots[i]?.count || 0) + count };
    remaining -= count;
  }
  return { ...value, slots, held: remaining ? { ...held, count: remaining } : null };
}
// The last nine slots are the hotbar; shift moves between it and the main inventory.
export function shiftSlot(value: Inventory, index: number): Inventory {
  const source = value.slots[index];
  if (!source) return value;
  const slots = value.slots.slice(),
    targets = Array.from({ length: index < 27 ? 9 : 27 }, (_, i) => (index < 27 ? 27 + i : i));
  let remaining = source.count;
  for (const empty of [false, true])
    for (const i of targets) {
      const target = slots[i];
      if (empty ? !!target : !target || !sameItem(source, target)) continue;
      const count = Math.min(64 - (target?.count || 0), remaining);
      if (count) slots[i] = { ...source, count: (target?.count || 0) + count };
      remaining -= count;
    }
  slots[index] = remaining ? { ...source, count: remaining } : null;
  return { ...value, slots };
}
export function gather(value: Inventory): Inventory {
  if (!value.held) return value;
  let count = value.held.count;
  const slots = value.slots.map((slot) => {
    if (!slot || !sameItem(slot, value.held!) || count === 64) return slot;
    const take = Math.min(64 - count, slot.count);
    count += take;
    return take === slot.count ? null : { ...slot, count: slot.count - take };
  });
  return { ...value, slots, held: { ...value.held, count } };
}

export function moveSlotToTrash(value: Inventory, index: number, toolbox = false): Inventory {
  const slots = toolbox ? value.toolbox : value.slots;
  if (!slots || !Number.isInteger(index) || index < 0 || index >= slots.length) return value;
  const stack = slots[index];
  if (!stack) return value;
  const next = slots.slice();
  next[index] = null;
  return toolbox ? { ...value, toolbox: next, trash: stack } : { ...value, slots: next, trash: stack };
}

// A new deposit replaces the previous trash stack; an empty hand can retrieve it.
export function clickTrash(value: Inventory, right: boolean): Inventory {
  if (!value.held) {
    if (!value.trash) return value;
    const count = right ? Math.ceil(value.trash.count / 2) : value.trash.count;
    return {
      ...value,
      held: { ...value.trash, count },
      trash:
        count < value.trash.count ? { ...value.trash, count: value.trash.count - count } : null,
    };
  }
  const count = right ? 1 : value.held.count;
  return {
    ...value,
    trash: { ...value.held, count },
    held: count < value.held.count ? { ...value.held, count: value.held.count - count } : null,
  };
}
