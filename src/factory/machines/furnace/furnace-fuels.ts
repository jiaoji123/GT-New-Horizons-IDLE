export const FURNACE_INPUT_DRAWER = "furnace-drawer-input";
export const FURNACE_OUTPUT_DRAWER = "furnace-drawer-output";
import { solidFuelById, solidFuels } from "../../power/solid-fuels";
import type { IndexedResource } from "../../../items/types";
import type { ResourceAmount } from "../../../recipes/types";
export const FURNACE_FUEL_SLOT = "special:furnace-fuel";
export const FURNACE_FUEL_RESOURCE = "fzgtnh:solid-furnace-fuel";
export const BLAST_FURNACE_ITEM = "etfuturum:blast_furnace";
export const BLAST_FURNACE_MAP = "Et Futurum Blast Furnace";
export const furnaceRecipeMap = (itemId?: string) => itemId === BLAST_FURNACE_ITEM ? BLAST_FURNACE_MAP : "Furnace";
export const isFurnace = (itemId = "minecraft:furnace") => itemId === "minecraft:furnace" || itemId === BLAST_FURNACE_ITEM;
export function fuelSeconds(resource: IndexedResource | undefined, itemId?: string) {
  if (resource?.kind !== "item" || typeof resource.id !== "string") return 0;
  const ticks = solidFuelById(resource.id)?.burnTicks ?? 0;
  return (itemId === BLAST_FURNACE_ITEM ? Math.floor(ticks / 2) : ticks) / 20;
}
export const furnaceFuelIds = solidFuels.map((fuel) => fuel.resource.id.replace(/@0$/, ""));
export const coalPlaceholder: ResourceAmount = {
  kind: "item",
  id: "minecraft:coal",
  displayName: "Coal",
  translatedName: "煤炭",
  iconPath: "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/coal-9b326b424bbc.png",
  recipeCount: 0,
  amount: 1,
};
const solidFuelPort: ResourceAmount = {
  ...coalPlaceholder,
  id: FURNACE_FUEL_RESOURCE,
  displayName: "Fuel",
  translatedName: "燃料",
  alternatives: furnaceFuelIds.map((id) => ({
    kind: "item",
    id,
    amount: 1,
    recipeCount: 0,
  })),
};
export function fuelPortResource(id?: string): ResourceAmount {
  return id ? { ...coalPlaceholder, id, displayName: id, translatedName: undefined } : solidFuelPort;
}
