import type { Recipe } from "../../recipes/types";
import { originalMachineLimit } from "./machine-rules";
import { EBF_ITEM, energyAmps, type EnergyState } from "./model";

export const ADAPTED_MACHINE_RULES = {
  [EBF_ITEM]: {
    parallelPerTier: 0,
    perfect: false,
    duration: 1,
    amperageOverclock: true,
    ampsCap: 1,
  },
  "gregtech:gt.blockmachines@1002": {
    parallelPerTier: 0,
    perfect: false,
    duration: 1,
    amperageOverclock: true,
  },
  "gregtech:gt.blockmachines@1169": {
    parallelPerTier: 0,
    perfect: true,
    duration: 1,
    amperageOverclock: true,
  },
  "gregtech:gt.blockmachines@15551": {
    parallelPerTier: 4,
    perfect: false,
    duration: 1 / 5,
    amperageOverclock: true,
  },
} satisfies Record<string, MachineBehavior>;

interface MachineBehavior {
  parallelPerTier: number;
  perfect: boolean;
  duration: number;
  amperageOverclock: boolean;
  ampsCap?: number;
}

const fallback: MachineBehavior = {
  parallelPerTier: 0,
  perfect: false,
  duration: 1,
  amperageOverclock: false,
};
export const machineBehavior = (itemId?: string): MachineBehavior =>
  (ADAPTED_MACHINE_RULES as Record<string, MachineBehavior>)[itemId ?? ""] ?? fallback;

export function machineParallelLimit(itemId: string | undefined, tier: number, copies: number, recipe?: Recipe, energy?: EnergyState, coilId?: string) {
  if (recipe) {
    const original = originalMachineLimit(recipe, energy ?? { tier, stored: Infinity, amps: 1 }, itemId, coilId, copies);
    if (original !== undefined) return original;
  }
  const rule = machineBehavior(itemId);
  const native = rule.parallelPerTier ? rule.parallelPerTier * tier : 1;
  return Math.max(native, rule.parallelPerTier && copies === 1 ? 0 : copies);
}

export function machineProcessingAmps(itemId: string | undefined, energy: EnergyState) {
  return energy.debugAmps ? energyAmps(energy) : Math.min(energyAmps(energy), machineBehavior(itemId).ampsCap ?? Infinity);
}
