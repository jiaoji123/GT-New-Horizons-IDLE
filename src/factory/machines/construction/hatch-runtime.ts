import { machineSection, patchMachineSection, sharedSlot } from "../shared-recipes";
import { distillationOutputLevels } from "./spatial";
import { usableHatch } from "./hatch-data";
import {
  automaticInputKey, automaticOutputKey, automaticRoom, depositAutomatic, type AutomaticMachine,
} from "../automatic";
import { autoOutputKind, autoOutputPort } from "../automatic-drawers";
import type { Stack } from "../../../inventory/model";
import { carryRuleStructure } from "../../energy/machine-rules";
import type { BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import { machineOutputCapacity, machinePorts, machineSlotKey, type MachineRecipeState } from "../machine-recipes";
import { recipeVirtualCircuit, suppliesVirtualCircuit } from "../virtual-circuit";
import { repeatsMachineInput } from "../machine-transfer";
import { machineInputCapacity } from "../liquid-air-hatch";
import { matches, portId, readPort, wireStillFits, type Wire } from "../../wires/model";
import { productionEnergy, energyHatchTier } from "../../energy/production-power";
import { energyCapacity, VOLTAGES, type EnergyState } from "../../energy/model";
import type { IndexedResource } from "../../../items/types";
import { energyPortMembers, groupedEnergyPort, hatchTopology, MATERIAL_HATCH_PORT_PREFIX, type HatchTopology, type SpatialHatch } from "./hatch-topology";
import type { HatchKind } from "./shared-hatches";

export const materialHatchKind = (side: "inputs" | "outputs", kind: string): HatchKind | undefined =>
  kind === "item" ? side === "inputs" ? "itemInput" : "itemOutput"
    : kind === "fluid" ? side === "inputs" ? "fluidInput" : "fluidOutput" : undefined;

export function sharedHatchPeers(topology: HatchTopology, id: string, kind: HatchKind) {
  const peers = new Set<string>();
  for (const hatch of topology.byMachine.get(id) ?? []) {
    if (hatch.kind !== kind || hatch.members.length < 2) continue;
    for (const member of hatch.members) if (member.id !== id) peers.add(member.id);
  }
  return peers;
}

export function independentHatchCount(topology: HatchTopology, id: string, kind: HatchKind) {
  return (topology.byMachine.get(id) ?? []).filter((hatch) => hatch.kind === kind && hatch.members.length === 1).length;
}

type IndexedNodes = Map<string, BoardNode>;

export function sharedWorkOrder(topology: HatchTopology, nodes: IndexedNodes) {
  const work = [...nodes.keys()];
  const indices = new Map(work.map((id, index) => [id, index]));
  const sourceCount = (id: string) => (topology.byMachine.get(id) ?? []).filter(({ kind }) => kind === "energy").length;
  for (const group of topology.groups) {
    const priority = [...group].sort((a, b) => sourceCount(b.id) - sourceCount(a.id));
    const positions = group.map(({ id }) => indices.get(id)!).sort((a, b) => a - b);
    priority.forEach(({ id }, index) => { work[positions[index]] = id; });
  }
  return work;
}

const hatchEnergyCapacity = (hatch: SpatialHatch) =>
  Math.min(Number.MAX_SAFE_INTEGER,
    (usableHatch(hatch.item)?.capacity ?? energyCapacity({ tier: energyHatchTier(hatch.item) ?? 0, stored: 0 })) * (hatch.copies ?? 1));

const orderedEnergyHatches = (topology: HatchTopology, id: string) =>
  (topology.byMachine.get(id) ?? []).filter(({ kind }) => kind === "energy")
    .sort((a, b) => a.members.length - b.members.length);

function allocateHatchEnergy(topology: HatchTopology, members: readonly MachineNode[], read: (id: string) => BoardNode | undefined) {
  const amounts = new Map<string, { total: number; owners: Map<string, number> }>();
  const remaining = new Map<string, number>();
  const machines = members.flatMap(({ id }) => {
    const node = read(id);
    if (node?.type !== "machine") return [];
    const energy = productionEnergy(node.data);
    remaining.set(id, energy.stored);
    return [{ id, energy, hatches: orderedEnergyHatches(topology, id) }];
  });
  // Place already attributed charge before distributing older, aggregate-only cache values.
  for (const attributed of [true, false]) {
    for (const { id, energy, hatches } of machines) {
      let left = remaining.get(id) ?? 0;
      for (const hatch of hatches) {
        if (left <= 0) break;
        const stock = amounts.get(hatch.key) ?? { total: 0, owners: new Map<string, number>() };
        const requested = attributed ? energy.hatchStored?.[hatch.energyPort ?? ""] ?? 0 : left;
        const placed = Math.min(left, requested, Math.max(0, hatchEnergyCapacity(hatch) - stock.total));
        if (!placed) continue;
        stock.owners.set(id, (stock.owners.get(id) ?? 0) + placed);
        stock.total += placed;
        amounts.set(hatch.key, stock);
        left -= placed;
      }
      remaining.set(id, left);
    }
  }
  return amounts;
}

function subtractHatchEnergy(energy: EnergyState, amount: number, ports: readonly string[]): EnergyState {
  const hatchStored = { ...energy.hatchStored };
  let debit = Math.max(0, amount - Math.max(0, energy.stored - Object.values(hatchStored).reduce((sum, eu) => sum + eu, 0)));
  for (const port of ports) {
    const taken = Math.min(debit, hatchStored[port] ?? 0);
    if (!taken) continue;
    hatchStored[port] -= taken;
    if (!hatchStored[port]) delete hatchStored[port];
    debit -= taken;
  }
  return { ...energy, stored: energy.stored - amount, hatchStored };
}

export function drainLaserReceivers(topology: HatchTopology, nodes: Map<string, BoardNode>) {
  let changed = false;
  for (const group of topology.groups) {
    const hatches = [...new Set(group.flatMap(({ id }) => orderedEnergyHatches(topology, id)))].filter(
      (hatch) => hatch.energyPort && usableHatch(hatch.item)?.family === "激光能源仓",
    );
    if (!hatches.length) continue;
    const stock = allocateHatchEnergy(topology, group, (id) => nodes.get(id));
    for (const hatch of hatches) {
      let remaining = (usableHatch(hatch.item)?.ratedAmps ?? 0) * (hatch.copies ?? 1);
      for (const [id, owned] of stock.get(hatch.key)?.owners ?? []) {
        if (remaining <= 0) break;
        const node = nodes.get(id);
        if (node?.type !== "machine") continue;
        const energy = productionEnergy(node.data);
        const loss = Math.min(remaining, owned, energy.stored);
        if (!loss) continue;
        remaining -= loss;
        nodes.set(id, { ...node, data: { ...node.data, energy: subtractHatchEnergy(energy, loss, [hatch.energyPort!]) } });
        changed = true;
      }
    }
  }
  return changed;
}


export function sharedEnergyDraw(node: MachineNode, base: EnergyState, topology: HatchTopology, nodes: IndexedNodes) {
  const members = topology.rows.get(node.id)?.members ?? [];
  const amounts = allocateHatchEnergy(topology, members, (id) => nodes.get(id));
  const allocatedEnergy = (id: string, energy: EnergyState): EnergyState => ({
    ...energy, hatchStored: Object.fromEntries(orderedEnergyHatches(topology, id).flatMap((hatch) => {
      const amount = amounts.get(hatch.key)?.owners.get(id) ?? 0;
      return hatch.energyPort && amount > 0 ? [[hatch.energyPort, amount]] : [];
    })),
  });
  const shares = new Map<string, { amount: number; ports: string[] }>();
  for (const hatch of orderedEnergyHatches(topology, node.id)) {
    if (hatch.members.length < 2) continue;
    for (const [id, amount] of amounts.get(hatch.key)?.owners ?? []) {
      if (id === node.id || !hatch.energyPort) continue;
      const share = shares.get(id) ?? { amount: 0, ports: [] };
      share.amount += amount;
      share.ports.push(hatch.energyPort);
      shares.set(id, share);
    }
  }
  const donors = [...shares].flatMap(([id, share]) => {
    const peer = nodes.get(id);
    return peer?.type === "machine" ? [{ id, energy: allocatedEnergy(id, productionEnergy(peer.data)), share }] : [];
  });
  const borrowed = donors.reduce((sum, donor) => sum + donor.share.amount, 0);
  return {
    energy: borrowed ? carryRuleStructure(base, { ...base, stored: base.stored + borrowed }) : base,
    settle(remaining: EnergyState) {
      if (remaining.stored === base.stored + borrowed && remaining.tier === base.tier && remaining.amps === base.amps) return base;
      let spent = Math.max(0, base.stored + borrowed - remaining.stored);
      const local = Math.min(base.stored, spent);
      spent -= local;
      for (const donor of donors) {
        if (spent <= 0) break;
        const peer = nodes.get(donor.id);
        if (peer?.type !== "machine") continue;
        const taken = Math.min(spent, donor.share.amount);
        if (taken <= 0) continue;
        nodes.set(peer.id, { ...peer, data: { ...peer.data, energy: subtractHatchEnergy(donor.energy, taken, donor.share.ports) } });
        spent -= taken;
      }
      if (remaining === base) return base;
      const ports = orderedEnergyHatches(topology, node.id).flatMap(({ energyPort }) => energyPort ? [energyPort] : []);
      return { ...remaining, ...subtractHatchEnergy(allocatedEnergy(node.id, base), local, ports), tier: remaining.tier, amps: remaining.amps };
    },
  };
}

/** Borrow only eligible stock and debit its real owner only when the recipe consumes it. */
export function sharedRecipeInputs(node: MachineNode, runtime: MachineRecipeState | undefined, topology: HatchTopology, nodes: IndexedNodes) {
  if (!runtime || runtime.processing) return { runtime, settle: (next: MachineRecipeState | undefined) => next };
  const inputs = { ...runtime.inputs };
  const inputItems = { ...runtime.inputItems };
  const taken = new Map<string, Array<{ owner: string; key: string; amount: number; index?: number; port?: string; resource: IndexedResource }>>();
  const donors = sharedInputDonors(node.id, topology, nodes);
  const reserved = new Map<AutoDonor, number>();
  for (const ingredient of machinePorts(runtime.recipe.inputs)) {
    const kind = materialHatchKind("inputs", ingredient.kind);
    if (!kind) continue;
    const key = machineSlotKey(ingredient);
    const local = runtime.inputs[key] ?? 0;
    let room = machineInputCapacity(ingredient, node.data.liquidAirHatch, runtime) - local;
    const actual = inputItems[key];
    for (const donor of donors) {
      if (room <= 0) break;
      const { resource, count } = donor.stack;
      if (!matches(ingredient, { ...resource, amount: 1 }) ||
          (actual && (actual.id !== resource.id || actual.nbt !== resource.nbt)) ||
          (inputItems[key] && (inputItems[key].id !== resource.id || inputItems[key].nbt !== resource.nbt))) continue;
      const amount = Math.min(room, count - (reserved.get(donor) ?? 0));
      if (amount <= 0) continue;
      const entries = taken.get(key) ?? [];
      entries.push({ owner: donor.owner, key: donor.key ?? "", amount, index: donor.index, port: donor.port, resource });
      taken.set(key, entries);
      reserved.set(donor, (reserved.get(donor) ?? 0) + amount);
      inputs[key] = (inputs[key] ?? 0) + amount;
      if (ingredient.kind === "item") inputItems[key] = resource;
      room -= amount;
    }
  }
  if (!taken.size) return { runtime, settle: (next: MachineRecipeState | undefined) => next };
  const projected = { ...runtime, inputs, inputItems };
  return {
    runtime: projected,
    settle(next: MachineRecipeState | undefined) {
      if (!next || next === projected) return runtime;
      const localInputs = { ...next.inputs };
      for (const [key, entries] of taken) {
        const before = runtime.inputs[key] ?? 0;
        const consumed = Math.max(0, inputs[key] - (next.inputs[key] ?? 0));
        localInputs[key] = Math.max(0, before - consumed);
        let remaining = consumed - before;
        for (const entry of entries) {
          if (remaining <= 0) break;
          const peer = nodes.get(entry.owner);
          if (peer?.type !== "machine") continue;
          const amount = Math.min(remaining, entry.amount);
          const data = entry.port ? recordMaterialPort(peer.data, "inputs", entry.index ?? entry.key,
            entry.resource, entry.port, -amount) : peer.data;
          const { automatic } = data;
          if (automatic && entry.index !== undefined) {
            const inputs = automatic.inputs.slice();
            const slot = inputs[entry.index];
            const left = (slot.stack?.count ?? 0) - amount;
            inputs[entry.index] = { ...slot, stack: slot.stack && left > 0 ? { ...slot.stack, count: left } : undefined };
            nodes.set(peer.id, { ...peer, data: { ...data, automatic: { ...automatic, inputs } } });
          } else {
            const { index, key, state } = machineSection(data, entry.key);
            if (state) nodes.set(peer.id, { ...peer, data: patchMachineSection(data, index, {
              ...state, inputs: { ...state.inputs, [key]: (state.inputs[key] ?? 0) - amount },
            }) });
          }
          remaining -= amount;
        }
      }
      return { ...next, inputs: localInputs, inputItems: runtime.inputItems };
    },
  };
}

function slotCount(hatch: SpatialHatch) {
  return (usableHatch(hatch.item)?.slots ?? 1) * (hatch.copies ?? 1);
}
const materialCapacity = (hatch: SpatialHatch) => usableHatch(hatch.item)?.capacity ?? (hatch.kind.startsWith("item") ? 64 : 64000);

type Content = { resource: IndexedResource; count: number };
type Slot = { resource?: IndexedResource; count: number };
function fitSlots(slots: Slot[], entry: Content, capacity: number) {
  let left = entry.count;
  for (const slot of slots) {
    if (!slot.resource || slot.resource.id !== entry.resource.id ||
        (slot.resource.nbt ?? "") !== (entry.resource.nbt ?? "")) continue;
    const moved = Math.min(left, capacity - slot.count);
    slot.count += moved;
    left -= moved;
    if (!left) return 0;
  }
  for (const slot of slots) {
    if (slot.resource) continue;
    const moved = Math.min(left, capacity);
    slot.resource = entry.resource;
    slot.count = moved;
    left -= moved;
    if (!left) return 0;
  }
  return left;
}

type MaterialSide = "inputs" | "outputs";
const materialEntryId = (side: MaterialSide, key: string | number, resource: IndexedResource) =>
  JSON.stringify([side, key, resource.kind, resource.id, resource.nbt ?? ""]);

function materialEntries(node: MachineNode, side: MaterialSide) {
  return side === "inputs" ? inputEntries(node).map(({ index, key, stack }) => ({ key: index ?? key!, stack }))
    : outputEntries(node);
}

function materialOccupancy(topology: HatchTopology, nodes: IndexedNodes, id: string, role: HatchKind) {
  const members = topology.rows.get(id)?.members.map((member) => member.id) ?? [id];
  const side = role.endsWith("Input") ? "inputs" : "outputs";
  const kind = role.startsWith("item") ? "item" : "fluid";
  const capacities = new Map<string,number>();
  const slots = new Map<string, Slot[]>();
  const portions: { owner: MachineNode; key: string | number; stack: Stack; port: string; count: number }[] = [];
  const entries = members.flatMap((member) => {
    const owner = nodes.get(member);
    if (owner?.type !== "machine") return [];
    const hatches = (topology.byMachine.get(member) ?? []).filter((hatch) => hatch.kind === role)
      .sort((a, b) => a.members.length - b.members.length);
    for (const hatch of hatches) {
      const port = hatch.materialPort!;
      capacities.set(port, materialCapacity(hatch));
      if (!slots.has(port)) slots.set(port, Array.from({ length: slotCount(hatch) }, () => ({ count: 0 })));
    }
    return materialEntries(owner, side).flatMap(({ key, stack }) => {
      if (stack.resource.kind !== kind || stack.count <= 0) return [];
      const recipe = side === "outputs" && kind === "fluid" && typeof key === "string"
        ? machineSection(owner.data, key).state?.recipe : undefined;
      const level = recipe && distillationOutputLevels(owner.data, recipe.outputs)?.get(stack.resource.id);
      return [{ owner, key, stack, hatches: level === undefined ? hatches :
        hatches.filter(hatch => hatch.members.some(m => m.id === member && m.layer === level)), left: stack.count }];
    });
  });
  for (const pinned of [true, false]) {
    for (const entry of entries) {
      const attribution = entry.owner.data.hatchContents?.[materialEntryId(side, entry.key, entry.stack.resource)];
      for (const hatch of entry.hatches) {
        if (entry.left <= 0) break;
        const port = hatch.materialPort!;
        const count = pinned ? Math.min(entry.left, attribution?.[port] ?? 0) : entry.left;
        if (count <= 0) continue;
        const placed = count - fitSlots(slots.get(port)!, { resource: entry.stack.resource, count }, materialCapacity(hatch));
        if (placed <= 0) continue;
        entry.left -= placed;
        portions.push({ owner: entry.owner, key: entry.key, stack: entry.stack, port, count: placed });
      }
    }
  }
  function reserve(port: string, resource: IndexedResource, limit: number, commit: boolean) {
    const current = slots.get(port);
    return current && limit > 0 ? limit - fitSlots(commit ? current : current.map((slot) => ({ ...slot })),
      { resource, count: limit }, capacities.get(port) ?? 0) : 0;
  }
  return { portions, overflow: entries.some(({ left }) => left > 0), reserve };
}

export function persistMaterialHatches(topology: HatchTopology, nodes: IndexedNodes) {
  const contents = new Map<string, NonNullable<MachineNode["data"]["hatchContents"]>>();
  const ids = [...topology.byMachine.keys()];
  for (const id of ids) {
    const row = topology.rows.get(id);
    if (row && row.root !== id) continue;
    for (const role of ["itemInput", "itemOutput", "fluidInput", "fluidOutput"] as const) {
      const side = role.endsWith("Input") ? "inputs" : "outputs";
      for (const { owner, key, stack, port, count } of materialOccupancy(topology, nodes, id, role).portions) {
        const state = contents.get(owner.id) ?? {};
        const entry = materialEntryId(side, key, stack.resource);
        const positions = state[entry] ?? {};
        positions[port] = (positions[port] ?? 0) + count;
        state[entry] = positions;
        contents.set(owner.id, state);
      }
    }
  }
  for (const id of ids) {
    const node = nodes.get(id);
    if (node?.type !== "machine") continue;
    const next = contents.get(id);
    if (JSON.stringify(next) !== JSON.stringify(node.data.hatchContents))
      nodes.set(id, { ...node, data: { ...node.data, hatchContents: next } });
  }
}

export function materialHatchOutputs(id: string, port: string, topology: HatchTopology, nodes: IndexedNodes) {
  const hatch = topology.byMachine.get(id)?.find((entry) => entry.materialPort === port);
  if (!hatch) return [];
  return materialOccupancy(topology, nodes, id, hatch.kind).portions.filter((entry) => entry.port === port);
}

function recordMaterialPort(data: MachineNode["data"], side: MaterialSide, key: string | number,
  resource: IndexedResource, port: string, count: number) {
  const entry = materialEntryId(side, key, resource);
  const before = data.hatchContents?.[entry];
  const slots = { ...before };
  const next = (slots[port] ?? 0) + count;
  if (next > 0) slots[port] = next;
  else delete slots[port];
  const hatchContents = { ...data.hatchContents };
  if (Object.keys(slots).length) hatchContents[entry] = slots;
  else delete hatchContents[entry];
  return { ...data, hatchContents };
}

export function debitMaterialHatch(node: BoardNode, key: string, resource: IndexedResource, port: string, count: number): BoardNode {
  return node.type === "machine" && node.data.hatchContents
    ? { ...node, data: recordMaterialPort(node.data, "outputs", key, resource, port, -count) } : node;
}

export function depositMaterialHatch(id: string, port: string, resource: IndexedResource, limit: number,
  topology: HatchTopology, nodes: IndexedNodes, excluded: string) {
  const hatch = topology.byMachine.get(id)?.find((entry) => entry.materialPort === port);
  if (!hatch || !hatch.kind.endsWith("Input")) return;
  const count = Math.floor(materialOccupancy(topology, nodes, id, hatch.kind).reserve(port, resource, limit, false));
  if (count <= 0) return;
  for (const { id: owner } of hatch.members) {
    if (owner === excluded) continue;
    const node = nodes.get(owner);
    if (node?.type !== "machine" || node.data.aePatterns?.mode === "ae") continue;
    const { automatic } = node.data;
    if (automatic) {
      const moved = Math.min(count, automaticRoom(automatic, resource, node.data.uniqueItemInputs));
      if (moved <= 0) continue;
      const next = depositAutomatic(automatic, resource, moved, node.data.uniqueItemInputs);
      let data = { ...node.data, automatic: next };
      next.inputs.forEach((slot, index) => {
        const added = (slot.stack?.count ?? 0) - (automatic.inputs[index].stack?.count ?? 0);
        if (added > 0) data = { ...recordMaterialPort(data, "inputs", index, resource, port, added), automatic: next };
      });
      return { node: { ...node, data }, count: moved };
    }
    for (const [section, state] of recipeSections(node.data).entries()) {
      if (!state) continue;
      const circuit = recipeVirtualCircuit(node.data.machineItemId ?? "", state.recipe, state.virtualCircuit ?? node.data.virtualCircuit);
      for (const slot of machinePorts(state.recipe.inputs)) {
        if (suppliesVirtualCircuit(circuit, slot)) continue;
        const key = machineSlotKey(slot), handleKey = sharedSlot(section, key);
        if (!matches(slot, { ...resource, amount: 1 }) || repeatsMachineInput(node.data, handleKey, resource)) continue;
        const present = state.inputs[key] ?? 0;
        const actual = state.inputItems?.[key] ?? slot;
        if (present && (actual.id !== resource.id || (actual.nbt ?? "") !== (resource.nbt ?? ""))) continue;
        const moved = Math.min(count, machineInputCapacity(slot, node.data.liquidAirHatch, state) - present);
        if (moved <= 0) continue;
        const data = recordMaterialPort(node.data, "inputs", handleKey, resource, port, moved);
        return { node: { ...node, data: patchMachineSection(data, section, {
          ...state, inputs: { ...state.inputs, [key]: present + moved },
          inputItems: resource.kind === "item" ? { ...state.inputItems, [key]: resource } : state.inputItems,
        }) }, count: moved };
      }
    }
  }
}
function machineInputStocks(data: MachineNode["data"]): Content[] {
  if (data.automatic) return data.automatic.inputs.flatMap(({ stack, overflow, circuit }) =>
    stack && !overflow && !circuit ? [stack] : []);
  return recipeMaterialEntries(data, "inputs").map(({ stack }) => stack);
}

export function sharedInputEditFits(node: MachineNode, patch: Partial<MachineNode["data"]>, nodes: readonly BoardNode[]) {
  if (!node.data.spatialBuild?.group) return true;
  const topology = hatchTopology(nodes);
  if (!topology.rows.has(node.id)) return true;
  const old = new Map<string, number>();
  const keyOf = (resource: IndexedResource) => JSON.stringify([resource.kind, resource.id, resource.nbt ?? ""]);
  for (const stock of machineInputStocks(node.data)) {
    const key = keyOf(stock.resource);
    old.set(key, (old.get(key) ?? 0) + stock.count);
  }
  const snapshots = new Map(nodes.map((entry) => [entry.id, entry]));
  for (const stock of machineInputStocks({ ...node.data, ...patch })) {
    const key = keyOf(stock.resource);
    const existing = old.get(key) ?? 0;
    old.set(key, Math.max(0, existing - stock.count));
    const added = stock.count - existing;
    if (added > 0 && sharedInputRoom(node.id, stock.resource, topology, snapshots, added) < added) return false;
  }
  return true;
}

export function sharedInputRoom(id: string, resource: IndexedResource, topology: HatchTopology, nodes: IndexedNodes, limit: number) {
  const row = topology.rows.get(id);
  const kind = materialHatchKind("inputs", resource.kind);
  if (!row || !kind || !sharedHatchPeers(topology, id, kind).size || limit <= 0) return limit;
  const occupancy = materialOccupancy(topology, nodes, id, kind);
  let left = limit;
  for (const hatch of (topology.byMachine.get(id) ?? []).filter((entry) => entry.kind === kind)) {
    const room = occupancy.reserve(hatch.materialPort!, resource, left, false);
    left -= room;
    if (left <= 0) break;
  }
  return limit - left;
}

function recipeSections(data: MachineNode["data"]) {
  return [data.machineRecipe, ...(data.sharedRecipes?.extra ?? [])];
}

function recipeMaterialEntries(data: MachineNode["data"], side: MaterialSide) {
  return recipeSections(data).flatMap((state, index) => state ? machinePorts(state.recipe[side]).flatMap(port => {
    const key = machineSlotKey(port);
    const count = state[side][key] ?? 0;
    const resource = (side === "inputs" ? state.inputItems?.[key] : undefined) ?? port;
    return count > 0 ? [{ key: sharedSlot(index, key), stack: { resource, count } }] : [];
  }) : []);
}

function outputEntries(node: MachineNode) {
  if (node.data.automatic) return Object.entries(node.data.automatic.outputs).flatMap(([key, stack]) =>
    stack.count > 0 ? [{ key, stack }] : []);
  return recipeMaterialEntries(node.data, "outputs");
}

export function reachableSharedOutputs(id: string, kind: "itemOutput" | "fluidOutput", topology: HatchTopology, nodes: IndexedNodes) {
  const accessible = new Set((topology.byMachine.get(id) ?? []).filter((hatch) =>
    hatch.kind === kind && hatch.members.length > 1).map((hatch) => hatch.materialPort));
  return accessible.size ? materialOccupancy(topology, nodes, id, kind).portions.flatMap((entry) =>
    entry.owner.id !== id && accessible.has(entry.port) && typeof entry.key === "string"
      ? [{ owner: entry.owner, key: entry.key, count: entry.count }] : []) : [];
}

/** Check a physical output layout once per completion. Existing buffers remain owned by their original cards. */
export function sharedOutputsFit(id: string, batch: MachineRecipeState, topology: HatchTopology, nodes: IndexedNodes) {
  const row = topology.rows.get(id);
  if (!row) return true;
  for (const kind of ["itemOutput", "fluidOutput"] as const) {
    if (!sharedHatchPeers(topology, id, kind).size) continue;
    const material = kind === "itemOutput" ? "item" : "fluid";
    const occupancy = materialOccupancy(topology, nodes, id, kind);
    if (occupancy.overflow) return false;
    const hatches = (topology.byMachine.get(id) ?? []).filter((hatch) => hatch.kind === kind)
      .sort((a, b) => a.members.length - b.members.length);
    const owner=nodes.get(id);
    const levels=owner?.type==="machine" && material==="fluid" ? distillationOutputLevels(owner.data,batch.recipe.outputs) : undefined;
    for (const resource of machinePorts(batch.recipe.outputs)) {
      if (resource.kind !== material || resource.amount > machineOutputCapacity(batch, resource)) continue;
      let left = resource.amount * (batch.processing?.batches ?? 1);
      for (const hatch of hatches) {
        if(levels?.has(resource.id) && !hatch.members.some(member=>member.id===id && member.layer===levels.get(resource.id))) continue;
        left -= occupancy.reserve(hatch.materialPort!, resource, left, true);
        if (left <= 0) break;
      }
      if (left > 0) return false;
    }
  }
  return true;
}

type AutoDonor = { owner: string; stack: Stack; index?: number; key?: string; port?: string };

function inputEntries(node: MachineNode): AutoDonor[] {
  if (node.data.automatic) return node.data.automatic.inputs.flatMap((slot, index) =>
    slot.stack && !slot.overflow && !slot.circuit ? [{ owner: node.id, stack: slot.stack, index }] : []);
  return recipeMaterialEntries(node.data, "inputs").map(entry => ({ owner: node.id, ...entry }));
}

function sharedInputDonors(id: string, topology: HatchTopology, nodes: IndexedNodes): AutoDonor[] {
  const row = topology.rows.get(id);
  if (!row) return [];
  const borrowed: AutoDonor[] = [];
  for (const kind of ["itemInput", "fluidInput"] as const) {
    const accessible = new Set((topology.byMachine.get(id) ?? []).filter((hatch) =>
      hatch.kind === kind && hatch.members.length > 1).map((hatch) => hatch.materialPort));
    if (!accessible.size) continue;
    for (const entry of materialOccupancy(topology, nodes, id, kind).portions) {
      if (entry.owner.id === id || !accessible.has(entry.port)) continue;
      borrowed.push({ owner: entry.owner.id, port: entry.port,
        ...(typeof entry.key === "number" ? { index: entry.key } : { key: entry.key }),
        stack: { ...entry.stack, count: entry.count } });
    }
  }
  return borrowed;
}

export function sharedAutomaticInputs(node: MachineNode, topology: HatchTopology, nodes: IndexedNodes) {
  const automatic = node.data.automatic!;
  const localSlotCount = automatic.inputs.length;
  const borrowed = sharedInputDonors(node.id, topology, nodes);
  const augmented: AutomaticMachine = borrowed.length ? { ...automatic, inputs: [
    ...automatic.inputs,
    ...borrowed.map(({ stack }) => ({ kind: stack.resource.kind as "item" | "fluid", stack })),
  ] } : automatic;
  return {
    automatic: augmented,
    settle(next: AutomaticMachine): AutomaticMachine {
      if (!borrowed.length) return next;
      borrowed.forEach((entry, index) => {
        const count = entry.stack.count - (next.inputs[localSlotCount + index]?.stack?.count ?? 0);
        if (count <= 0) return;
        const peer = nodes.get(entry.owner);
        if (peer?.type !== "machine") return;
        const data = entry.port ? recordMaterialPort(peer.data, "inputs", entry.index ?? entry.key!,
          entry.stack.resource, entry.port, -count) : peer.data;
        const { automatic: donorAutomatic } = data;
        if (donorAutomatic && entry.index !== undefined) {
          const inputs = donorAutomatic.inputs.slice();
          const slot = inputs[entry.index];
          const remaining = (slot.stack?.count ?? 0) - count;
          inputs[entry.index] = { ...slot, stack: slot.stack && remaining > 0 ? { ...slot.stack, count: remaining } : undefined };
          nodes.set(peer.id, { ...peer, data: { ...data, automatic: { ...donorAutomatic, inputs } } });
        } else if (entry.key) {
          const { state, index, key } = machineSection(data, entry.key);
          if (state) nodes.set(peer.id, { ...peer, data: patchMachineSection(data, index, {
            ...state, inputs: { ...state.inputs, [key]: (state.inputs[key] ?? 0) - count },
          }) });
        }
      });
      return { ...next, inputs: next.inputs.slice(0, localSlotCount) };
    },
  };
}

export function hatchEnergyView(topology: HatchTopology, id: string) {
  const row = topology.rows.get(id);
  if (!row) return;
  const own = orderedEnergyHatches(topology, id);
  const byId = new Map(row.members.map((member) => [member.id, member]));
  const amounts = allocateHatchEnergy(topology, row.members, (member) => byId.get(member));
  const bars = new Map<string, { tier: number; cap: number; stored: number; amps: number; ports: string[]; using: string[] }>();
  for (const hatch of own) {
    const members = row.members.filter((member) => hatch.members.some((entry) => entry.id === member.id));
    if (!hatch.energyPort || members[0]?.id !== id) continue;
    const tier = energyHatchTier(hatch.item) ?? 0;
    const signature = JSON.stringify([tier, usableHatch(hatch.item)?.family === "激光能源仓" ? hatch.key : null, members.map((member) => member.id)]);
    const bar = bars.get(signature) ?? { tier, cap: 0, stored: 0, amps: 0, ports: [],
      using: members.length > 1 ? members.map(({ data }) => data.title) : [] };
    bar.cap += hatchEnergyCapacity(hatch);
    bar.stored += amounts.get(hatch.key)?.total ?? 0;
    bar.amps += (usableHatch(hatch.item)?.ratedAmps ?? 2) * (hatch.copies ?? 1);
    bar.ports.push(hatch.energyPort);
    bars.set(signature, bar);
  }
  return { amps: own.reduce((sum,hatch)=>sum+(usableHatch(hatch.item)?.ratedAmps??2)*(hatch.copies??1),0), bars: [...bars.values()].map((bar) => ({ ...bar, key: groupedEnergyPort(bar.ports) })) };
}


export function preserveSharedHatchWires(nodes: readonly BoardNode[], edges: Wire[], removing: ReadonlySet<string>,
  explicit: ReadonlySet<string>, retained = nodes) {
  const topology = hatchTopology(nodes);
  if (!topology.groups.length) return new Map<string, Wire>();
  const byId = new Map(retained.map((node) => [node.id, node]));
  const original = new Map(nodes.map((node) => [node.id, node]));
  const moved = new Map<string, Wire>();
  function endpoints(id: string, handle: string | null | undefined, side: "inputs" | "outputs") {
    if (!removing.has(id)) return [{ id, handle }];
    const port = readPort(original.get(id), handle);
    if (!port) return [];
    if (port.key.startsWith(MATERIAL_HATCH_PORT_PREFIX)) {
      const hatch = topology.byMachine.get(id)?.find((entry) => entry.materialPort === port.key);
      return (hatch?.members ?? []).flatMap((member) =>
        removing.has(member.id) || !readPort(byId.get(member.id), handle) ? [] : [{ id: member.id, handle }]);
    }
    const energyPorts = side === "inputs" ? energyPortMembers(port.key) : undefined;
    if (energyPorts) {
      const hatches = topology.byMachine.get(id)?.filter((entry) => entry.energyPort && energyPorts.includes(entry.energyPort)) ?? [];
      const peers = new Set(hatches.flatMap(({ members }) => members.map((member) => member.id)));
      return [...peers].flatMap((peer) => {
        if (removing.has(peer)) return [];
        const ports = hatches.flatMap((hatch) => hatch.energyPort && hatch.members.some((member) => member.id === peer)
          ? [hatch.energyPort] : []);
        if (!ports.length) return [];
        const next = portId("input", groupedEnergyPort(ports));
        return readPort(byId.get(peer), next) ? [{ id: peer, handle: next }] : [];
      });
    }
    const role = port.resource.kind === "power" && side === "inputs" ? "energy" : materialHatchKind(side, port.resource.kind);
    if (!role || independentHatchCount(topology, id, role)) return [];
    const direction = side === "inputs" ? "input" : "output";
    return [...sharedHatchPeers(topology, id, role)].flatMap((peer) => {
      const node = byId.get(peer);
      if (removing.has(peer) || node?.type !== "machine") return [];
      const handles = new Set([handle]);
      const kind = port.resource.kind;
      if ((kind === "item" || kind === "fluid") && node.data.automatic) {
        if (side === "inputs") handles.add(portId(direction, automaticInputKey(kind)));
        else {
          handles.add(portId(direction, automaticOutputKey(port.resource)));
          if (autoOutputKind(port.key)) handles.add(portId(direction, autoOutputPort(kind)));
        }
      } else if (kind !== "power") {
        for (const resource of machinePorts(node.data.machineRecipe?.recipe[side] ?? [])) {
          if (resource.kind === kind && resource.id === port.resource.id && resource.nbt === port.resource.nbt)
            handles.add(portId(direction, machineSlotKey(resource)));
        }
      }
      return [...handles].filter((candidate) => readPort(node, candidate)).map((handle) => ({ id: peer, handle }));
    });
  }

  for (const edge of edges) {
    if (!edge.data || explicit.has(edge.id) || (!removing.has(edge.source) && !removing.has(edge.target))) continue;
    const sources = endpoints(edge.source, edge.sourceHandle, "outputs");
    const targets = endpoints(edge.target, edge.targetHandle, "inputs");
    for (const source of sources) {
      if (moved.has(edge.id)) break;
      for (const target of targets) {
        if (source.id === target.id) continue;
        const a = readPort(byId.get(source.id), source.handle);
        const b = readPort(byId.get(target.id), target.handle);
        if (!a) continue;
        const next = { ...edge, source: source.id, target: target.id, sourceHandle: source.handle,
          targetHandle: target.handle, data: { ...edge.data, sourceRecipe: a.recipe,
            targetRecipe: b?.recipe ?? edge.data.targetRecipe } };
        if (wireStillFits(next, (id) => byId.get(id))) { moved.set(edge.id, next); break; }
      }
    }
  }
  return moved;
}

export function sharedDebugChargeRoom(id: string, topology: HatchTopology, nodes: IndexedNodes, fallback: number) {
  const row = topology.rows.get(id);
  const hatches = orderedEnergyHatches(topology, id);
  if (!row || !hatches.some(({ members }) => members.length > 1)) return fallback;
  const amounts = allocateHatchEnergy(topology, row.members, (member) => nodes.get(member));
  const room = hatches.reduce((sum, hatch) =>
    sum + Math.max(0, hatchEnergyCapacity(hatch) - (amounts.get(hatch.key)?.total ?? 0)), 0);
  return Math.min(fallback, room);
}

export function sharedPowerLimits(topology: HatchTopology, nodes: IndexedNodes) {
  const used = new Map<string, number>();
  return (id: string, voltage: number, port?: string, wholePackets = false, packetVoltage = voltage, laser = false) => {
    const row = topology.rows.get(id);
    const scoped = energyPortMembers(port);
    const hatches = orderedEnergyHatches(topology, id);
    if (!hatches.length || (!scoped && !hatches.some(({ members }) => members.length > 1))) return;
    const node = nodes.get(id);
    const members = row?.members ?? (node?.type === "machine" ? [node] : []);
    const amounts = allocateHatchEnergy(topology, members, (member) => nodes.get(member));
    const accounts: { key: string; port: string; budget: number }[] = [];
    for (const hatch of hatches) {
      if ((usableHatch(hatch.item)?.family === "激光能源仓") !== laser) continue;
      if (!hatch.energyPort || (scoped && (!scoped.includes(hatch.energyPort) ||
          voltage !== VOLTAGES[energyHatchTier(hatch.item) ?? 0]))) continue;
      const room = Math.max(0, hatchEnergyCapacity(hatch) - (amounts.get(hatch.key)?.total ?? 0));
      if (!room) continue;
      const available = laser ? room : Math.min(room, Math.max(0, (usableHatch(hatch.item)?.maxAmps ?? 2) * (hatch.copies ?? 1) - (used.get(hatch.key) ?? 0)) * packetVoltage);
      const budget = wholePackets ? Math.floor(available / packetVoltage) * packetVoltage : available;
      accounts.push({ key: hatch.key, port: hatch.energyPort, budget });
    }
    const budget = accounts.reduce((sum, entry) => sum + entry.budget, 0);
    return {
      rate: budget,
      room: budget,
      record(amount: number) {
        const additions: Record<string, number> = {};
        for (const entry of accounts) {
          if (amount <= 0) break;
          const accepted = Math.min(amount, entry.budget);
          if (!accepted) continue;
          used.set(entry.key, (used.get(entry.key) ?? 0) + accepted / packetVoltage);
          additions[entry.port] = accepted;
          amount -= accepted;
        }
        return additions;
      },
    };
  };
}


function moveStockToSurvivors(
  side: "inputs" | "outputs", resource: IndexedResource, count: number,
  role: HatchKind, port: string, peers: readonly string[], topology: HatchTopology, updated: IndexedNodes,
) {
  for (const peerId of peers) {
    const peer = updated.get(peerId);
    if (peer?.type !== "machine") continue;
    const { automatic, machineRecipe } = peer.data;
    let data = peer.data;
    if (automatic) {
      if (side === "inputs") {
        const moved = Math.min(count, automaticRoom(automatic, resource, peer.data.uniqueItemInputs));
        if (moved <= 0) continue;
        const next = depositAutomatic(automatic, resource, moved, peer.data.uniqueItemInputs);
        data = { ...data, automatic: next };
        next.inputs.forEach((slot, index) => {
          const added = (slot.stack?.count ?? 0) - (automatic.inputs[index].stack?.count ?? 0);
          if (added > 0) data = recordMaterialPort(data, "inputs", index, resource, port, added);
        });
        count -= moved;
      } else {
        const key = automaticOutputKey(resource);
        const old = automatic.outputs[key]?.count ?? 0;
        const used = Object.values(automatic.outputs).filter(({ count, resource: entry }) =>
          count > 0 && entry.kind === resource.kind).length;
        const maxSlots = (topology.byMachine.get(peerId) ?? []).filter((hatch) => hatch.kind === role)
          .reduce((sum, hatch) => sum + slotCount(hatch), 0);
        if (!old && used >= maxSlots) continue;
        const moved = Math.min(count, Math.max(0,Math.max(0,...(topology.byMachine.get(peerId)??[]).filter(h=>h.kind===role).map(materialCapacity))-old));
        if (moved <= 0) continue;
        data = { ...recordMaterialPort(data, "outputs", key, resource, port, moved), automatic: { ...automatic, outputs: { ...automatic.outputs, [key]: { resource, count: old + moved } } } };
        count -= moved;
      }
    } else if (machineRecipe) {
      for (const [section, state] of recipeSections(data).entries()) {
        if (!state || !count) continue;
        for (const slot of machinePorts(state.recipe[side])) {
          const key = machineSlotKey(slot), handleKey = sharedSlot(section, key);
          const current = machineSection(data, handleKey).state!;
          if (slot.kind !== resource.kind || (side === "inputs" ? !matches(slot, { ...resource, amount: 1 })
            : slot.id !== resource.id || slot.nbt !== resource.nbt)) continue;
          const old = current[side][key] ?? 0;
          const actual = current.inputItems?.[key] ?? slot;
          if (side === "inputs" && old && (resource.id !== actual.id || resource.nbt !== actual.nbt)) continue;
          const limit = side === "inputs" ? machineInputCapacity(slot, peer.data.liquidAirHatch, current) : machineOutputCapacity(current, slot);
          const moved = Math.min(count, Math.max(0, limit - old));
          if (!moved) continue;
          count -= moved;
          data = patchMachineSection(recordMaterialPort(data, side, handleKey, resource, port, moved), section, {
            ...current, [side]: { ...current[side], [key]: old + moved },
            ...(side === "inputs" && resource.kind === "item" ? { inputItems: { ...current.inputItems, [key]: resource } } : {}),
          });
          if (!count) break;
        }
      }
    }
    if (data !== peer.data) updated.set(peerId, { ...peer, data });
    if (!count) break;
  }
  return count;
}

type DismantleAllocation = { role: HatchKind; port: string; peers: string[]; count: number };

function dismantleAllocations(topology: HatchTopology, nodes: IndexedNodes, removing: ReadonlySet<string>) {
  const allocations = new Map<string, DismantleAllocation[]>();
  let blocked = false;
  for (const group of topology.groups) {
    if (!group.some(({ id }) => removing.has(id))) continue;
    for (const side of ["inputs", "outputs"] as const) {
      for (const material of ["item", "fluid"] as const) {
        const role = materialHatchKind(side, material)!;
        const occupancy = materialOccupancy(topology, nodes, group[0].id, role);
        for (const entry of occupancy.portions) {
          const { id } = entry.owner;
          if (!removing.has(id)) continue;
          const hatch = topology.byMachine.get(id)?.find(({ materialPort }) => materialPort === entry.port);
          const peers = hatch?.members.filter((member) => !removing.has(member.id)).map((member) => member.id) ?? [];
          if (!peers.length) continue;
          const key = JSON.stringify([id, side, entry.key]);
          const shares = allocations.get(key) ?? [];
          shares.push({ role, port: entry.port, peers, count: entry.count });
          allocations.set(key, shares);
        }
        for (const member of group) {
          const node = nodes.get(member.id);
          if (material !== "fluid" || node?.type !== "machine" || !removing.has(node.id) ||
              ![...sharedHatchPeers(topology, node.id, role)].some((id) => !removing.has(id))) continue;
          for (const { key, stack } of materialEntries(node, side)) {
            if (stack.resource.kind !== "fluid") continue;
            const placed = occupancy.portions.filter((entry) => entry.owner.id === node.id && entry.key === key)
              .reduce((sum, entry) => sum + entry.count, 0);
            if (placed < stack.count) blocked = true;
          }
        }
      }
    }
  }
  return { allocations, blocked };
}

function dismantleEnergyAllocations(topology: HatchTopology, nodes: IndexedNodes, removing: ReadonlySet<string>) {
  const shares = new Map<string, { peers: string[]; amount: number; port: string }[]>();
  for (const group of topology.groups) {
    if (!group.some(({ id }) => removing.has(id))) continue;
    const amounts = allocateHatchEnergy(topology, group, (id) => nodes.get(id));
    for (const { id } of group) {
      if (!removing.has(id)) continue;
      for (const hatch of orderedEnergyHatches(topology, id)) {
        const amount = amounts.get(hatch.key)?.owners.get(id) ?? 0;
        if (!amount || !hatch.energyPort) continue;
        const peers = hatch.members.filter((member) => !removing.has(member.id)).map((member) => member.id);
        if (!peers.length) continue;
        const current = shares.get(id) ?? [];
        current.push({ peers, amount, port: hatch.energyPort });
        shares.set(id, current);
      }
    }
  }
  return shares;
}

/** Keep reachable stock with surviving references before calculating a deletion refund. */
export function retainSharedMachineBuffers(nodes: readonly BoardNode[], removing: ReadonlySet<string>) {
  const topology = hatchTopology(nodes);
  if (!topology.groups.length) return { nodes, blocked: false };
  const updated = new Map(nodes.map((node) => [node.id, node]));
  let { allocations, blocked } = dismantleAllocations(topology, updated, removing);
  const energyAllocations = dismantleEnergyAllocations(topology, updated, removing);

  for (const id of removing) {
    const node = updated.get(id);
    if (node?.type !== "machine" || !topology.rows.has(id)) continue;
    function move(side: "inputs" | "outputs", key: string | number, stack: Content) {
      let count = stack.count;
      for (const share of allocations.get(JSON.stringify([id, side, key])) ?? []) {
        const left = moveStockToSurvivors(side, stack.resource, share.count, share.role, share.port, share.peers, topology, updated);
        if (left > 0 && stack.resource.kind === "fluid") blocked = true;
        count -= share.count - left;
      }
      return count;
    }

    let data = node.data;
    let automatic = node.data.automatic;
    if (automatic) {
      const inputs = automatic.inputs.map((slot, index) => {
        if (!slot.stack || slot.overflow || slot.circuit) return slot;
        const count = move("inputs", index, slot.stack);
        return count === slot.stack.count ? slot : { ...slot, stack: count > 0 ? { ...slot.stack, count } : undefined };
      });
      const outputs = Object.fromEntries(Object.entries(automatic.outputs).map(([key, stock]) => [key, {
        ...stock, count: move("outputs", key, stock),
      }]));
      automatic = { ...automatic, inputs, outputs };
    } else {
      for (const [index, state] of recipeSections(data).entries()) {
        if (!state) continue;
        let next = state;
        for (const side of ["inputs", "outputs"] as const) {
          for (const slot of machinePorts(state.recipe[side])) {
            const key = machineSlotKey(slot);
            const before = state[side][key] ?? 0;
            const resource = side === "inputs" ? state.inputItems?.[key] ?? slot : slot;
            const count = move(side, sharedSlot(index, key), { resource, count: before });
            if (count !== before) next = { ...next, [side]: { ...next[side], [key]: count } };
          }
        }
        if (next !== state) data = patchMachineSection(data, index, next);
      }
    }
    const energy = node.data.energy;
    let remaining = energy?.stored ?? 0;
    for (const share of energyAllocations.get(id) ?? []) {
      let available = Math.min(remaining, share.amount);
      for (const peerId of share.peers) {
        if (available <= 0) break;
        const peer = updated.get(peerId);
        if (peer?.type !== "machine") continue;
        const target = productionEnergy(peer.data);
        const moved = Math.min(available, energyCapacity(target) - target.stored);
        if (moved <= 0) continue;
        updated.set(peerId, { ...peer, data: { ...peer.data, energy: { ...target, stored: target.stored + moved,
          hatchStored: { ...target.hatchStored, [share.port]: (target.hatchStored?.[share.port] ?? 0) + moved } } } });
        available -= moved;
        remaining -= moved;
      }
    }
    if (data !== node.data || automatic !== node.data.automatic || energy && remaining !== energy.stored)
      updated.set(id, { ...node, data: { ...data, automatic,
        energy: energy ? { ...energy, stored: remaining } : undefined } });
  }
  return { nodes: nodes.map((node) => updated.get(node.id)!), blocked };
}
