import { isManualWorkbench } from "../machines/machine-recipes";
import { sourceFlows, sourceOutputCapacity } from "../power/source-buffers";
import type { BoardNode } from "./node-types";
import { machineOutputCapacity, machineInputAmount, machinePorts, machineSlotKey } from "../machines/machine-recipes";
import { machineInputCapacity } from "../machines/liquid-air-hatch";
import { sharedSlot } from "../machines/shared-recipes";
import { FURNACE_FUEL_SLOT, isFurnace } from "../machines/furnace/furnace-fuels";
import { timedStatus } from "../machines/timed";
import { emptyFurnace, furnaceStatus } from "../machines/furnace/furnace";
import { AUTO_FURNACE_INPUT } from "../machines/furnace/furnace-auto";
import { ENERGY_SLOT, isElectricMachine } from "../energy/model";
import { electricStatus } from "../energy/runtime";
import { productionEnergy } from "../energy/production-power";
import { suppliesGlobalPower } from "../energy/model";
import { getPowerFlow } from "../energy/network-status";
import { factoryOwners } from "../../ae/networks/factory-links";
import { portId, wireStillFits, type Wire } from "../wires/model";
import { generatorSlotKey } from "../power/generator";

export const PRODUCTION_ISSUES = [
  ["materials", "原料输入未接线"],
  ["power", "电力输入未接线"],
  ["full", "输出槽已满"],
  ["capacity", "槽位容量不足以加工一批"],
  ["voltage", "电压不足或电网不匹配"],
  ["energy", "已接线但供电不足"],
  ["powerShutdown", "电量不足导致关机"],
  ["fuel", "熔炉燃料未接线"],
  ["heat", "炉温不足"],
  ["setup", "待放置、待搭建或未选配方"],
  ["unsupported", "配方暂不支持加工"],
  ["paused", "机器已关闭"],
] as const;

type Issue = (typeof PRODUCTION_ISSUES)[number][0];

