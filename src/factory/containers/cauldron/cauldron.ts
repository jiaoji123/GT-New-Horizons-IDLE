import { containedFluid, fluidInContainer, transferFluidContainer } from "../../../inventory/fluid-containers";
import type { Inventory } from "../../../inventory/model";
import { chineseResourceName } from "../../../localization/resource-names";
import type { IndexedResource } from "../../../items/types";
import recipes from "./washing-recipes.json";

export const CAULDRON_ITEM = "minecraft:cauldron";
const CONTAINER_VOLUME = 1000;
const CRAFT_VOLUME = 333;

export type CauldronFill = { fluid: "water" | "lava"; charges: 1 | 2 | 3 };
export type CauldronAction = "fill" | "craft";

export function validCauldronFill(value: unknown): value is CauldronFill {
  if (!value || typeof value !== "object") return false;
  const fill = value as Partial<CauldronFill>;
  return (fill.fluid === "water" || fill.fluid === "lava") &&
    (fill.charges === 1 || fill.charges === 2 || fill.charges === 3);
}

export const cauldronVolume = (fill?: CauldronFill) =>
  fill?.charges === 3 ? CONTAINER_VOLUME : (fill?.charges ?? 0) * CRAFT_VOLUME;

const washing: Readonly<Partial<Record<string, string>>> = recipes.water;
const products: Readonly<Partial<Record<string, readonly string[]>>> = recipes.products;

export function interactCauldron(fill: CauldronFill | undefined, bag: Inventory, action: CauldronAction) {
  const held = bag.held;
  if (!held || held.resource.kind !== "item" || held.count < 1) return;
  if (action === "fill") {
    const fluid = fluidInContainer(held.resource);
    if (!fluid || (fluid.id !== "water" && fluid.id !== "lava") ||
        fill?.charges === 3 || (fill && fill.fluid !== fluid.id) ||
        (containedFluid(held.resource)?.amount ?? CONTAINER_VOLUME) < CONTAINER_VOLUME) return;
    const transfer = transferFluidContainer(bag, "inputs", fluid, 0, CONTAINER_VOLUME);
    if (!transfer || transfer.volume !== CONTAINER_VOLUME) return;
    return { inventory: transfer.inventory, fill: { fluid: fluid.id, charges: 3 } satisfies CauldronFill };
  }
  if (action !== "craft" || fill?.fluid !== "water" || held.resource.nbt) return;
  const id = Object.hasOwn(washing, held.resource.id) ? washing[held.resource.id] : undefined;
  const product = id ? products[id] : undefined;
  if (!id || !product) return;
  const [displayName, iconPath] = product;
  const item: IndexedResource = { id, kind: "item", displayName, iconPath, recipeCount: 0 };
  const resource = { ...item, translatedName: chineseResourceName(item) };
  const remaining = fill.charges === 3 ? 2 : fill.charges === 2 ? 1 : 0;
  const next: CauldronFill | undefined = remaining ? { fluid: fill.fluid, charges: remaining } : undefined;
  return { inventory: { ...bag, held: { resource, count: held.count } }, fill: next, crafted: { id, count: held.count } };
}
