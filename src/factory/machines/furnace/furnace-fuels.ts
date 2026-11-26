import { solidFuelById, solidFuels } from "../../power/solid-fuels";
import type { IndexedResource } from "../../../items/types";
import type { ResourceAmount } from "../../../recipes/types";
export const FURNACE_FUEL_SLOT = "special:furnace-fuel";
export const FURNACE_FUEL_RESOURCE = "fzgtnh:solid-furnace-fuel";
export const isFurnace = (itemId = "minecraft:furnace") => itemId === "minecraft:furnace";
export function fuelSeconds(resource: IndexedResource | undefined) {
  if (resource?.kind !== "item" || typeof resource.id !== "string") return 0;
  return (solidFuelById(resource.id)?.burnTicks ?? 0) / 20;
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
