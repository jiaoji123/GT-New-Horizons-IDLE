import { cleanroomElectricInput, cleanroomEnergy } from "../machines/cleanroom";
import { CLEANROOM } from "../machines/construction/spatial";
import { isLaunchPad, launchEnergy } from "../machines/rocket-launch";
import { rocketBatch, rocketOutputEUt } from "../power/planner/sources/engines";
import { powerPlannerData } from "../power/planner/planner-data";
import { CHEMICAL_ENGINE_SOURCE, chemicalDynamo } from "../power/chemical-dynamo";
import fuels from "./generator-fuels.json";
import { constructionHatchParts, machineHatchPartCounts } from "../machines/construction/construction";
import { productionEnergy, productionInputAmps, type ProductionDraw } from "./production-power";
import { MAX_MACHINE_AMPS, VOLTAGES, energyCapacity, isElectricMachine, type EnergyState } from "./model";
import { generatorSlotKey, nonRecipeEnergy, nonRecipeGenerator, sourcePowerDemand, STEAM_TURBINE_MINIMUM_EU } from "../power/generator";
import type { MachineNode } from "../machines/MachineCard";
import { LITHIUM_CAPACITY } from "./battery-data";
export const POWER_DEVICE_ITEMS = [
  "gregtech:gt.blockmachines@1110",
  "gregtech:gt.blockmachines@161",
  "gregtech:gt.blockmachines@21",
] as const;
export type PowerDeviceKind = "generator" | "battery" | "transformer";
export function powerDeviceKind(itemId?: string): PowerDeviceKind | undefined {
  return itemId === POWER_DEVICE_ITEMS[0]
    ? "generator"
    : itemId === POWER_DEVICE_ITEMS[1]
      ? "battery"
      : itemId === POWER_DEVICE_ITEMS[2]
        ? "transformer"
        : undefined;
}
export const GENERATOR_FUELS = fuels;
const maxGeneratorFuelEU = Math.max(...fuels.map((entry) => entry.eu));
export const fuelDefinition = (id: string) => fuels.find((fuel) => fuel.inputId === id);
export interface PowerDeviceState {
  kind: PowerDeviceKind;
  enabled: boolean;
  stored: number;
  stepUp: boolean;
  batteryInstalled: boolean;
  fuelId: string;
  fuelCount: number;
  emptyCount: number;
  fuelRemaining: number;
  fuelTotal: number;
  burnTicks?: number;
}
export const defaultPowerDevice = (itemId: string): PowerDeviceState => ({
  kind: powerDeviceKind(itemId)!,
  enabled: true,
  stored: 0,
  stepUp: false,
  batteryInstalled: false,
  fuelId: "gregtech:gt.metaitem.01@30707",
  fuelCount: 0,
  emptyCount: 0,
  fuelRemaining: 0,
  fuelTotal: 0,
});
export const deviceCapacity = (state: PowerDeviceState, copies = 1) =>
  state.kind === "generator"
    ? Math.max(3072 * copies, state.stored)
    : state.kind === "battery"
      ? state.batteryInstalled
        ? LITHIUM_CAPACITY
        : 0
      : 1024;
export function validPowerDevice(value: unknown, itemId?: string, copies = 1): value is PowerDeviceState {
  if (!value || typeof value !== "object") return false;
  const v = value as PowerDeviceState,
    fuel = fuelDefinition(v.fuelId);
  return (
    !!powerDeviceKind(itemId) &&
    v.kind === powerDeviceKind(itemId) &&
    typeof v.enabled === "boolean" &&
    typeof v.stepUp === "boolean" &&
    typeof v.batteryInstalled === "boolean" &&
    Number.isFinite(v.stored) &&
    v.stored >= 0 &&
    v.stored <= (v.kind === "generator"
      ? (maxGeneratorFuelEU + 3072) * copies : deviceCapacity(v, copies)) &&
    (v.burnTicks === undefined || (Number.isInteger(v.burnTicks) && v.burnTicks >= 0 && v.burnTicks < 10)) &&
    !!fuel &&
    Number.isInteger(v.fuelCount) &&
    v.fuelCount >= 0 &&
    v.fuelCount <= 64 * copies &&
    Number.isInteger(v.emptyCount) &&
    v.emptyCount >= 0 &&
    v.emptyCount <= 64 * copies &&
    Number.isFinite(v.fuelRemaining) &&
    v.fuelRemaining >= 0 &&
    Number.isFinite(v.fuelTotal) &&
    v.fuelTotal >= v.fuelRemaining &&
    v.fuelTotal <= fuel.eu &&
    (v.kind === "generator" ||
      (v.fuelCount === 0 && v.emptyCount === 0 && v.fuelRemaining === 0 && v.fuelTotal === 0)) &&
    (v.kind === "battery" || !v.batteryInstalled)
  );
}
export interface ElectricPort {
  tier: number;
  packetVoltage?: number;
  amps: number;
  capacity: number;
  stored: number;
  reserve: number;
  active: boolean;
  infinite?: boolean;
  /** Continuous generator output in EU/t, before wire and receiver limits. */
  outputLimit?: number;
}
/** The buffer used for non-recipe machines that draw EU while producing material. */
export function sourceInputEnergy(data: MachineNode["data"]) {
  if (data.machineItemId === CLEANROOM) return cleanroomEnergy(data);
  if (isLaunchPad(data.machineItemId)) return launchEnergy(data);
  if (!sourcePowerDemand(data.nonRecipe)) return;
  if (data.debugTuning) return productionEnergy(data);
  return sourceHatchEnergy(data, "energy") ?? nonRecipeEnergy(data.nonRecipe, data.energy, data.aePatterns?.copies);
}

