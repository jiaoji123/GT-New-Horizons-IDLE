import { sameItem, type Inventory, type Stack } from "../../../inventory/model";
import type { IndexedResource } from "../../../items/types";
import { putInto } from "../../containers/chests/chest-transfer";
import { addMachinePayment } from "../machine-payments";
import type { MachineNode } from "../MachineCard";
import registry from "./recipes.json";

export const DRYING_RACK_ITEM = "tconstruct:armor.dryingrack";
export const DRYING_RACK_MAP = "晾干架";
const MAX_RACKS = 64;

export type DryingStack = { id: string; meta: number; amount: number; nbt?: string };
export const dryingRecipes = registry.recipes;
export const dryingItemId = (stack: DryingStack) => stack.id.toLowerCase() + (stack.meta ? "@" + stack.meta : "");
export const isDryingRack = (id?: string) => id === DRYING_RACK_ITEM || id === DRYING_RACK_ITEM + "@5";
const recipesByInput = new Map(dryingRecipes.map((row) => [dryingItemId(row.input), row]));

type RackSlot = { item: Stack; elapsed?: number; finished?: true };
export type DryingRack = readonly (RackSlot | null)[];
export const EMPTY_RACK: DryingRack = [null];

function matchingRecipe(resource: IndexedResource) {
  const row = recipesByInput.get(resource.id.toLowerCase().replace(/@0$/, ""));
  return row && (row.input as DryingStack).nbt === resource.nbt ? row : undefined;
}

export function dryingProgress(slot: RackSlot) {
  const recipe = slot.elapsed === undefined ? undefined : matchingRecipe(slot.item.resource);
  return recipe ? Math.min(1, slot.elapsed! * 20 / recipe.durationTicks) : undefined;
}

export function validDryingRack(value: unknown): value is DryingRack {
  return Array.isArray(value) && value.length >= 1 && value.length <= MAX_RACKS &&
    value.every((slot: RackSlot | null) => slot === null || (!!slot && slot.item?.count === 1 &&
      slot.item.resource?.kind === "item" && typeof slot.item.resource.id === "string" &&
      (slot.finished === undefined || (slot.finished === true && slot.elapsed === undefined)) &&
      (slot.elapsed === undefined || (Number.isFinite(slot.elapsed) && slot.elapsed >= 0 &&
        !!matchingRecipe(slot.item.resource)))));
}

export function advanceDryingRack(rack: DryingRack, seconds: number): DryingRack {
  if (!rack.some((slot) => slot?.elapsed !== undefined)) return rack;
  return rack.map((slot) => {
    if (!slot || slot.elapsed === undefined) return slot;
    const recipe = matchingRecipe(slot.item.resource);
    if (!recipe) return slot;
    const elapsed = slot.elapsed + seconds;
    if (elapsed * 20 + 1e-8 < recipe.durationTicks) return { ...slot, elapsed };
    const output: DryingStack = recipe.output;
    return { item: { resource: { kind: "item", id: dryingItemId(output), recipeCount: 0,
      ...(output.nbt ? { nbt: output.nbt } : {}) }, count: output.amount }, finished: true };
  });
}

export function interactDryingRack(data: MachineNode["data"], inventory: Inventory, indices: readonly number[] = [], shift = false, collect = false) {
  const rack = data.dryingRack ?? EMPTY_RACK;
  if (!Array.isArray(indices) || indices.length > rack.length || new Set(indices).size !== indices.length ||
      indices.some((index) => !Number.isInteger(index) || index < 0 || index >= rack.length)) return;
  const held = inventory.held;
  if (collect) {
    if (!held || indices.length !== 1 || held.count >= 64) return;
    let count = held.count;
    let crafted = 0;
    const dryingRack = rack.map((slot) => {
      if (!slot || count >= 64 || !sameItem(slot.item, held)) return slot;
      count += slot.item.count;
      if (slot.finished) crafted += slot.item.count;
      return null;
    });
    if (count === held.count) return;
    return { data: { dryingRack }, inventory: { ...inventory, held: { ...held, count } },
      crafted: crafted ? { ...held, count: crafted } : undefined };
  }
  if (held && isDryingRack(held.resource.id) && held.resource.kind === "item") {
    const count = Math.min(shift ? held.count : 1, MAX_RACKS - rack.length);
    if (count <= 0) return;
    const dryingRack = rack.concat(Array<null>(count).fill(null));
    return { data: { dryingRack, paidDevices: addMachinePayment(data.paidDevices, held.resource.id, count) },
      inventory: { ...inventory, held: held.count === count ? null : { ...held, count: held.count - count } } };
  }
  if (!indices.length) return;
  const next = rack.slice();
  const slot = rack[indices[0]];
  if (held) {
    if (held.resource.kind !== "item") return;
    const empty = indices.filter((index) => !rack[index]).slice(0, held.count);
    const input: RackSlot = { item: { ...held, count: 1 },
      ...(matchingRecipe(held.resource) ? { elapsed: 0 } : {}) };
    if (!empty.length) {
      if (!slot || indices.length !== 1 || held.count !== 1 || shift) return;
      next[indices[0]] = input;
      return { data: { dryingRack: next }, inventory: { ...inventory, held: slot.item },
        crafted: slot.finished ? slot.item : undefined };
    }
    for (const index of empty) next[index] = input;
    return { data: { dryingRack: next }, inventory: { ...inventory,
      held: held.count === empty.length ? null : { ...held, count: held.count - empty.length } } };
  }
  if (!slot || indices.length !== 1) return;
  if (shift) {
    const added = putInto(inventory.slots, slot.item);
    if (added.rest) return;
    next[indices[0]] = null;
    return { data: { dryingRack: next }, inventory: { ...inventory, slots: added.slots },
      crafted: slot.finished ? slot.item : undefined };
  }
  next[indices[0]] = null;
  return { data: { dryingRack: next }, inventory: { ...inventory, held: slot.item },
    crafted: slot.finished ? slot.item : undefined };
}
