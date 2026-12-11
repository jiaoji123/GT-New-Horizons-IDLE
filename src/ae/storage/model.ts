import type { Node } from "@xyflow/react";
import type { Stack } from "../../inventory/model";
import { parseInventory } from "../../inventory/model";
import { validOrders, type AssemblyOrder } from "../crafting/assembler";
import { VOLTAGES } from "../../factory/energy/model";

// Installed legacy components retain capacity so loading a world cannot discard its inventory.
export const LEGACY_COMPONENTS = [
  [35, 1024],
  [36, 4096],
  [37, 16384],
  [38, 65536],
  [57, 262144],
  [58, 1048576],
  [59, 4194304],
  [60, 16777216],
].map(([meta, capacity]) => ({
  id: `appliedenergistics2:item.itemmultimaterial@${meta}`,
  capacity,
}));
export const STORAGE_CELLS = [
  [1, "basic"],
  [4, "basic"],
  [16, "basic"],
  [64, "basic"],
  [256, "advanced"],
  [1024, "advanced"],
  [4096, "advanced"],
  [16384, "advanced"],
].map(([k, family]) => ({
  id: `appliedenergistics2:item.item${family}storagecell.${k}k`,
  capacity: Number(k) * 1024,
}));
export const ME_DRIVE_ID = "appliedenergistics2:tile.blockdrive";
export const DRIVE_SLOTS = 10;
export const DRIVES_PER_PAGE = 8;
export const isStorageCell = (item: Stack) =>
  STORAGE_CELLS.some((cell) => cell.id === item.resource.id);
export interface AEDrive {
  drive: Stack | null;
  cells: Array<Stack | null>;
}
export const emptyDrive = (): AEDrive => ({ drive: null, cells: Array(DRIVE_SLOTS).fill(null) });
export const CONTROLLER_ART =
  "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/me_controller-3bb06a9273ed.png";
export interface AELink {
  target: string;
  supply: boolean;
  receive: boolean;
  power: "off" | "supply" | "receive";
  batches: number;
  rate: number;
  whitelist: string[];
}
export interface AEState {
  address: string;
  enabled: boolean;
  showLines: boolean;
  items: Stack[];
  components: Array<Stack | null>;
  drives?: AEDrive[];
  orders?: AssemblyOrder[];
  links: AELink[];
  tier: number;
  stored: number;
}
export type AENode = Node<{ title: string; ae: AEState }, "ae">;
export const createAE = (): AEState => ({
  address: crypto.randomUUID(),
  enabled: true,
  showLines: true,
  items: [],
  components: [],
  drives: [emptyDrive()],
  links: [],
  tier: 1,
  stored: 0,
});
export function aeDrives(state: AEState): AEDrive[] {
  return (
    state.drives ?? [
      {
        ...emptyDrive(),
        cells: Array.from({ length: DRIVE_SLOTS }, (_, i) => state.components[i] ?? null),
      },
    ]
  );
}
export const aeUsed = (state: AEState) => state.items.reduce((sum, item) => sum + item.count, 0);
// Keep exported NBT identity and runtime battery charge when merging stored stacks.
export const aeItemKey = (item: Stack) =>
  JSON.stringify([
    item.resource.id,
    item.chargeEU ?? 0,
    (item.resource.tooltip ?? []).filter((line) => /NBT|GT\./i.test(line)),
  ]);
// Each virtual cell tracks a byte budget during packing. Only the core owns items.
function calculateCellBudgets(state: AEState) {
  return aeDrives(state).flatMap(({ cells }) =>
    cells.flatMap((item) => {
      if (!item) return [];
      const id = item.resource.id;
      const cell = STORAGE_CELLS.find((entry) => entry.id === id);
      if (cell) return [{ bytes: cell.capacity, perType: cell.capacity / 128, maxTypes: 63 }];
      const legacy = LEGACY_COMPONENTS.find((entry) => entry.id === id);
      return legacy ? [{ bytes: legacy.capacity / 8, perType: 0, maxTypes: Infinity }] : [];
    }),
  );
}

const budgetCache = new WeakMap<object, ReturnType<typeof calculateCellBudgets>>();
function cellBudgets(state: AEState) {
  const identity = state.drives ?? state.components;
  let budgets = budgetCache.get(identity);
  if (!budgets) {
    budgets = calculateCellBudgets(state);
    budgetCache.set(identity, budgets);
  }
  return budgets;
}

function pack(budgets: ReturnType<typeof cellBudgets>, items: Stack[]) {
  const cells = budgets.map((budget) => ({ ...budget, count: 0, types: 0 }));
  let overflow = 0;
  for (const item of items) {
    let remaining = item.count;
    for (const cell of cells) {
      if (cell.types >= cell.maxTypes) continue;
      const room = (cell.bytes - (cell.types + 1) * cell.perType) * 8 - cell.count;
      if (room <= 0) continue;
      const moved = Math.min(room, remaining);
      cell.types++;
      cell.count += moved;
      remaining -= moved;
      if (!remaining) break;
    }
    overflow += remaining;
  }
  return {
    bytes: budgets.reduce((sum, cell) => sum + cell.bytes, 0),
    used: cells.reduce(
      (sum, cell) => sum + Math.ceil(cell.count / 8) + cell.types * cell.perType,
      0,
    ),
    overflow,
  };
}

