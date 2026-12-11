import type { BoardNode } from "../board/node-types";
import type { Inventory, Stack } from "../../inventory/model";
import { DEFAULT_MACHINE_ITEM, isManualWorkbench, machineProfile, recipeFitsMachine, machinePorts, machineSlotKey, machineOutputCapacity, type MachineRecipeState } from "./machine-recipes";
import { machineInputCapacity } from "./liquid-air-hatch";
import { machineSection, sharedRecipeOrder, sharedSlot } from "./shared-recipes";
import { ENERGY_SLOT, isElectricMachine, energyCapacity } from "../energy/model";
import { productionEnergy } from "../energy/production-power";
import { portId, readPort, type Wire } from "../wires/model";
import type { MachineNode } from "./MachineCard";
import { emptyMachinePatterns, MAX_MACHINE_COPIES } from "../../ae/crafting/machine-patterns";
import { requiresConstruction } from "./construction/construction";
import { isFurnace } from "./furnace/furnace-fuels";
import { powerDeviceKind } from "../energy/power-devices";
import { STEAM_INPUT, steamStored } from "./steam-buffer";
import { machineCacheDrops } from "./switch-recipe-mode";
import { LIQUID_AIR_HATCH } from "./liquid-air-hatch";
import { GIANT_OUTPUT_HATCH } from "./giant-output-hatch";

const copiesOf = (card: MachineNode) => card.data.aePatterns?.copies ?? 1;
export function combineCandidates(nodes: BoardNode[], linked: ReadonlySet<string>): MachineNode[] | undefined {
  if (nodes.length < 2) return;
  const itemId = nodes[0].type === "machine" ? nodes[0].data.machineItemId : undefined;
  const profile = itemId && machineProfile(itemId);
  if (!itemId || !profile || !profile.recipeMaps.length || itemId === DEFAULT_MACHINE_ITEM || isManualWorkbench(itemId) ||
      isFurnace(itemId) || powerDeviceKind(itemId) || requiresConstruction(itemId, profile.structureArt)) return;
  const cards: MachineNode[] = [];
  for (const node of nodes) {
    if (node.type !== "machine" || linked.has(node.id)) return;
    const data = node.data;
    if (itemId !== data.machineItemId || data.awaitingDevice || data.pendingConstruction ||
      data.aePatterns?.installed || data.nonRecipe || data.powerDevice || data.debugPower ||
      data.spatialBuild || data.installedStructure || data.paidParts || data.automatic || data.furnace || data.rcTank) return;
    const states = [data.machineRecipe, ...(data.sharedRecipes?.extra ?? [])];
    if (states.some(state => state && !recipeFitsMachine(state.recipe, itemId))) return;
    cards.push(node);
  }
  return cards;
}

