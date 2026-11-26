import {
  ELECTRIC_MACHINES, electricMachineDefinition, MAX_MACHINE_AMPS, validTier, VOLTAGES, type ElectricMachineDefinition,
} from "./model";

export type MachineTuning = { tier?: number; amps?: number; baseTier?: number; baseAmps?: number };

const singlesByFamily = new Map<string, Map<number, ElectricMachineDefinition>>();
for (const machine of ELECTRIC_MACHINES) {
  if (machine.kind !== "single") continue;
  const family = singlesByFamily.get(machine.familyId) ?? new Map<number, ElectricMachineDefinition>();
  if (!family.has(machine.tier)) family.set(machine.tier, machine);
  singlesByFamily.set(machine.familyId, family);
}

function variants(itemId?: string) {
  const machine = electricMachineDefinition(itemId);
  return machine?.kind === "single" ? singlesByFamily.get(machine.familyId) : undefined;
}

export function tunedMachineItem(itemId?: string, tier?: number) {
  if (tier === undefined || electricMachineDefinition(itemId)?.tier === tier) return itemId;
  return variants(itemId)?.get(tier)?.itemId ?? itemId;
}

export function nextMachineTier(itemId: string | undefined, tier: number, direction: number) {
  const available = electricMachineDefinition(itemId)?.kind === "single"
    ? [...(variants(itemId)?.keys() ?? [])].sort((a, b) => a - b)
    : VOLTAGES.map((_, index) => index);
  const next = available.indexOf(tier) + direction;
  return available[next] ?? tier;
}

export function validMachineTuning(value: unknown, itemId?: string): value is MachineTuning {
  if (!value || typeof value !== "object" || !electricMachineDefinition(itemId)) return false;
  const { tier, amps, baseTier, baseAmps } = value as MachineTuning;
  return (tier !== undefined || amps !== undefined) &&
    (tier === undefined || (validTier(tier) && (electricMachineDefinition(itemId)?.kind !== "single" ||
      electricMachineDefinition(tunedMachineItem(itemId, tier))?.tier === tier))) &&
    (baseTier === undefined || validTier(baseTier)) &&
    (baseAmps === undefined || (Number.isFinite(baseAmps) && baseAmps >= 1 && baseAmps <= MAX_MACHINE_AMPS)) &&
    (amps === undefined || (Number.isInteger(amps) && amps >= 1 && amps <= MAX_MACHINE_AMPS));
}
