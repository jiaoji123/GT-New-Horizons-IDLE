import type { Recipe } from "../../recipes/types";
import { originalMachineRun } from "./machine-rules";
import { EBF_ITEM, electricMachineDefinition, energyAmps, VOLTAGES, type EnergyState } from "./model";
import { machineBehavior, machineProcessingAmps } from "./machine-behavior";

export interface ElectricRound {
  durationTicks: number;
  eut: number;
  overclocks: number;
  heatOverclocks: number;
}
export function validElectricRound(value: ElectricRound) {
  return (
    !!value &&
    Number.isSafeInteger(value.eut) &&
    value.eut > 0 &&
    Number.isSafeInteger(value.durationTicks) &&
    value.durationTicks >= 1 &&
    Number.isInteger(value.overclocks) &&
    value.overclocks >= 0 &&
    value.overclocks <= 64 &&
    Number.isInteger(value.heatOverclocks) &&
    value.heatOverclocks >= 0 &&
    value.heatOverclocks <= value.overclocks
  );
}

export function heatDiscount(itemId?: string, required?: number, available?: number) {
  const surplus =
    itemId === EBF_ITEM && required !== undefined && available !== undefined
      ? Math.max(0, available - required)
      : 0;
  return { surplus, multiplier: 0.95 ** Math.floor(surplus / 900) };
}

export function recipeVoltageLimit(energy: EnergyState, itemId?: string) {
  const voltage = VOLTAGES[energy.tier];
  const aggregate = energy.debugAmps && electricMachineDefinition(itemId)?.kind === "multiblock";
  return aggregate ? voltage * machineProcessingAmps(itemId, energy) : voltage;
}

export function electricBatchLimit(
  eut: number,
  energy: EnergyState,
  itemId?: string,
  requiredHeat?: number,
  availableHeat?: number,
  recipe?: Recipe,
  coilId?: string,
) {
  if (recipe) {
    const original = originalMachineRun(recipe, energy, itemId, coilId);
    if (original) {
      if (original.report.state !== "ok") return 0;
      if (electricMachineDefinition(itemId)?.kind === "single") {
        // Use the actual overclocked per-operation draw, with the aggregate
        // amperage of the copies assigned to this section.
        const single = originalMachineRun(recipe, energy, itemId, coilId, 1)!;
        const draw = Math.max(1, Math.ceil(Math.abs(single.stats.eut)));
        return Math.max(0, Math.floor(Math.min(energy.stored + 1e-8, VOLTAGES[energy.tier] * energyAmps(energy)) / draw));
      }
      return Math.max(0, Math.floor(Math.min(energy.stored + 1e-8, original.report.poolEuT) * Math.max(1, Math.round(1 / original.stats.durationTicks)) / Math.max(1, original.report.singleDrawEuT)));
    }
  }
  const voltage = VOLTAGES[energy.tier];
  if (eut <= 0 || eut > recipeVoltageLimit(energy, itemId)) return 0;
  const base = eut * heatDiscount(itemId, requiredHeat, availableHeat).multiplier;
  return Math.floor(
    Math.floor(Math.min(energy.stored + 1e-8, voltage * machineProcessingAmps(itemId, energy))) /
      base,
  );
}

export function voltageOverclockLimit(baseEut: number, tier: number) {
  const recipeTier = VOLTAGES.findIndex((limit) => baseEut <= limit);
  return recipeTier < 0 ? 0 : Math.max(0, Math.max(1, tier) - Math.max(1, recipeTier));
}

export function electricRoundVoltageFits(
  baseEut: number,
  tier: number,
  round: ElectricRound,
  itemId?: string,
  powerLimit = VOLTAGES[tier] as number,
) {
  return (
    baseEut <= powerLimit &&
    (machineBehavior(itemId).amperageOverclock ||
      round.overclocks <= voltageOverclockLimit(baseEut, tier))
  );
}

export function calculateElectricRound(
  base: { eut: number; durationTicks: number; recipe?: Recipe },
  energy: EnergyState,
  batches: number,
  itemId?: string,
  requiredHeat?: number,
  availableHeat?: number,
  coilId?: string,
  copies = 1,
): ElectricRound {
  if (base.recipe) {
    const initial = originalMachineRun(base.recipe, energy, itemId, coilId);
    if (initial) {
      // Independent single-block machines overclock independently. Never
      // pass their combined batch count to the one-machine solver.
      const paid = electricMachineDefinition(itemId)?.kind === "single"
        ? 1 : Math.min(batches, Math.max(1, initial.structural * copies));
      const actual = originalMachineRun(base.recipe, energy, itemId, coilId, paid)!;
      const stats = actual.stats;
      // Bank sub-tick speed into a one-tick batch, charging only completed work.
      return { durationTicks: Math.max(1, stats.durationTicks),
        eut: Math.max(1, Math.ceil(Math.abs(stats.eut) * batches * Math.min(1, stats.durationTicks))),
        overclocks: stats.overclockSteps, heatOverclocks: stats.perfectOverclockSteps };
    }
  }
  const { surplus, multiplier } = heatDiscount(itemId, requiredHeat, availableHeat);
  const load = base.eut * batches * multiplier;
  const voltage = VOLTAGES[energy.tier];
  const rule = machineBehavior(itemId);
  const amps = machineProcessingAmps(itemId, energy);
  const budget = voltage * amps;
  const voltageSteps = rule.amperageOverclock ? 14 : voltageOverclockLimit(base.eut, energy.tier);
  let overclocks = 0;
  while (overclocks < voltageSteps && Math.max(32, Math.ceil(load)) * 4 ** (overclocks + 1) <= budget + 1e-8)
    overclocks++;
  const heatOverclocks = Math.min(overclocks, Math.floor(surplus / 1800));
  return {
    eut: Math.ceil(load * 4 ** overclocks),
    durationTicks: Math.max(
      1,
      Math.floor(
        (base.durationTicks * rule.duration) /
          (rule.perfect ? 4 ** overclocks : 2 ** (overclocks + heatOverclocks)),
      ),
    ),
    overclocks,
    heatOverclocks,
  };
}
