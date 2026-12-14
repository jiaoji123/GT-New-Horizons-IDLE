import fuels from "./generator-fuels.json";
import { productionEnergy, productionInputAmps, type ProductionDraw } from "./production-power";
import { VOLTAGES, energyCapacity, isElectricMachine } from "./model";
import { nonRecipeEnergy, nonRecipeGenerator, STEAM_TURBINE_MINIMUM_EU } from "../power/generator";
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
export const deviceCapacity = (state: PowerDeviceState) =>
  state.kind === "generator"
    ? 3072
    : state.kind === "battery"
      ? state.batteryInstalled
        ? LITHIUM_CAPACITY
        : 0
      : 1024;
export function validPowerDevice(value: unknown, itemId?: string): value is PowerDeviceState {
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
    v.stored <= deviceCapacity(v) &&
    !!fuel &&
    Number.isInteger(v.fuelCount) &&
    v.fuelCount >= 0 &&
    v.fuelCount <= 64 &&
    Number.isInteger(v.emptyCount) &&
    v.emptyCount >= 0 &&
    v.emptyCount <= 64 &&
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
  amps: number;
  capacity: number;
  stored: number;
  reserve: number;
  active: boolean;
  infinite?: boolean;
  /** Continuous generator output in EU/t, before wire and receiver limits. */
  outputLimit?: number;
}
export function electricInput(node: MachineNode, draw?: ProductionDraw): ElectricPort | undefined {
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
export function electricOutput(node: MachineNode): ElectricPort | undefined {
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
    const turbine = node.data.nonRecipe.sourceId === "steam-turbine";
    const copies = turbine ? node.data.aePatterns?.copies ?? 1 : 1;
    const energy = nonRecipeEnergy(node.data.nonRecipe, node.data.energy, copies);
    const reserve = turbine ? STEAM_TURBINE_MINIMUM_EU * copies : 0;
    return {
      tier: energy.tier,
      amps: turbine ? copies : Math.max(1, Math.ceil(nonRecipe.euPerTick / VOLTAGES[energy.tier])),
      outputLimit: nonRecipe.euPerTick * copies,
      stored: energy.stored,
      capacity: energyCapacity(energy),
      reserve,
      active: !node.data.nonRecipePaused && energy.stored > reserve,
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
    amps: state.kind === "transformer" ? (state.stepUp ? 1 : 4) : 1,
    stored: state.stored,
    capacity: deviceCapacity(state),
    reserve: state.kind === "generator" ? 512 : state.kind === "transformer" ? 128 : 0,
    active: state.enabled && (state.kind !== "battery" || state.batteryInstalled),
  };
}
export const hasPowerInput = (itemId?: string) =>
  isElectricMachine(itemId) || ["battery", "transformer"].includes(powerDeviceKind(itemId) ?? "");
export const hasPowerOutput = (itemId?: string) => !!powerDeviceKind(itemId);
export function advanceGenerator(state: PowerDeviceState): PowerDeviceState {
  if (state.kind !== "generator" || !state.enabled) return state;
  let next = state;
  if (!next.fuelRemaining && next.fuelCount > 0 && next.emptyCount < 64 && next.stored < 3072) {
    const fuel = fuelDefinition(next.fuelId)!;
    next = {
      ...next,
      fuelCount: next.fuelCount - 1,
      emptyCount: next.emptyCount + 1,
      fuelRemaining: fuel.eu,
      fuelTotal: fuel.eu,
    };
  }
  const amount = Math.min(32, next.fuelRemaining, 3072 - next.stored);
  return amount > 0
    ? {
        ...next,
        fuelRemaining: Math.max(0, next.fuelRemaining - amount),
        stored: next.stored + amount,
      }
    : next;
}
export const generatorFuelHandle = "special:generator-fuel";
export const generatorReturnHandle = "special:generator-return";