export function combineMachineCards(cards: MachineNode[], edges: Wire[], inventory: Inventory, nodeCount: number) {
  const [host, ...donors] = cards;
  const copies = cards.reduce((sum, card) => sum + copiesOf(card), 0);
  if (copies > MAX_MACHINE_COPIES) return { error: `合并后最多支持 ${MAX_MACHINE_COPIES} 台机器` } as const;
  const itemId = host.data.machineItemId!;
  const energy = isElectricMachine(itemId) ? productionEnergy(host.data) : undefined;
  const energies = energy ? cards.map(card => productionEnergy(card.data)) : [];
  if (energy && energies.some(entry => entry.tier !== energy.tier))
    return { error: "请先统一所选机器的实际电压等级" } as const;
  // Do not discard paid physical machines. Only genuinely redundant upgrades
  // are returned; the original paid-device ledger is summed.
  const paidDevices: Record<string, number> = {};
  for (const card of cards)
    for (const [id, count] of Object.entries(card.data.paidDevices ?? {})) paidDevices[id] = (paidDevices[id] ?? 0) + count;
  const airHatchCount = cards.filter(card => card.data.liquidAirHatch).length;
  const prizes: Stack[] = [];
  const add = (resource: Stack["resource"], count: number) => { if (count > 0) prizes.push({ resource, count }); };
  if (airHatchCount > 1) add({ kind: "item", id: LIQUID_AIR_HATCH, recipeCount: 0 }, airHatchCount - 1);
  const states: MachineRecipeState[] = [];
  const sections = new Map<string, Map<number, number>>();
  const merge = (target: MachineRecipeState, incoming: MachineRecipeState): MachineRecipeState | undefined => {
    // Two separately running instances of an identical recipe cannot be represented
    // as one in-flight round without changing progress, materials or energy.
    if (target.processing && incoming.processing) return;
    const giant = new Set(target.giantOutputs ?? []);
    for (const key of incoming.giantOutputs ?? []) {
      if (giant.has(key)) add({ kind: "item", id: GIANT_OUTPUT_HATCH, recipeCount: 0 }, 1);
      giant.add(key);
    }
    const merged: MachineRecipeState = { ...target, inputs: { ...target.inputs }, outputs: { ...target.outputs },
      inputItems: { ...target.inputItems }, giantOutputs: giant.size ? [...giant] : undefined,
      processing: target.processing ?? incoming.processing,
      priority: Math.max(target.priority ?? 0, incoming.priority ?? 0),
      copyLimit: target.copyLimit === undefined || incoming.copyLimit === undefined ? undefined :
        Math.min(copies, target.copyLimit + incoming.copyLimit) };
    for (const side of ["inputs", "outputs"] as const) {
      for (const port of machinePorts(incoming.recipe[side])) {
        const key = machineSlotKey(port);
        const count = incoming[side][key] ?? 0;
        const previous = merged[side][key] ?? 0;
        const resource = side === "inputs" ? incoming.inputItems?.[key] ?? port : port;
        const existing = merged.inputItems?.[key] ?? port;
        const compatible = side !== "inputs" || !previous ||
          (existing.id === resource.id && existing.nbt === resource.nbt);
        const capacity = side === "inputs" ? machineInputCapacity(port, airHatchCount > 0, merged) : machineOutputCapacity(merged, port);
        const moved = compatible ? Math.max(0, Math.min(count, capacity - previous)) : 0;
        merged[side][key] = previous + moved;
        if (side === "inputs" && resource.kind === "item" && moved && !previous) merged.inputItems![key] = resource;
        add(resource, count - moved);
      }
    }
    return merged;
  };
  for (const card of cards) {
    const map = new Map<number, number>();
    sections.set(card.id, map);
    const shared = card.data.sharedRecipes;
    for (const section of shared ? sharedRecipeOrder(shared) : [0]) {
      const state = section ? shared?.extra[section - 1] : card.data.machineRecipe;
      if (!state) continue;
      // Keep original virtual-circuit configuration when a card becomes a section.
      const processing = state.processing;
      const native = Number(state.recipe.metadata?.steamParallel ?? 1);
      const incoming: MachineRecipeState = { ...state, virtualCircuit: state.virtualCircuit ?? card.data.virtualCircuit,
        processing: processing && { ...processing, reservedCopies: processing.reservedCopies ??
          Math.min(copiesOf(card), Math.max(1, Math.ceil((processing.batches ?? 1) / Math.max(1, native)))) } };
      let index = states.findIndex(entry => entry.recipe.id === incoming.recipe.id);
      if (index < 0) { index = states.length; states.push(incoming); }
      else {
        const combined = merge(states[index], incoming);
        if (!combined) return { error: "相同配方均在加工，请等待其中一台完成本批次再合并" } as const;
        states[index] = combined;
      }
      map.set(section, index);
    }
  }
  if (states.length > 64) return { error: "共享机器最多容纳 64 个配方" } as const;
  const settings = host.data.aePatterns ?? emptyMachinePatterns();
  const data: MachineNode["data"] = {
    ...host.data,
    aePatterns: { ...settings, copies },
    paidDevices: Object.keys(paidDevices).length ? paidDevices : undefined,
    liquidAirHatch: airHatchCount ? true : undefined,
    machineRecipe: states[0],
    sharedRecipes: states.length > 1 ? { extra: states.slice(1), next: 0 } : undefined,
    ...(states.length === 1 ? { virtualCircuit: states[0].virtualCircuit } : {}),
    ...(cards.some(card => card.data.steamBuffer !== undefined)
      ? { steamBuffer: cards.reduce((sum, card) => sum + steamStored(card.data), 0) } : {}),
  };
  if (energy) {
    const stored = energies.reduce((sum, entry) => sum + entry.stored, 0);
    const combined = productionEnergy({ ...data, energy: { ...energy, stored } });
    if (stored > energyCapacity(combined)) return { error: "合并后的电量超过机器容量" } as const;
    data.energy = { ...combined, stored };
  }
  const machine: MachineNode = { ...host, selected: true, data };
  const removed = new Set(donors.map(card => card.id));
  const cardById = new Map(cards.map(card => [card.id, card]));
  const endpoint = (id: string, handle: string | null | undefined) => {
    const card = cardById.get(id);
    if (!card) return { id, handle };
    const port = readPort(card, handle);
    if (!port || port.key === ENERGY_SLOT || port.key === STEAM_INPUT) return { id: host.id, handle };
    const section = machineSection(card.data, port.key);
    const index = sections.get(id)?.get(section.index);
    if (index === undefined) return { id: host.id, handle };
    return { id: host.id, handle: portId(port.side === "inputs" ? "input" : "output", sharedSlot(index, section.key)) };
  };
  const wires = edges.map(wire => {
    if (!cardById.has(wire.source) && !cardById.has(wire.target)) return wire;
    const from = endpoint(wire.source, wire.sourceHandle);
    const to = endpoint(wire.target, wire.targetHandle);
    return { ...wire, source: from.id, target: to.id, sourceHandle: from.handle, targetHandle: to.handle,
      data: wire.data && { ...wire.data,
        sourceRecipe: from.id === host.id ? readPort(machine, from.handle)?.recipe ?? wire.data.sourceRecipe : wire.data.sourceRecipe,
        targetRecipe: to.id === host.id ? readPort(machine, to.handle)?.recipe ?? wire.data.targetRecipe : wire.data.targetRecipe } };
  });
  const drops = machineCacheDrops(host, prizes, nodeCount - removed.size);
  if (!drops) return { error: "画布空间不足，无法保留合并后的多余缓存" } as const;
  return { machine, removed, wires, inventory, drops } as const;
}
