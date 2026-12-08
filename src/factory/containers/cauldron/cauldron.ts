import { fluidInContainer, transferFluidContainer } from "../../../inventory/fluid-containers";
import type { Inventory } from "../../../inventory/model";
import { chineseResourceName } from "../../../localization/resource-names";
import type { IndexedResource } from "../../../items/types";
import recipes from "./washing-recipes.json";

export const CAULDRON_ITEM = "minecraft:cauldron";
const CONTAINER_VOLUME = 1000;
const CRAFT_VOLUME = 333;

export type CauldronFill = { fluid: "water" | "lava" } & (
  { volume: number; charges?: never } | { charges: 1 | 2 | 3; volume?: never }
);
export type CauldronAction = "fill" | "drain" | "craft";

export function validCauldronFill(value: unknown): value is CauldronFill {
  if (!value || typeof value !== "object") return false;
  const fill = value as Partial<CauldronFill>;
  return (fill.fluid === "water" || fill.fluid === "lava") &&
    (fill.volume === undefined
      ? fill.charges === 1 || fill.charges === 2 || fill.charges === 3
      : fill.charges === undefined && Number.isSafeInteger(fill.volume) && fill.volume > 0 && fill.volume <= CONTAINER_VOLUME);
}

export const cauldronVolume = (fill?: CauldronFill) =>
  fill?.volume ?? (fill?.charges === 3 ? CONTAINER_VOLUME : (fill?.charges ?? 0) * CRAFT_VOLUME);

const washing: Readonly<Partial<Record<string, string>>> = recipes.water;
const products: Readonly<Partial<Record<string, readonly string[]>>> = recipes.products;

export function interactCauldron(fill: CauldronFill | undefined, bag: Inventory, action: CauldronAction) {
  const held = bag.held;
  if (!held || held.resource.kind !== "item" || held.count < 1) return;
  if (action === "fill" || action === "drain") {
    const stored = cauldronVolume(fill);
    const take = action === "drain" && !!fill;
    const fluid = take ? { id: fill.fluid, kind: "fluid" as const, recipeCount: 0 } : fluidInContainer(held.resource);
    if (!fluid || (fluid.id !== "water" && fluid.id !== "lava") || (fill && fill.fluid !== fluid.id)) return;
    const transfer = transferFluidContainer(bag, take ? "outputs" : "inputs", fluid, stored, CONTAINER_VOLUME);
    if (!transfer) return;
    const next: CauldronFill | undefined = transfer.volume ? { fluid: fluid.id, volume: transfer.volume } : undefined;
    return { inventory: transfer.inventory, fill: next };
  }
  if (action !== "craft" || fill?.fluid !== "water" || cauldronVolume(fill) < CRAFT_VOLUME || held.resource.nbt) return;
  const id = Object.hasOwn(washing, held.resource.id) ? washing[held.resource.id] : undefined;
  const product = id ? products[id] : undefined;
  if (!id || !product) return;
  const [displayName, iconPath] = product;
  const item: IndexedResource = { id, kind: "item", displayName, iconPath, recipeCount: 0 };
  const resource = { ...item, translatedName: chineseResourceName(item) };
  const stored = cauldronVolume(fill);
  const remaining = stored === CONTAINER_VOLUME ? 2 * CRAFT_VOLUME : stored - CRAFT_VOLUME;
  const next: CauldronFill | undefined = remaining ? { fluid: fill.fluid, volume: remaining } : undefined;
  return { inventory: { ...bag, held: { resource, count: held.count } }, fill: next, crafted: { id, count: held.count } };
}
