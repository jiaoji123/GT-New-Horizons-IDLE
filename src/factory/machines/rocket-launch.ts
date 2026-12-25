import { SPACE_DIMENSIONS, newExpedition, switchDimension, type SpaceDimension } from "../../exploration/world/world";
import type { Inventory } from "../../inventory/model";
import { nasaResourceMatches, rocketPages } from "../../recipes/nasa/model";
import { fluidTransferSide, transferFluidContainer } from "../../inventory/fluid-containers";
import { chineseResourceName } from "../../localization/resource-names";
import type { MachineNode } from "./MachineCard";

export const LAUNCH_ART = "/power-art/rocket-launch-platform.png";
export const LAUNCH_PAD = "galacticraftcore:tile.landingpad";
export const FUEL_LOADER = "galacticraftcore:tile.fuelloader";
export const isLaunchPad = (id?: string) => id === LAUNCH_PAD || id === FUEL_LOADER;
export const LAUNCH_OPEN_MAP = "fzgtnh:rocket-arrival";
export const LAUNCH_TANK = 12000;
export const LAUNCH_FUELS = ["fluid.rocketfuelmixb", "nitrofuel", "fluid.rocketfuelmixd", "fluid.rocketfuelmixc", "fluid.rocketfuelmixa"] as const;
export type LaunchFuel = typeof LAUNCH_FUELS[number];
const LEGACY_LAUNCH_FUEL = "rocket_fuel";
type StoredLaunchFuel = LaunchFuel | typeof LEGACY_LAUNCH_FUEL;
export const validLaunchFuel = (fuel: StoredLaunchFuel) => fuel === LEGACY_LAUNCH_FUEL || LAUNCH_FUELS.some((entry) => entry === fuel);
const maxTierByFuel: Record<StoredLaunchFuel, number> = {
  rocket_fuel: 8, "fluid.rocketfuelmixa": 8, "fluid.rocketfuelmixb": 2,
  "fluid.rocketfuelmixc": 6, "fluid.rocketfuelmixd": 4, nitrofuel: 2,
};
export const acceptsLaunchFuel = (tier: number, fuel: StoredLaunchFuel) => tier > 0 && tier <= maxTierByFuel[fuel];
const tankByTier = [0, 1000, 1500, 1500, 2000, 2300, 2300, 2300, 2300];
const tierByDestination: Partial<Record<SpaceDimension, number>> = {
  rb: 3, ra: 5, mo: 1, ma: 2, ph: 2, de: 2, as: 3, ce: 3, eu: 3, ga: 3, ca: 3,
  me: 4, ve: 4, io: 4, en: 5, ti: 5, mi: 5, ob: 5, pr: 6, tr: 6,
  pl: 7, kb: 7, ha: 7, mm: 7, cb: 8, bc: 8, be: 8, bf: 8, te: 8, vb: 8,
  an: 9, ea: 9, ho: 9, mb: 9, mh: 9, np: 9, se: 9,
};

export function mountedRocketTier(rocket?: Inventory["held"]) {
  return rocket ? rocketPages.find((page) =>
    page.recipes.some((recipe) => nasaResourceMatches(rocket.resource, recipe.output)))?.tier ?? 0 : 0;
}

export const launchDestinationTier = (destination: SpaceDimension) => tierByDestination[destination] ?? 0;
export const spaceDestinationsByTier = [...SPACE_DIMENSIONS].sort((a, b) =>
  (launchDestinationTier(a) || Infinity) - (launchDestinationTier(b) || Infinity));
export const launchDestinations = (tier: number) => spaceDestinationsByTier.filter((dimension) => {
  const required = launchDestinationTier(dimension);
  return required > 0 && required <= tier;
});

// The in-game rocket burns fuel during ascent, before its destination is chosen.
// For direct canvas travel, charge the full tank of the minimum tier that reaches the destination.
export const launchVolume = (destination: SpaceDimension | "") =>
  destination ? tankByTier[launchDestinationTier(destination)] ?? 0 : 0;
