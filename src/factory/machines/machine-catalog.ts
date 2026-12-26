import neiControllers from "./construction/nei-controller-catalog.json";
import layouts from "./multiblock-layouts.json";
import { getMachineStructureArt } from "../../original/structure-art";
import { electricMachineDefinition } from "../energy/model";
import { powerDeviceKind, POWER_DEVICE_ITEMS } from "../energy/power-devices";
import type { IndexedResource } from "../../items/types";
import type { MachineProfile } from "./machine-recipes";
import { SEED_GENERATOR_MAP, SEED_GENERATOR_IDS } from "../agriculture/breeding/seed-generator";
import { steamMachine } from "./steam-machines";
export const STEAM_PURIFIER_ITEM = "gregtech:gt.blockmachines@31082";

export interface MachineCatalogEntry extends MachineProfile {
  resource: IndexedResource;
}
export function buildMachineCatalog(
  maps: Array<{ recipeMap: string; resource: IndexedResource }>,
  handlers: Array<{
    familyId: string;
    resource: IndexedResource;
    tiers?: Array<{ resource: IndexedResource }>;
  }>,
  resources: IndexedResource[],
  supportedMaps: string[],
): MachineCatalogEntry[] {
  const additional: Readonly<Record<string, string>> = neiControllers.additional;
  const replaced: Readonly<Record<string, string>> = neiControllers.replaced;
  const norm = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const byId = new Map(resources.map((resource) => [resource.id, resource]));
  const catalog = new Map<string, MachineCatalogEntry>();
  const add = (resource: IndexedResource, recipeMaps: string[], structureArt?: string) => {
    recipeMaps = [
      ...new Set([...recipeMaps, ...(steamMachine(resource.id)?.maps ?? []), ...(electricMachineDefinition(resource.id)?.recipeMaps ?? [])]),
    ].filter((map) => supportedMaps.includes(map) || map === SEED_GENERATOR_MAP);
    if (resource.kind !== "item" || (!recipeMaps.length && !powerDeviceKind(resource.id) && !additional[resource.id])) return;
    const hydrated = { ...resource, ...byId.get(resource.id) };
    const previous = catalog.get(resource.id);
    catalog.set(resource.id, {
      itemId: resource.id,
      label: hydrated.translatedName || hydrated.displayName || resource.id,
      resource: hydrated,
      structureArt: structureArt ?? previous?.structureArt,
      recipeMaps: [...new Set([...(previous?.recipeMaps || []), ...recipeMaps])],
    });
  };
  for (const entry of maps)
    if (supportedMaps.includes(entry.recipeMap)) {
      const handler = handlers.find((handler) => handler.resource.id === entry.resource.id);
      add(entry.resource, [entry.recipeMap], getMachineStructureArt(handler?.familyId));
    }
  for (const handler of handlers) {
    const recipeMaps = maps
      .filter(
        (entry) =>
          entry.resource.id === handler.resource.id ||
          norm(entry.recipeMap) === norm(handler.familyId) ||
          (handler.familyId === "electric-furnace" && entry.recipeMap === "Furnace"),
      )
      .map((entry) => entry.recipeMap)
      .filter((map) => supportedMaps.includes(map));
    const art = getMachineStructureArt(handler.familyId);
    add(handler.resource, recipeMaps, art);
    for (const tier of handler.tiers || []) add(tier.resource, recipeMaps, art);
  }
  for (const [id, layout] of Object.entries(layouts)) {
    if (!("recipeMaps" in layout) || !layout.recipeMaps?.length) continue;
    const resource = byId.get(id);
    const handler = handlers.find((entry) => entry.resource.id === id);
    if (resource) add(resource, layout.recipeMaps, getMachineStructureArt(handler?.familyId));
  }
  for (const resource of resources) {
    if (steamMachine(resource.id) && !catalog.has(resource.id)) add(resource, []);
  }
  for (const id of SEED_GENERATOR_IDS) add(byId.get(id) ?? { id, kind: "item", recipeCount: 0 }, [SEED_GENERATOR_MAP]);
  for (const id of POWER_DEVICE_ITEMS) {
    const resource = byId.get(id);
    if (resource) add(resource, []);
  }
  for (const [id, displayName] of Object.entries(additional)) {
    if (!catalog.has(id)) add(byId.get(id) ?? { id, displayName, kind: "item", recipeCount: 0 }, []);
  }
  for (const [oldId, newId] of Object.entries(replaced)) {
    const old = catalog.get(oldId);
    const current = catalog.get(newId);
    if (old && current) add(current.resource, old.recipeMaps);
  }
  return [...catalog.values()].sort((a, b) => a.label.localeCompare(b.label, "zh-CN"));
}
