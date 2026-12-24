import type { Inventory, Stack } from "./model";
import { insertStack } from "../recipes/crafting/craft";
import { chineseResourceName } from "../localization/resource-names";
import { resourceLabel, type IndexedResource } from "../items/types";
import recipes from "./fluid-container-recipes.json";

const capacities = [8_000, 512_000, 32_000, 64_000, 128_000, 2_048_000, 8_192_000, 32_768_000, 131_072_000];
const capacityById = new Map(capacities.map((capacity, index) => [`gregtech:gt.metaitem.01@${32405 + index}`, capacity]));
const itemData: Readonly<Record<string, Partial<IndexedResource> | undefined>> = recipes.items;
const fills = new Map(recipes.fills.map(([empty, fluid, full]) => [`${empty}/${fluid}`, full]));
const drains = new Map(recipes.fills.map(([empty, fluid, full]) => [`${full}/${fluid}`, empty]));
const fluidByFilledContainer = new Map(recipes.fills.map(([, fluid, full]) => [full, fluid]));
// Both steam IDs produce the same IC2 cell. Empty the shared cell into standard steam.
fluidByFilledContainer.set("ic2:itemcellempty@14", "steam");
const PREFIX = "fzgtnh:contained-fluid:";

export const largeFluidCellCapacity = (resource: IndexedResource) => capacityById.get(resource.id);

export function containedFluid(resource: IndexedResource) {
  const capacity = largeFluidCellCapacity(resource);
  if (!capacity || !resource.nbt?.startsWith(PREFIX)) return;
  try {
    const data = JSON.parse(resource.nbt.slice(PREFIX.length)) as {
      id: string;
      name: string;
      amount: number;
      dominantColor?: string;
      iconPath?: string;
    };
    if (typeof data.id === "string" && typeof data.name === "string" &&
        Number.isSafeInteger(data.amount) && data.amount > 0 && data.amount <= capacity) return data;
  } catch {
    return;
  }
}

export function fluidInContainer(resource: IndexedResource): IndexedResource | undefined {
  if (resource.kind !== "item") return;
  const content = containedFluid(resource);
  const id = content?.id ?? (resource.nbt ? undefined : fluidByFilledContainer.get(resource.id));
  if (id) return {
    id, kind: "fluid", recipeCount: 0, displayName: content?.name,
    dominantColor: typeof content?.dominantColor === "string" ? content.dominantColor : undefined,
    iconPath: typeof content?.iconPath === "string" ? content.iconPath : undefined,
  };
}

export function craftingContainerFluid(itemId: string, emptyId: string) {
  const id = fluidByFilledContainer.get(itemId);
  return id && drains.get(itemId + "/" + id) === emptyId ? { id, amount: 1000 } : undefined;
}

function containerItem(id: string): IndexedResource {
  const item = { ...itemData[id], kind: "item", id, recipeCount: 0 };
  return { ...item, translatedName: chineseResourceName(item) };
}

export const fluidTransferSide = (side: "inputs" | "outputs", stored: number, right: boolean) =>
  side === "inputs" && stored > 0 && right ? "outputs" : side;

export function transferFluidContainer(
  bag: Inventory,
  side: "inputs" | "outputs",
  fluid: IndexedResource,
  stored: number,
  inputCapacity: number,
) {
  const held = bag.held;
  if (!held || held.resource.kind !== "item" || fluid.kind !== "fluid") return;
  const item = held.resource;
  const capacity = largeFluidCellCapacity(item);
  const content = containedFluid(item);
  let converted: IndexedResource;
  let moved: number;

  if (side === "outputs") {
    if (capacity) {
      if ((item.nbt && !content) || (content && content.id !== fluid.id)) return;
      moved = Math.min(Math.floor(stored), capacity - (content?.amount ?? 0));
      if (moved <= 0) return;
      const data = {
        id: fluid.id,
        name: fluid.translatedName ?? chineseResourceName(fluid) ?? resourceLabel(fluid),
        amount: (content?.amount ?? 0) + moved,
        dominantColor: fluid.dominantColor ?? content?.dominantColor,
        iconPath: fluid.iconPath ?? content?.iconPath,
      };
      converted = { ...item, nbt: PREFIX + JSON.stringify(data) };
    } else {
      const full = fills.get(`${item.id}/${fluid.id}`);
      if (!full || item.nbt || stored < 1000) return;
      moved = 1000;
      converted = containerItem(full);
    }
  } else {
    const room = Math.floor(inputCapacity - stored);
    if (content?.id === fluid.id) {
      moved = Math.min(room, content.amount);
      if (moved <= 0) return;
      const left = content.amount - moved;
      converted = { ...item, nbt: left ? PREFIX + JSON.stringify({ ...content, amount: left }) : undefined };
    } else {
      const empty = drains.get(`${item.id}/${fluid.id}`);
      if (!empty || item.nbt || room < 1000) return;
      moved = 1000;
      converted = containerItem(empty);
    }
  }

  const updated = { ...bag, held: { ...held, resource: converted, count: 1 } };
  if (held.count > 1) {
    updated.slots = bag.slots.slice();
    if (!insertStack(updated, { ...converted, amount: 1 })) return;
    updated.held = { ...held, count: held.count - 1 };
  }
  return { inventory: updated, volume: stored + (side === "inputs" ? moved : -moved) };
}