const activeLaunchFuel = (data: MachineNode["data"]): StoredLaunchFuel => {
  if (data.launchFuel && data.launchFuel !== LEGACY_LAUNCH_FUEL) return data.launchFuel;
  return (data.boiler?.inputs?.[`fluid:${LEGACY_LAUNCH_FUEL}`] ?? 0) > 0 ? LEGACY_LAUNCH_FUEL : LAUNCH_FUELS[0];
};
export const launchFuelKey = (data: MachineNode["data"]) => `fluid:${activeLaunchFuel(data)}`;
export const launchFuelOptionLabel = (id: StoredLaunchFuel) => {
  const name = id === "nitrofuel" ? "高十六烷值柴油单元" : chineseResourceName({ id, kind: "fluid" }) ?? id;
  return `${name}·最高${maxTierByFuel[id]}阶`;
};
export const LAUNCH_ENERGY_CAPACITY = 2440;
export const LAUNCH_ENERGY_COST = LAUNCH_ENERGY_CAPACITY / 2;
export const launchEnergy = (data: MachineNode["data"]) => ({
  tier: 1, amps: 1, stored: data.energy?.stored ?? 0, hatchCapacity: LAUNCH_ENERGY_CAPACITY,
});

export function flyRocket(node: MachineNode, inventory: Inventory, destination: SpaceDimension) {
  if (!isLaunchPad(node.data.machineItemId) || node.data.pendingConstruction) return;
  const tier = mountedRocketTier(node.data.launchRocket);
  const requiredTier = launchDestinationTier(destination);
  if (tier < requiredTier || !acceptsLaunchFuel(requiredTier, activeLaunchFuel(node.data))) return;
  const key = launchFuelKey(node.data);
  const boiler = node.data.boiler;
  const fuel = boiler?.inputs?.[key] ?? 0;
  const energy = launchEnergy(node.data);
  const volume = launchVolume(destination);
  const cost = LAUNCH_ENERGY_COST;
  if (!boiler || fuel < volume || energy.stored < cost) return;
  const world = inventory.expedition ?? newExpedition(Math.floor(Math.random() * 0x7fffffff));
  const expedition = switchDimension({
    ...world, spaceUnlocked: [...new Set([...(world.spaceUnlocked ?? []), destination])],
  }, destination);
  return {
    node: { ...node, data: { ...node.data, energy: { ...energy, stored: energy.stored - cost },
      boiler: { ...boiler, inputs: { ...boiler.inputs, [key]: fuel - volume } } } },
    inventory: { ...inventory, expedition },
  };
}

export type LaunchAction = { kind: "rocket" } | { kind: "fuel"; fuel: LaunchFuel } |
  { kind: "fluid"; right: boolean } | { kind: "launch"; destination: SpaceDimension };

export function launchFuelResource(data: MachineNode["data"]) {
  const resource = { id: activeLaunchFuel(data), kind: "fluid" as const, recipeCount: 0 };
  return { ...resource, displayName: chineseResourceName(resource) ?? resource.id };
}

export function applyLaunchAction(node: MachineNode, inventory: Inventory, action: LaunchAction) {
  if (!isLaunchPad(node.data.machineItemId) || node.data.pendingConstruction || node.data.awaitingDevice || !action) return;
  if (action.kind === "launch") return flyRocket(node, inventory, action.destination);
  const data = node.data;
  const key = launchFuelKey(data);
  const boiler = data.boiler;
  const stored = boiler?.inputs?.[key] ?? 0;
  if (action.kind === "fuel") {
    if (stored || !LAUNCH_FUELS.includes(action.fuel) || action.fuel === data.launchFuel) return;
    return { node: { ...node, data: { ...data, launchFuel: action.fuel } }, inventory };
  }
  if (action.kind === "fluid") {
    if (typeof action.right !== "boolean") return;
    const moved = transferFluidContainer(inventory, fluidTransferSide("inputs", stored, action.right),
      launchFuelResource(data), stored, LAUNCH_TANK);
    if (!moved) return;
    return { node: { ...node, data: { ...data, boiler: {
      fuelRemaining: 0, fuelTotal: 0, waterDebt: 0, outputs: {}, ...boiler, inputs: { ...boiler?.inputs, [key]: moved.volume },
    } } }, inventory: moved.inventory };
  }
  if (action.kind !== "rocket") return;
  const held = inventory.held;
  if (!held && data.launchRocket)
    return { node: { ...node, data: { ...data, launchRocket: undefined } },
      inventory: { ...inventory, held: data.launchRocket } };
  if (!held || data.launchRocket || !mountedRocketTier(held)) return;
  return {
    node: { ...node, data: { ...data, launchRocket: { ...held, count: 1 } } },
    inventory: { ...inventory, held: held.count > 1 ? { ...held, count: held.count - 1 } : null },
  };
}
