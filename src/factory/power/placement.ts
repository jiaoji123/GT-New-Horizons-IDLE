import type { MachineNode } from "../machines/MachineCard";
import type { PickedPowerSource } from "./PowerPicker";
import { ADVANCED_SOLAR_BOILER, NON_RECIPE_GROUPS, NON_RECIPE_SOURCES, ROCKET_GENERATOR_VARIANTS } from "./non-recipe-sources";
import { generatorFlow, nonRecipeEnergy } from "./generator";
import { boilerFlow, defaultBoilerState } from "./boiler";
import { powerDeviceKind } from "../energy/power-devices";
import { chineseResourceName } from "../../localization/resource-names";
import { railcraftFirebox, RAILCRAFT_BOILER_ID } from "./railcraft-structure";

const pendingLists = new WeakMap<typeof fetch, Promise<PickedPowerSource[]>>();

export function loadPowerPlacementChoices(request = fetch) {
  const cached = pendingLists.get(request);
  if (cached) return cached;
  const promise = request("/api/power-sources").then(async (response) => {
    if (!response.ok) throw new Error("非配方机器列表读取失败");
    const { sources }: { sources: PickedPowerSource[] } = await response.json();
    return sources;
  }).catch((error) => {
    pendingLists.delete(request);
    throw error;
  });
  pendingLists.set(request, promise);
  return promise;
}

export function powerChoiceForItem(itemId: string, sources: readonly PickedPowerSource[] = NON_RECIPE_SOURCES): PickedPowerSource | undefined {
  const device = powerDeviceKind(itemId);
  if (device && device !== "generator") return;
  if (device === "generator") {
    return sources.find((entry) => entry.id === "combustion-generator" && entry.itemId === itemId) ??
      NON_RECIPE_SOURCES.find((entry) => entry.id === "combustion-generator");
  }
  if (railcraftFirebox(itemId)) {
    const source = sources.find((entry) => entry.id === RAILCRAFT_BOILER_ID) ??
      NON_RECIPE_SOURCES.find((entry) => entry.id === RAILCRAFT_BOILER_ID)!;
    return { ...source, itemId, resource: source.itemId === itemId ? source.resource : undefined };
  }
  if (itemId === ADVANCED_SOLAR_BOILER) {
    const simple = NON_RECIPE_SOURCES.find((source) => source.id === "solar-boiler")!;
    return { ...simple, itemId, name: "进阶太阳能锅炉" };
  }
  const rocket = ROCKET_GENERATOR_VARIANTS.find((variant) => variant.itemId === itemId);
  if (rocket) {
    const definition = sources.find((source) => source.id === "rocket-fuel-generator")
      ?? NON_RECIPE_SOURCES.find((source) => source.id === "rocket-fuel-generator")!;
    const found = definition.variants?.find((variant) => variant.itemId === itemId);
    return { ...definition, ...rocket, resource: found?.resource };
  }
  const exact = sources.find((source) => source.itemId === itemId);
  if (exact) return exact;
  for (const source of sources) {
    const variant = source.variants?.find((entry) => entry.itemId === itemId);
    if (variant) return { ...source, ...variant };
  }
}

export function powerPlacementData(source: PickedPowerSource): MachineNode["data"] {
  const firebox = railcraftFirebox(source.itemId);
  const nonRecipe = {
    sourceId: source.id,
    group: NON_RECIPE_GROUPS.find((entry) => entry.id === source.group)?.zh ?? source.group,
    tier: source.tier,
    name: source.name,
  };
  return {
    title: firebox ? (firebox === "solid" ? "Railcraft 固态燃料锅炉" : "Railcraft 液态燃料锅炉")
      : source.resource?.translatedName ||
      (source.itemId && chineseResourceName({ id: source.itemId, kind: "item", displayName: source.name })) ||
      source.resource?.displayName || source.name,
    machineItemId: source.itemId,
    nonRecipe,
    ...(generatorFlow(source.id) ? boilerFlow(source.id) ? { boiler: defaultBoilerState() }
      : { energy: nonRecipeEnergy(nonRecipe) } : {}),
  };
}