export function diagnoseProduction(nodes: BoardNode[], edges: Wire[], world: BoardNode[]) {
  const globalSupply = world.some((node) => node.type === "machine" && suppliesGlobalPower(node.data.debugPower));
  const results = new Map<Issue, string[]>();
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const incoming = new Map<string, Map<string, Wire[]>>();
  const valid = edges.filter((edge) => wireStillFits(edge, (id) => byId.get(id)));
  for (const edge of valid) {
    if (!edge.targetHandle) continue;
    let handles = incoming.get(edge.target);
    if (!handles) incoming.set(edge.target, handles = new Map());
    const wires = handles.get(edge.targetHandle);
    if (wires) wires.push(edge);
    else handles.set(edge.targetHandle, [edge]);
  }
  const owners = factoryOwners(world);
  const aeSources = world.flatMap((node) =>
    node.type === "ae" && node.data.ae.enabled ? node.data.ae.links.filter((link) => link.supply && link.rate > 0) : []);
  for (const node of nodes) {
    if (node.type !== "machine") continue;
    const { data } = node;
    const issues = new Set<Issue>();
    const handles = incoming.get(node.id);
    const wired = (handle: string) => !!handles?.get(handle)?.length;
    if (data.powerShutdown) issues.add("powerShutdown");
    if (data.nonRecipePaused || data.powerDevice?.enabled === false || data.debugPower?.enabled === false) issues.add("paused");
    else if (data.awaitingDevice || data.pendingConstruction) issues.add("setup");
    else if (data.nonRecipe) {
      const model = sourceFlows(data);
      if (model?.inputs.some((flow) => {
        const key = generatorSlotKey(flow.resource);
        return flow.perSecond > 0 && !(data.boiler?.inputs?.[key] ?? 0) &&
          !(flow.unit === "item" && (data.boiler?.fuelRemaining ?? 0) > 0) && !wired(portId("input", key));
      })) issues.add("materials");
      if (model?.outputs.some((flow) => flow.perSecond > 0 &&
        (data.boiler?.outputs[generatorSlotKey(flow.resource)] ?? 0) >= sourceOutputCapacity(data, flow) - 1e-9))
        issues.add("full");
    } else if (!data.powerDevice && !data.debugPower && !isManualWorkbench(data.machineItemId) &&
      data.aePatterns?.mode !== "ae") {
      const furnace = isFurnace(data.machineItemId);
      const electric = isElectricMachine(data.machineItemId);
      const energy = electric ? productionEnergy(data) : undefined;
      const powerWires = handles?.get(portId("input", ENERGY_SLOT)) ?? [];
      let parent = node.board;
      let factoryPower = false;
      const seen = new Set<string>();
      while (parent && !seen.has(parent)) {
        seen.add(parent);
        const owner = owners.get(parent);
        if (!owner) break;
        if (owner.data.pack.energy > 0) { factoryPower = true; break; }
        parent = owner.board;
      }
      if (furnace && !data.furnace?.fuel && !(data.furnace && data.furnace.burnRemaining > 0) &&
        !wired(portId("input", FURNACE_FUEL_SLOT))) issues.add("fuel");
      if (!data.machineRecipe && !data.furnace?.autoRecipe && !data.automatic) issues.add("setup");
      if (data.furnace?.autoMissing) issues.add("unsupported");
      if (!data.machineRecipe && data.furnace?.autoRecipe && !data.furnace.autoInput &&
        !wired(portId("input", AUTO_FURNACE_INPUT))) issues.add("materials");
      for (const [index, state] of [data.machineRecipe, ...(data.sharedRecipes?.extra ?? [])].entries()) {
        if (!state) continue;
        const inputs = machinePorts(state.recipe.inputs);
        const outputs = machinePorts(state.recipe.outputs);
        const oversized = inputs.some((item) => item.amount > machineInputCapacity(item, data.liquidAirHatch, state)) ||
          outputs.some((item) => item.amount > machineOutputCapacity(state, item));
        if (oversized) issues.add("capacity");
        else if (outputs.some((item) => (state.outputs[machineSlotKey(item)] ?? 0) +
          item.amount * (state.processing?.batches ?? 1) > machineOutputCapacity(state, item))) issues.add("full");
        if (!state.processing && inputs.some((item, slot) => {
          const key = machineSlotKey(item);
          const hasAE = item.kind === "item" && aeSources.some((link) => link.target === node.id &&
            (!link.whitelist.length || link.whitelist.includes(item.id)));
          return machineInputAmount(state, item) < item.amount && !hasAE &&
            !wired(portId("input", furnace && slot === 0 ? AUTO_FURNACE_INPUT : sharedSlot(index, key)));
        })) issues.add("materials");
        if (!energy && (furnace ? furnaceStatus(state, data.furnace ?? emptyFurnace()) :
          timedStatus(state, data.liquidAirHatch)) === "配方暂不支持加工") issues.add("unsupported");
        if (energy) {
          if (!globalSupply && !powerWires.length && !factoryPower) issues.add("power");
          const status = electricStatus(state, energy, data.machineItemId, data.blastCoilId,
            data.aePatterns?.copies, data.liquidAirHatch);
          const mismatch = !globalSupply && powerWires.some((wire) => /过压|电压不匹配/.test(getPowerFlow(wire.id).problem));
          if (status === "电压不足" || status === "电压或结构等级不足" || mismatch) issues.add("voltage");
          else if (status === "炉温不足") issues.add("heat");
          else if (!globalSupply && status === "缺电暂停" && powerWires.length && !factoryPower) issues.add("energy");
          else if (status === "此配方暂不支持加工" || status === "缺少电力加工参数") issues.add("unsupported");
        }
      }
    }
    for (const issue of issues) {
      const cards = results.get(issue);
      if (cards) cards.push(node.id);
      else results.set(issue, [node.id]);
    }
  }
  return results;
}