export function sourceInputAmps(data: MachineNode["data"], energy: EnergyState) {
  if (data.debugTuning) return productionInputAmps(data);
  if (energy.hatchCapacity !== undefined) return energy.amps ?? 1;
  return Math.max(1, Math.ceil(sourcePowerDemand(data.nonRecipe) / VOLTAGES[energy.tier]));
}

export function electricInput(node: MachineNode, draw?: ProductionDraw): ElectricPort | undefined {
  if (node.data.awaitingDevice || node.data.pendingConstruction) return;
  if (node.data.machineItemId === CLEANROOM) return cleanroomElectricInput(node.data);
  if (isLaunchPad(node.data.machineItemId)) {
    const energy = launchEnergy(node.data);
    return { ...energy, capacity: energy.hatchCapacity, reserve: 0, active: true };
  }
  if (node.data.nonRecipe) {
    const energy = sourceInputEnergy(node.data);
    if (!energy) return;
    const amps = sourceInputAmps(node.data, energy);
    return { tier: energy.tier, amps, capacity: energyCapacity(energy), stored: energy.stored, reserve: 0,
      active: !node.data.nonRecipePaused && !node.data.powerShutdown };
  }
  const device =
    node.data.powerDevice ??
    (powerDeviceKind(node.data.machineItemId)
      ? defaultPowerDevice(node.data.machineItemId!)
      : undefined);
  if (device) {
    if (device.kind === "generator") return;
    if (device.kind === "battery")
      return {
        tier: 1,
        amps: 2,
        stored: device.stored,
        capacity: deviceCapacity(device),
        reserve: 0,
        active: device.enabled && device.batteryInstalled,
      };
    return {
      tier: device.stepUp ? 1 : 2,
      amps: device.stepUp ? 5 : 2,
      stored: device.stored,
      capacity: 1024,
      reserve: 128,
      active: device.enabled,
    };
  }
  if (!isElectricMachine(node.data.machineItemId)) return;
  const energy = productionEnergy(node.data);
  return {
    tier: energy.tier,
    amps: productionInputAmps(node.data, draw),
    stored: energy.stored,
    capacity: energyCapacity(energy),
    reserve: 0,
    active: true,
  };
}
function sourceHatches(data: MachineNode["data"], role: "energy" | "dynamo") {
  if (!data.machineItemId || (!data.installedStructure && !data.spatialBuild)) return [];
  return constructionHatchParts(data.machineItemId, data.installedStructure,
    machineHatchPartCounts(data), data.constructionQuantities).filter(({ hatch }) => hatch.role === role);
}

function sourceHatchEnergy(data: MachineNode["data"], role: "energy" | "dynamo") {
  const hatches = sourceHatches(data, role);
  if (!hatches.length) return;
  // An aggregate port services only the hatches of its voltage.
  const tier = Math.max(...hatches.map(({ hatch }) => hatch.tier));
  const rated = hatches.filter(({ hatch }) => hatch.tier === tier);
  const amps = Math.min(MAX_MACHINE_AMPS, rated.reduce((total, { hatch, count }) =>
    total + count * ((role === "energy" ? hatch.maxAmps : hatch.ratedAmps) ?? 1), 0));
  const hatchCapacity = Math.min(Number.MAX_SAFE_INTEGER, rated.reduce((total, { hatch, count }) => total + count * hatch.capacity, 0));
  if (amps <= 0 || hatchCapacity <= 0) return;
  return { tier, amps, hatchCapacity, stored: Math.min(data.energy?.stored ?? 0, hatchCapacity) };
}

