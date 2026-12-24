import { usableHatch } from "../machines/construction/hatch-data";
import { constructionHatchParts, machineHatchPartCounts } from "../machines/construction/construction";
import { bindRuleStructure, machineRuleAmps, machineRuleFullPool } from "./machine-rules";
import type { MachineNode } from "../machines/MachineCard";
import type { ElectricRound } from "./overclock";
import { validMachineTuning, type MachineTuning } from "./machine-tuning";
import type { BoardNode } from "../board/node-types";
import { MAX_MACHINE_AMPS, EBF_ITEM, defaultEnergy, electricMachineDefinition, electricRecipeStats, energyAmps, energyCapacity, VOLTAGES } from "./model";

export interface ProductionDraw {
  eut: number;
  batches: number;
  round?: ElectricRound;
}

export function energyHatchTier(id: string | undefined) {
  const hatch=usableHatch(id);
  return hatch?.role === "energy" ? hatch.tier : undefined;
}
function installedHatchCounts(data: MachineNode["data"]) {
  if (!data.machineItemId || data.pendingConstruction || !data.installedStructure && !data.spatialBuild) return [];
  return constructionHatchParts(data.machineItemId,data.installedStructure,machineHatchPartCounts(data),data.constructionQuantities)
    .filter(({hatch}) => hatch.role === "energy").map(({hatch,count})=>({tier:hatch.tier,count,capacity:hatch.capacity,amps:hatch.ratedAmps??2,maxAmps:hatch.maxAmps??2}));
}

function installedEnergyTier(data: MachineNode["data"]) {
  const actual = installedHatchCounts(data);
  if (actual.length) return Math.max(...actual.map(hatch=>hatch.tier));
  for (const [slot, item] of Object.entries(data.installedStructure ?? {})) {
    if (energyHatchTier(slot) !== undefined) return energyHatchTier(item);
  }
}

export function productionPowerSource(data: MachineNode["data"]) {
  const definition = electricMachineDefinition(data.machineItemId);
  if (definition?.kind === "single") return "machine";
  if (definition?.kind === "multiblock") return installedEnergyTier(data) === undefined ? "legacy" : "hatch";
}

// Keep processing amps separate from the number of packets the port can accept.
export function productionEnergy(data: MachineNode["data"]) {
  const saved = data.energy ?? defaultEnergy(data.machineItemId);
  const definition = electricMachineDefinition(data.machineItemId);
  const source = productionPowerSource(data);
  const tuning = data.debugTuning;
  const tier = tuning?.tier ?? (source === "machine" ? definition!.tier :
    source === "hatch" ? installedEnergyTier(data)! : tuning?.baseTier ?? saved.tier);
  const installedHatches = source === "hatch" ? installedHatchCounts(data) : [];
  const blastHatchAmps = (data.machineItemId === EBF_ITEM || installedHatches.some(hatch=>hatch.amps>2) || ((data.constructionQuantities || (data.aePatterns?.copies ?? 1) > 1) && installedHatches.reduce((sum,hatch)=>sum+hatch.count,0)>1)) && installedHatches.length
    ? installedHatches.reduce((sum, hatch) => sum + hatch.count * hatch.amps, 0) : undefined;
  const amps = tuning?.amps ?? (source === "machine" ? (data.aePatterns?.copies ?? 1) * machineRuleAmps(data.machineItemId) :
    source === "hatch" ? Math.min(MAX_MACHINE_AMPS, blastHatchAmps ?? (machineRuleFullPool(data.machineItemId) ? 2 : 1)) : tuning?.baseAmps ?? saved.amps);
  const debugAmps = tuning?.amps !== undefined ? true : undefined;
  const hatchCounts = tuning?.tier === undefined ? installedHatches : [];
  const copies = data.aePatterns?.copies ?? 1;
  // GTNH MTEBasicMachine stores 64 packets. The mass fabricator has a separate capacity rule.
  const standardSingle = source === "machine" && definition?.familyId !== "mass-fabricator";
  const hatchCapacity = standardSingle ? VOLTAGES[tier] * 64 * copies
    : source === "machine" && copies > 1 ? energyCapacity({ tier, stored: 0 }) * copies
    : Math.min(Number.MAX_SAFE_INTEGER, hatchCounts.reduce((total, hatch) => total + hatch.count * hatch.capacity, 0)) || undefined;
  if (tier === saved.tier && amps === saved.amps && debugAmps === saved.debugAmps &&
      hatchCapacity === saved.hatchCapacity && saved.stored <= energyCapacity(saved))
    return bindRuleStructure(saved, data.installedStructure);
  const state: typeof saved = { tier, amps, stored: saved.stored, debugAmps, hatchCapacity, hatchStored: saved.hatchStored };
  return bindRuleStructure({ ...state, stored: Math.min(state.stored, energyCapacity(state)) }, data.installedStructure);
}

