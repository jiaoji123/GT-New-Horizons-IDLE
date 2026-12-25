import type { Inventory, Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import catalog from "./rocket-recipes.json";

export const NASA_WORKBENCH = "galacticraftcore:tile.rocketworkbench";
type Ingredient = readonly [id: string, count: number];
type RocketRecipe = { output: Ingredient; slots: readonly (readonly [number, Ingredient | null])[] };
type RocketPage = { tier: number; pageId: number; schematic: Ingredient | null; recipes: readonly RocketRecipe[] };
export const rocketPages = catalog as unknown as readonly RocketPage[];
export type RocketSelection = Record<number, number>;

export function nasaStack(ingredient: Ingredient): Stack {
  return { count: ingredient[1], resource: { id: ingredient[0], kind: "item", recipeCount: 0 } };
}

export function nasaResourceMatches(resource: IndexedResource, ingredient: Ingredient) {
  return resource.kind === "item" &&
    resource.id.toLowerCase().replace(/@0$/, "") === ingredient[0].replace(/@0$/, "");
}

export function rocketPageUnlocked(bag: Inventory, page: RocketPage) {
  return !page.schematic || bag.nasaPages?.includes(page.pageId) === true;
}

export function unlockRocketPage(bag: Inventory, pageId: number) {
  const page = rocketPages.find((entry) => entry.pageId === pageId);
  const schematic = page?.schematic, held = bag.held;
  if (!page || !schematic || !held || rocketPageUnlocked(bag, page) ||
      !nasaResourceMatches(held.resource, schematic) || held.count < schematic[1]) return;
  return { ...bag, held: held.count === schematic[1] ? null : { ...held, count: held.count - schematic[1] },
    nasaPages: [...(bag.nasaPages ?? []), pageId] };
}

export function rocketMaterialUse(bag: Inventory, recipe: RocketRecipe, selection: RocketSelection) {
  const used = new Map<number, number>();
  for (const [slot, ingredient] of recipe.slots) {
    if (!ingredient) continue;
    const index = selection[slot];
    const stack = Number.isInteger(index) ? bag.slots[index] : undefined;
    if (!stack || !nasaResourceMatches(stack.resource, ingredient)) return;
    const count = (used.get(index) ?? 0) + ingredient[1];
    if (count > stack.count) return;
    used.set(index, count);
  }
  return used;
}

export function assembleRocket(bag: Inventory, pageId: number, variant: number, selection: RocketSelection) {
  if (bag.held || !Number.isInteger(variant) || !selection || typeof selection !== "object" || Array.isArray(selection)) return;
  const page = rocketPages.find((entry) => entry.pageId === pageId);
  const recipe = page?.recipes[variant];
  if (!page || !recipe || !rocketPageUnlocked(bag, page)) return;
  const used = rocketMaterialUse(bag, recipe, selection);
  if (!used) return;
  const slots = bag.slots.map((stack, index) => {
    const count = used.get(index);
    return !stack || !count ? stack : count === stack.count ? null : { ...stack, count: stack.count - count };
  });
  return { ...bag, slots, held: nasaStack(recipe.output) };
}
