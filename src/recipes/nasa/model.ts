import type { Inventory, Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import catalog from "./rocket-recipes.json";

export const NASA_WORKBENCH_ART = "/power-art/nasa-workbench.png";
export const NASA_WORKBENCH = "galacticraftcore:tile.rocketworkbench";
type Ingredient = readonly [id: string, count: number];
type RocketRecipe = { output: Ingredient; slots: readonly (readonly [number, Ingredient | null])[] };
type RocketPage = { tier: number; pageId: number; schematic: Ingredient | null; recipes: readonly RocketRecipe[] };
export const rocketPages = catalog as unknown as readonly RocketPage[];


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

export function transferRocketBlueprint(bag: Inventory, pageId: number): Inventory | undefined {
  const page = rocketPages.find((entry) => entry.pageId === pageId);
  if (!page?.schematic || rocketPageUnlocked(bag, page)) return;
  if (bag.nasaBlueprint) {
    if (bag.held) return;
    return { ...bag, held: bag.nasaBlueprint, nasaBlueprint: undefined };
  }
  const held = bag.held;
  if (!held || !nasaResourceMatches(held.resource, page.schematic)) return;
  return { ...bag, nasaBlueprint: { ...held, count: 1 },
    held: held.count === 1 ? null : { ...held, count: held.count - 1 } };
}

export function unlockRocketPage(bag: Inventory, pageId: number) {
  const page = rocketPages.find((entry) => entry.pageId === pageId);
  const schematic = page?.schematic, held = bag.nasaBlueprint;
  if (!page || !schematic || !held || rocketPageUnlocked(bag, page) ||
      !nasaResourceMatches(held.resource, schematic) || held.count < schematic[1]) return;
  return { ...bag, nasaBlueprint: undefined,
    nasaPages: [...(bag.nasaPages ?? []), pageId] };
}

export function rocketMaterials(recipe: RocketRecipe): Ingredient[] {
  const amounts = new Map<string, number>();
  for (const [, ingredient] of recipe.slots) {
    if (ingredient) amounts.set(ingredient[0], (amounts.get(ingredient[0]) ?? 0) + ingredient[1]);
  }
  return [...amounts];
}

export function rocketMaterialUse(bag: Inventory, recipe: RocketRecipe) {
  const used = new Map<number, number>();
  for (const ingredient of rocketMaterials(recipe)) {
    let remaining = ingredient[1];
    for (let index = 0; index < bag.slots.length && remaining > 0; index++) {
      const stack = bag.slots[index];
      if (!stack || !nasaResourceMatches(stack.resource, ingredient)) continue;
      const reserved = used.get(index) ?? 0;
      const amount = Math.min(remaining, stack.count - reserved);
      if (amount > 0) used.set(index, reserved + amount);
      remaining -= amount;
    }
    if (remaining) return;
  }
  return used;
}

export function assembleRocket(bag: Inventory, pageId: number, variant: number) {
  if (bag.held || !Number.isInteger(variant)) return;
  const page = rocketPages.find((entry) => entry.pageId === pageId);
  const recipe = page?.recipes[variant];
  if (!page || !recipe || !rocketPageUnlocked(bag, page)) return;
  const used = rocketMaterialUse(bag, recipe);
  if (!used) return;
  const slots = bag.slots.map((stack, index) => {
    const count = used.get(index);
    return !stack || !count ? stack : count === stack.count ? null : { ...stack, count: stack.count - count };
  });
  return { ...bag, slots, held: nasaStack(recipe.output) };
}