// The canvas has one output port. As with cable output, use the highest installed voltage.
export function rocketLaserDynamo(data: MachineNode["data"]) {
  if (data.nonRecipe?.sourceId !== "large-rocket-engine") return;
  const hatches = sourceHatches(data, "dynamo");
  const tier = Math.max(...hatches.map(({ hatch }) => hatch.tier));
  const active = hatches.filter(({ hatch }) => hatch.tier === tier);
  if (!active.length || active.some(({ hatch }) => hatch.family !== "激光动力仓")) return;
  const ratedAmps = active.reduce((sum, { hatch, count }) => sum + (hatch.ratedAmps ?? 1) * count, 0);
  return { tier, ratedAmps, copies: 1, limitPerMachine: VOLTAGES[tier] * ratedAmps };
}

function sourceNeedsDynamo(data: MachineNode["data"]) {
  return data.machineItemId?.startsWith("gregtech:") === true &&
    !!(data.installedStructure || data.spatialBuild);
}

// GTNH's multiblock output check sums maxEUOutput × maxAmperesOut across valid dynamos.
export function sourceDynamoLimit(data: MachineNode["data"]) {
  if (!sourceNeedsDynamo(data)) return Infinity;
  if (data.nonRecipe?.sourceId === CHEMICAL_ENGINE_SOURCE) {
    const hatch = chemicalDynamo(data);
    return hatch ? hatch.limitPerMachine * hatch.copies : 0;
  }
  return sourceHatches(data, "dynamo").reduce((total, { hatch, count }) =>
    total + Math.min(Number.MAX_SAFE_INTEGER, VOLTAGES[hatch.tier] * (hatch.maxAmps ?? hatch.ratedAmps ?? 1)) * count, 0);
}

export function sourceDynamoProblem(data: MachineNode["data"], rated: number) {
  if (!(rated > 0) || !sourceNeedsDynamo(data)) return;
  const limit = sourceDynamoLimit(data);
  if (limit <= 0) return "缺少可用动力仓";
  // These engines use their own fuel-cycle calculation or intentionally cap output to the dynamos.
  const id = data.nonRecipe?.sourceId;
  if (id === "large-rocket-engine") {
    if (data.boiler?.engineCycle?.fault !== "dynamo") return;
    const model = nonRecipeGenerator(data.nonRecipe);
    const fuel = model?.inputs[0];
    if (!fuel) return;
    const density = powerPlannerData.rocketFuels.find(({ name }) => name === fuel.name)?.euPerLiter ?? 0;
    const hydrogen = model?.inputs.find(({ name }) => name === "Liquid Hydrogen");
    const stock = data.boiler.inputs;
    const copies = data.aePatterns?.copies ?? 1;
    const available = Math.floor((stock[generatorSlotKey(fuel.resource)] ?? 0) / copies);
    const boosted = !!hydrogen && (stock[generatorSlotKey(hydrogen.resource)] ?? 0) >= copies;
    const batch = rocketBatch(available, density, boosted);
    if (!batch) return;
    rated = rocketOutputEUt(batch.power) * copies;
  }
  if (id === CHEMICAL_ENGINE_SOURCE) {
    if (data.boiler?.engineCycle?.fault === "dynamo" || data.boiler?.engineCycle?.fault === "dynamo-warmup")
      return `动力仓功率不足 · 当前额定 ${limit.toLocaleString()} EU/t`;
    return;
  }
  if (id === "large-neutralization-engine") return;
  if (rated > limit)
    return `动力仓功率不足 · 最低要求 ${Math.ceil(rated).toLocaleString()} EU/t，当前额定 ${limit.toLocaleString()} EU/t`;
}

export function sourceOutputEnergy(data: MachineNode["data"]): EnergyState {
  if (data.nonRecipe?.sourceId === CHEMICAL_ENGINE_SOURCE) {
    const hatch = chemicalDynamo(data);
    return hatch ? { tier: hatch.tier, amps: hatch.amps, hatchCapacity: hatch.hatchCapacity,
      stored: Math.min(hatch.hatchCapacity, data.energy?.stored ?? 0) }
      : { ...nonRecipeEnergy(data.nonRecipe), amps: 0, hatchCapacity: 0 };
  }
  const copies = data.aePatterns?.copies ?? 1;
  const hatch = sourceHatchEnergy(data, "dynamo");
  if (hatch) return hatch;
  const energy = nonRecipeEnergy(data.nonRecipe, data.energy, copies);
  return sourceNeedsDynamo(data) ? { ...energy, amps: 0, hatchCapacity: 0 } : energy;
}

export function sourceOutputAmps(energy: EnergyState, euPerTick: number) {
  const rated = Math.max(1, Math.ceil(euPerTick / VOLTAGES[energy.tier]));
  return energy.hatchCapacity === undefined ? rated : Math.min(energy.amps ?? rated, rated);
}

