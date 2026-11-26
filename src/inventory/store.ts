import { useSyncExternalStore } from "react";
import { loadInventory, type Inventory } from "./model";
import { bumpWorldRevision } from "../saves/world-revision";

// One live inventory lets machine interactions read the hand without consuming or duplicating it.
let state = { inventory: loadInventory(), saveError: false };
const listeners = new Set<() => void>();
let readOnly = false;
export const setInventoryReadOnly = (value: boolean) => { readOnly = value; };
export function setInventory(update: Inventory | ((value: Inventory) => Inventory)) {
  if (readOnly) return;
  const inventory = typeof update === "function" ? update(state.inventory) : update;
  replaceInventory(inventory);
}
export function replaceInventory(inventory: Inventory) {
  if (inventory === state.inventory) return;
  state = { inventory, saveError: false };
  bumpWorldRevision();
  for (const listener of listeners) listener();
}
export function heldInventoryItem() {
  return state.inventory.held;
}
export function useInventory() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

export const getInventory = () => state.inventory;
