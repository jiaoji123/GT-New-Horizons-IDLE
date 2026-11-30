import type { Inventory, Stack } from "../../../inventory/model";
import type { IndexedResource } from "../../../items/types";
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

export function interactDryingRack(data: MachineNode["data"], inventory: Inventory, index?: number) {
  const rack = data.dryingRack ?? EMPTY_RACK;
  const held = inventory.held;
  if (held && isDryingRack(held.resource.id) && held.resource.kind === "item") {
    if (rack.length >= MAX_RACKS) return;
    return { data: { dryingRack: [...rack, null],
      paidDevices: addMachinePayment(data.paidDevices, held.resource.id) },
      inventory: { ...inventory, held: held.count === 1 ? null : { ...held, count: held.count - 1 } } };
  }
  if (index === undefined || !Number.isInteger(index) || index < 0 || index >= rack.length) return;
  const slot = rack[index];
  const next = rack.slice();
  if (held) {
    if (slot || held.resource.kind !== "item") return;
    next[index] = { item: { ...held, count: 1 },
      ...(matchingRecipe(held.resource) ? { elapsed: 0 } : {}) };
    return { data: { dryingRack: next },
      inventory: { ...inventory, held: held.count === 1 ? null : { ...held, count: held.count - 1 } } };
  }
  if (!slot) return;
  next[index] = null;
  return { data: { dryingRack: next }, inventory: { ...inventory, held: slot.item },
    crafted: slot.finished ? slot.item : undefined };
}