export function electricOutput(node: MachineNode): ElectricPort | undefined {
  if (node.data.awaitingDevice || node.data.pendingConstruction) return;
  const debug = node.data.debugPower;
  if (debug)
    return {
      tier: debug.tier,
      amps: debug.amps,
      capacity: 0,
      stored: 0,
      reserve: 0,
      infinite: true,
      active: debug.enabled,
    };
  const nonRecipe = nonRecipeGenerator(node.data.nonRecipe);
  if (node.data.nonRecipe && nonRecipe) {
    if (nonRecipe.euPerTick <= 0) return;
    const turbine = node.data.nonRecipe.sourceId === "steam-turbine";
    const copies = node.data.aePatterns?.copies ?? 1;
    const energy = sourceOutputEnergy(node.data);
    if (energy.amps === 0) return;
    const rtg = node.data.nonRecipe.sourceId === "rtg";
    const egg = node.data.nonRecipe.sourceId === "magic-energy-absorber" && nonRecipe.inputs.some((flow) => flow.retained);
    const reserve = turbine || rtg || egg ? STEAM_TURBINE_MINIMUM_EU * copies : 0;
    const cycle = node.data.boiler?.engineCycle;
    const actual = !cycle ? 0 : node.data.nonRecipe.sourceId === "large-rocket-engine"
      ? Math.floor(16384 * cycle.power / 10000) * copies
      : node.data.nonRecipe.sourceId === "large-neutralization-engine" ? cycle.power : cycle.power * copies;
    const chemical = node.data.nonRecipe.sourceId === CHEMICAL_ENGINE_SOURCE;
    const rocket = node.data.nonRecipe.sourceId === "large-rocket-engine";
    // A dynamo transmits stored EU in packets at its own voltage, independent of the current burn rate.
    const rated = chemical || rocket
      ? (energy.amps ?? 0) * VOLTAGES[energy.tier] : Math.max(nonRecipe.euPerTick * copies, actual);
    const amps = rtg ? copies : sourceOutputAmps(energy, rated);
    return {
      tier: energy.tier,
      ...(rtg ? { packetVoltage: nonRecipe.euPerTick } : {}),
      amps,
      outputLimit: Math.min(rated, amps * VOLTAGES[energy.tier]),
      stored: energy.stored,
      capacity: energyCapacity(energy),
      reserve,
      active: !sourceDynamoProblem(node.data, nonRecipe.euPerTick * copies) && (chemical || rocket || (!node.data.nonRecipePaused && !node.data.powerShutdown)) && energy.stored > reserve,
    };
  }
  const state =
    node.data.powerDevice ??
    (powerDeviceKind(node.data.machineItemId)
      ? defaultPowerDevice(node.data.machineItemId!)
      : undefined);
  if (!state) return;
  return {
    tier: state.kind === "transformer" ? (state.stepUp ? 2 : 1) : 1,
    amps: state.kind === "transformer" ? (state.stepUp ? 1 : 4) : state.kind === "generator" ? node.data.aePatterns?.copies ?? 1 : 1,
    stored: state.stored,
    capacity: deviceCapacity(state, node.data.aePatterns?.copies),
    reserve: state.kind === "generator" ? 512 * (node.data.aePatterns?.copies ?? 1) : state.kind === "transformer" ? 128 : 0,
    active: state.enabled && (state.kind !== "battery" || state.batteryInstalled),
  };
}
export const hasPowerInput = (itemId?: string) =>
  itemId === CLEANROOM || isLaunchPad(itemId) || isElectricMachine(itemId) || ["battery", "transformer"].includes(powerDeviceKind(itemId) ?? "");
export const hasPowerOutput = (itemId?: string) => !!powerDeviceKind(itemId);
export function advanceGenerator(state: PowerDeviceState, copies = 1): PowerDeviceState {
  if (state.kind !== "generator" || !state.enabled) return state;
  const fuel = fuelDefinition(state.fuelId);
  if (!fuel) return state;
  const stored = state.stored + state.fuelRemaining;
  const threshold = 20 * 32 + 512;
  const batch = Math.max(0, Math.min(copies, state.fuelCount, 64 * copies - state.emptyCount,
    Math.ceil((threshold * copies - stored) / threshold)));
  if (!batch && !state.fuelRemaining) return state;
  const ticks = batch ? (state.burnTicks ?? 0) + 1 : state.burnTicks ?? 0;
  const burned = ticks >= 10 ? batch : 0;
  return { ...state, fuelRemaining: 0, fuelTotal: 0, burnTicks: ticks % 10,
    fuelCount: state.fuelCount - burned, emptyCount: state.emptyCount + burned, stored: stored + burned * fuel.eu };
}
export const generatorFuelHandle = "special:generator-fuel";
export const generatorReturnHandle = "special:generator-return";