export function tuneProductionPower(data: MachineNode["data"], part: "tier" | "amps", value?: number) {
  const previous = productionEnergy(data);
  const current = data.debugTuning;
  const tuning: MachineTuning = {
    baseTier: current?.baseTier ?? previous.tier,
    baseAmps: current?.baseAmps ?? previous.amps ?? 2,
    tier: current?.tier,
    amps: current?.amps,
    [part]: value,
  };
  const reset = tuning.tier === undefined && tuning.amps === undefined;
  if (!reset && !validMachineTuning(tuning, data.machineItemId)) return;
  const baseline = { tier: tuning.baseTier!, amps: tuning.baseAmps, stored: previous.stored };
  const next = { ...data, energy: baseline, debugTuning: reset ? undefined : tuning };
  const energy = productionEnergy(next);
  return { debugTuning: next.debugTuning, energy: { ...energy, stored: Math.min(energy.stored, energyCapacity(energy)) } };
}

export function sharedRecipeDraw(data: MachineNode["data"]) {
  return [data.machineRecipe, ...(data.sharedRecipes?.extra ?? [])].reduce((sum, state) => {
    if (!state?.processing) return sum;
    return sum + (state.processing.round?.eut ?? electricRecipeStats(state, data.machineItemId).eut * (state.processing.batches ?? 1));
  }, 0);
}

export function productionInputAmps(data: MachineNode["data"], active?: ProductionDraw) {
  if (data.debugTuning?.amps !== undefined) return data.debugTuning.amps;
  const source = productionPowerSource(data);
  if (source === "hatch") return Math.max(2, installedHatchCounts(data).reduce((sum, hatch) => sum + hatch.count * hatch.maxAmps, 0));
  const energy = productionEnergy(data);
  if (source !== "machine") return energyAmps(energy);
  if (data.sharedRecipes && !active && data.aePatterns?.mode !== "ae") {
    const extra = [data.machineRecipe, ...data.sharedRecipes.extra].reduce((sum, state) => {
      if (!state?.processing) return sum;
      const count = state.processing.batches ?? 1;
      const draw = state.processing.round?.eut ?? electricRecipeStats(state, data.machineItemId).eut * count;
      return sum + count * Math.floor(2 * draw / count / VOLTAGES[energy.tier]);
    }, 0);
    return energyAmps(energy) + extra;
  }
  const runtime = data.aePatterns?.mode === "ae" ? undefined : data.machineRecipe;
  const running = runtime?.processing;
  const batches = active?.batches ?? running?.batches ?? (running ? 1 : 0);
  const total = active?.eut ?? (running && runtime
    ? running.round?.eut ?? electricRecipeStats(runtime, data.machineItemId).eut * batches : 0);
  // Each placed copy contributes its own idle amp and its own active draw.
  return energyAmps(energy) + (batches ? batches * Math.floor(2 * total / batches / VOLTAGES[energy.tier]) : 0);
}

/** The header shows one formed multiblock. The buffer and transfer paths still use the whole stack. */
export function productionHeaderAmps(data: MachineNode["data"], inputAmps: number) {
  const copies = data.aePatterns?.copies ?? 1;
  if (!data.spatialBuild && !data.installedStructure) return inputAmps;
  const rated = data.debugTuning?.amps ?? installedHatchCounts(data)
    .reduce((total, hatch) => total + hatch.count * hatch.amps, 0);
  return Math.max(1, Math.floor((rated || inputAmps) / copies));
}

const assemblyDrawCache = new WeakMap<readonly BoardNode[], Map<string, ProductionDraw>>();

export function activeAssemblyDraws(nodes: readonly BoardNode[]) {
  const cached = assemblyDrawCache.get(nodes);
  if (cached) return cached;
  const draws = new Map<string, ProductionDraw>();
  for (const node of nodes) {
    if (node.type !== "ae" || !node.data.ae.enabled) continue;
    for (const order of node.data.ae.orders ?? [])
      for (const step of order.graph?.steps ?? []) {
        const feed = step.feed;
        if (step.machine?.eut && feed?.running)
          draws.set(step.target, { batches: feed.running, eut: feed.round?.eut ?? step.machine.eut * feed.running, round: feed.round });
      }
  }
  assemblyDrawCache.set(nodes, draws);
  return draws;
}