type Packing = ReturnType<typeof pack>;
const packingCache = new WeakMap<Stack[], WeakMap<ReturnType<typeof cellBudgets>, Packing>>();
function rememberPacking(items: Stack[], budgets: ReturnType<typeof cellBudgets>, result: Packing) {
  let variants = packingCache.get(items);
  if (!variants) packingCache.set(items, variants = new WeakMap());
  variants.set(budgets, result);
  return result;
}
function storedPacking(budgets: ReturnType<typeof cellBudgets>, items: Stack[]) {
  return packingCache.get(items)?.get(budgets) ?? rememberPacking(items, budgets, pack(budgets, items));
}
export const aeStorage = (state: AEState) => storedPacking(cellBudgets(state), state.items);

export function deposit(state: AEState, stack: Stack, maximum = stack.count) {
  let limit = Math.floor(Math.min(stack.count, maximum));
  if (limit <= 0) return { state, moved: 0 };
  const index = state.items.findIndex((item) => aeItemKey(item) === aeItemKey(stack));
  const items = state.items.slice();
  const target = index < 0 ? items.length : index;
  const count = items[target]?.count ?? 0;
  limit = Math.min(limit, Number.MAX_SAFE_INTEGER - count);
  if (limit <= 0) return { state, moved: 0 };
  const budgets = cellBudgets(state);
  if (!budgets.length) return { state, moved: 0 };
  let trial = storedPacking(budgets, state.items);
  if (trial.overflow) return { state, moved: 0 };
  const fits = (amount: number) => {
    items[target] = { ...(state.items[target] ?? stack), count: count + amount };
    trial = pack(budgets, items);
    return trial.overflow === 0;
  };
  const finish = (moved: number) => {
    // Only the final immutable inventory snapshot may enter the cache.
    rememberPacking(items, budgets, trial);
    return { state: { ...state, items }, moved };
  };
  if (fits(limit)) return finish(limit);
  let moved = 0;
  while (moved < limit) {
    const middle = moved + Math.ceil((limit - moved) / 2);
    if (fits(middle)) moved = middle;
    else limit = middle - 1;
  }
  if (!moved) return { state, moved: 0 };
  fits(moved);
  return finish(moved);
}
export function moveAEStockIntoBag(slots: Array<Stack | null>, item: Stack) {
  const next = slots.slice();
  let rest = item.count;
  for (let i = 0; i < next.length && rest; i++) {
    const slot = next[i];
    if (!slot || aeItemKey(slot) !== aeItemKey(item)) continue;
    const moved = Math.min(rest, 64 - slot.count);
    if (moved > 0) {
      next[i] = { ...slot, count: slot.count + moved };
      rest -= moved;
    }
  }
  for (let i = 0; i < next.length && rest; i++) {
    if (next[i]) continue;
    const moved = Math.min(rest, 64);
    next[i] = { ...item, count: moved };
    rest -= moved;
  }
  return { slots: next, moved: item.count - rest };
}

export function withdraw(state: AEState, index: number, amount: number) {
  const item = state.items[index];
  if (!item || amount <= 0) return state;
  const items = state.items.slice();
  if (item.count <= amount) items.splice(index, 1);
  else items[index] = { ...item, count: item.count - amount };
  return { ...state, items };
}
export function validAE(value: unknown): value is AEState {
  if (!value || typeof value !== "object") return false;
  const state = value as AEState;
  const validStack = (item: Stack) =>
    !!item &&
    Number.isSafeInteger(item.count) &&
    item.count > 0 &&
    !!parseInventory({
      slots: Array(36).fill(null),
      held: { ...item, count: 1 },
      trash: null,
    });
  const validCell = (item: Stack | null) =>
    item === null ||
    (validStack(item) &&
      item.count === 1 &&
      (isStorageCell(item) || LEGACY_COMPONENTS.some((entry) => entry.id === item.resource.id)));
  return (
    typeof state.address === "string" &&
    state.address.length > 0 &&
    typeof state.enabled === "boolean" &&
    typeof state.showLines === "boolean" &&
    Array.isArray(state.items) &&
    state.items.every(validStack) &&
    new Set(state.items.map(aeItemKey)).size === state.items.length &&
    Array.isArray(state.components) &&
    state.components.length <= 8 &&
    state.components.every(validCell) &&
    (state.drives === undefined ||
      (state.components.length === 0 &&
        Array.isArray(state.drives) &&
        state.drives.length > 0 &&
        state.drives.every(
          (row, i) =>
            row &&
            (row.drive === null ||
              (validStack(row.drive) &&
                row.drive.count === 1 &&
                row.drive.resource.id === ME_DRIVE_ID)) &&
            Array.isArray(row.cells) &&
            row.cells.length === DRIVE_SLOTS &&
            row.cells.every(validCell) &&
            (i === 0 || row.drive !== null || row.cells.every((item) => item === null)),
        ))) &&
    (state.orders === undefined || validOrders(state.orders, validStack)) &&
    Number.isInteger(state.tier) &&
    state.tier >= 0 &&
    state.tier < 15 &&
    Number.isFinite(state.stored) &&
    state.stored >= 0 &&
    state.stored <= 64 * VOLTAGES[state.tier] &&
    Array.isArray(state.links) &&
    new Set(state.links.map((link) => link.target)).size === state.links.length &&
    state.links.every(
      (link) =>
        typeof link.target === "string" &&
        typeof link.supply === "boolean" &&
        typeof link.receive === "boolean" &&
        ["off", "supply", "receive"].includes(link.power) &&
        Number.isInteger(link.batches) &&
        link.batches >= 1 &&
        link.batches <= 64 &&
        Number.isInteger(link.rate) &&
        link.rate >= 1 &&
        link.rate <= 10000 &&
        Array.isArray(link.whitelist) &&
        link.whitelist.every((id) => typeof id === "string"),
    )
  );
}
