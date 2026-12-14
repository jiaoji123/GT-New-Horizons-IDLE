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
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function useInventory() {
  return useSyncExternalStore(subscribe, () => state);
}
export function useSyncTimeVialLedger() {
  return useSyncExternalStore(subscribe, () => state.inventory.timeVial);
}
export function useHasHeldItem() {
  return useSyncExternalStore(subscribe, () => !!state.inventory.held);
}

// Read-only display slices: exploration/resource generation updates do not invalidate bag UI.
export function useHeldResource() {
  return useSyncExternalStore(subscribe,()=>state.inventory.held?.resource);
}
const EMPTY_SLOTS:Inventory["slots"]=[];
export function useInventorySlots(enabled=true) {
  return useSyncExternalStore(subscribe,()=>enabled?state.inventory.slots:EMPTY_SLOTS);
}
type BagView = Pick<Inventory,"slots"|"held"|"trash"|"toolbox">;
let bagView:{inventory:BagView;saveError:boolean}|undefined;
function readBagView() {
  const {slots,held,trash,toolbox}=state.inventory;
  if(!bagView||bagView.inventory.slots!==slots||bagView.inventory.held!==held||
    bagView.inventory.trash!==trash||bagView.inventory.toolbox!==toolbox||bagView.saveError!==state.saveError)
    bagView={inventory:{slots,held,trash,toolbox},saveError:state.saveError};
  return bagView;
}
export function useInventoryBagView() {
  return useSyncExternalStore(subscribe,readBagView);
}

export const getInventory = () => state.inventory;
