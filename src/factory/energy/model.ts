import { originalMachineBase } from "./machine-rules";
import type { MachineRecipeState } from "../machines/machine-recipes";
import electricCatalog from "./electric-machines.json";
export interface ElectricMachineDefinition {
  itemId: string;
  familyId: string;
  kind: string;
  tier: number;
  recipeMaps: string[];
}
export const ELECTRIC_MACHINES: readonly ElectricMachineDefinition[] = electricCatalog.machines;
const electricById = new Map(ELECTRIC_MACHINES.map((machine) => [machine.itemId, machine]));
export const electricMachineDefinition = (itemId?: string) =>
  itemId ? electricById.get(itemId) : undefined;
export const EBF_ITEM = "gregtech:gt.blockmachines@1000";
export const ENERGY_SLOT = "special:energy";
export const MAX_MACHINE_AMPS = 2_147_483_647;
export const MAX_POWER_TRANSFER = 524_288 * 2_147_483_640;
// GTValues.V and VN, stopping at MAX; MAX+ is an upstream error/sentinel tier.
// MAX voltage is Integer.MAX_VALUE - 7, distinct from the wire throughput limit.
export const VOLTAGES = [
  8, 32, 128, 512, 2048, 8192, 32768, 131072, 524288, 2097152, 8388608, 33554432, 134217728,
  536870912, 2147483640,
] as const;
export const TIER_NAMES = [
  "ULV",
  "LV",
  "MV",
  "HV",
  "EV",
  "IV",
  "LuV",
  "ZPM",
  "UV",
  "UHV",
  "UEV",
  "UIV",
  "UMV",
  "UXV",
  "MAX",
] as const;
export interface EnergyState {
  tier: number;
  stored: number;
  amps?: number;
  debugAmps?: true;
  hatchCapacity?: number;
  hatchStored?: Record<string, number>;
}
export interface DebugPower {
  tier: number;
  amps: number;
  enabled: boolean;
  globalSupply?: boolean;
}
export const defaultEnergy = (itemId?: string): EnergyState => ({
  tier: electricMachineDefinition(itemId)?.tier ?? 2,
  stored: 0,
});
export const defaultSource = (): DebugPower => ({ tier: 2, amps: 2, enabled: true });
export const suppliesGlobalPower = (source?: DebugPower) =>
  source?.enabled === true && source.globalSupply === true;
export const energyCapacity = (energy: EnergyState) => energy.hatchCapacity ?? VOLTAGES[energy.tier] * 2 * 20 * 10;
export const energyAmps = (energy: EnergyState) => energy.amps ?? 2;
export const validTier = (tier: unknown): tier is number =>
  Number.isInteger(tier) && Number(tier) >= 0 && Number(tier) < VOLTAGES.length;
export function validEnergy(value: unknown): value is EnergyState {
  if (!value || typeof value !== "object") return false;
  const v = value as EnergyState;
  return (
    validTier(v.tier) &&
    Number.isFinite(v.stored) &&
    v.stored >= 0 &&
    (v.hatchCapacity === undefined || (Number.isSafeInteger(v.hatchCapacity) && v.hatchCapacity > 0)) &&
    v.stored <= energyCapacity(v) &&
    (v.hatchStored === undefined || (!!v.hatchStored && typeof v.hatchStored === "object" &&
      !Array.isArray(v.hatchStored) && Object.values(v.hatchStored).every((amount) => Number.isFinite(amount) && amount >= 0))) &&
    (v.amps === undefined || (Number.isFinite(v.amps) && v.amps >= 1 && v.amps <= MAX_MACHINE_AMPS))
  );
}
export function validDebugPower(value: unknown): value is DebugPower {
  if (!value || typeof value !== "object") return false;
  const v = value as DebugPower;
  return (
    validTier(v.tier) &&
    Number.isInteger(v.amps) &&
    v.amps >= 1 &&
    v.amps <= 16 &&
    typeof v.enabled === "boolean" &&
    (v.globalSupply === undefined || typeof v.globalSupply === "boolean")
  );
}
// Explicit adapter identity: no inference from translated labels or positive recipe EU/t.
export const isElectricMachine = (itemId?: string) => !!electricMachineDefinition(itemId);
export const energyResource = {
  kind: "power",
  id: "EU",
  amount: 1,
  displayName: "电力",
  dominantColor: "#f5c542",
  recipeCount: 0,
};
export const electricRecipeMap = (runtime?: MachineRecipeState) =>
  runtime?.recipe.source?.recipeMap ?? runtime?.recipe.machineType;
export function electricRecipeStats(runtime?: MachineRecipeState, itemId?: string) {
  if (!runtime) return { eut: 0, durationTicks: 0 };
  const recipe = runtime.recipe,
    definition = electricMachineDefinition(itemId);
  const handler = recipe.machineHandlers?.find((handler) => handler.id === definition?.familyId);
  // Smelting exports have zero base EU/t; their electric-furnace handler supplies absolute values.
  const fallback = recipe.eut <= 0 && (handler?.eut ?? 0) > 0;
  const original = originalMachineBase(recipe, itemId);
  return {
    recipe,
    eut: runtime.processing?.eut ?? original?.eut ?? (fallback ? handler!.eut! : recipe.eut),
    durationTicks:
      runtime.processing?.durationTicks ??
      original?.durationTicks ?? (fallback ? (handler?.durationTicks ?? recipe.durationTicks) : recipe.durationTicks),
  };
}
