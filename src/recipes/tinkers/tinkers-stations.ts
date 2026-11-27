import type { Inventory, Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import stencils from "./stencils.json";
import type { Recipe } from "../types";

export const TINKERS_STENCIL = "匠魂模板台";
export const TINKERS_PARTS = "匠魂部件加工台";

export const isTinkersCraft = (recipe: Recipe) =>
  recipe.metadata?.localTinkers === true &&
  [TINKERS_STENCIL, TINKERS_PARTS].includes(recipe.machineType);

export const STENCIL_TABLE = "tconstruct:toolstationblock@10";
export const BLANK_PATTERN = "tconstruct:blankpattern";
export const stencilPatterns: readonly IndexedResource[] = stencils;
export const isStencilTable = (id?: string) => !!id && /^tconstruct:toolstationblock@1[0-3]$/.test(id);

export function takeStencil(bag: Inventory, station: string | undefined, output: string, slot: number) {
  if (!isStencilTable(station) || bag.held || !Number.isInteger(slot) || slot < 0 || slot >= bag.slots.length) return;
  const input = bag.slots[slot];
  const resource = stencilPatterns.find((pattern) => pattern.id === output);
  if (!resource || input?.resource.id !== BLANK_PATTERN || input.count < 1) return;
  const slots = bag.slots.slice();
  slots[slot] = input.count === 1 ? null : { ...input, count: input.count - 1 };
  return { ...bag, slots, held: { resource, count: 1 } satisfies Stack };
}

export const PART_BUILDER = "tconstruct:toolstationblock@1";
export const isPartBuilder = (id?: string) => !!id && /^tconstruct:toolstationblock@[1-4]$/.test(id);
