import {
  automaticInputKey, automaticOutputKey, automaticRoom, depositAutomatic, type AutomaticMachine,
} from "../automatic";
import { autoOutputKind, autoOutputPort } from "../automatic-drawers";
import type { Stack } from "../../../inventory/model";
import { carryRuleStructure } from "../../energy/machine-rules";
import type { BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import { machineOutputCapacity, machinePorts, machineSlotKey, type MachineRecipeState } from "../machine-recipes";
import { machineInputCapacity } from "../liquid-air-hatch";
import { matches, portId, readPort, wireStillFits, type Wire } from "../../wires/model";
import { productionEnergy, energyHatchTier } from "../../energy/production-power";
import { energyCapacity, VOLTAGES, type EnergyState } from "../../energy/model";
import type { IndexedResource } from "../../../items/types";
import { ENERGY_HATCH_PORT_PREFIX, hatchTopology, installedEnergyPorts, type HatchTopology, type SpatialHatch } from "./hatch-topology";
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
  energyCapacity({ tier: energyHatchTier(hatch.item) ?? 0, stored: 0 });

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
  const taken = new Map<string, Array<{ owner: string; key: string; amount: number; index?: number }>>();
  const donors = sharedInputDonors(node.id, topology, nodes);
  const reserved = new Map<AutoDonor, number>();
  for (const ingredient of machinePorts(runtime.recipe.inputs)) {
    const kind = materialHatchKind("inputs", ingredient.kind);
    if (!kind) continue;
    const key = machineSlotKey(ingredient);
    const local = runtime.inputs[key] ?? 0;
    let room = machineInputCapacity(ingredient, node.data.liquidAirHatch) - local;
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
      entries.push({ owner: donor.owner, key: donor.key ?? "", amount, index: donor.index });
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
          const { automatic, machineRecipe: state } = peer.data;
          if (automatic && entry.index !== undefined) {
            const inputs = automatic.inputs.slice();
            const slot = inputs[entry.index];
            const left = (slot.stack?.count ?? 0) - amount;
            inputs[entry.index] = { ...slot, stack: slot.stack && left > 0 ? { ...slot.stack, count: left } : undefined };
            nodes.set(peer.id, { ...peer, data: { ...peer.data, automatic: { ...automatic, inputs } } });
          } else if (state) nodes.set(peer.id, { ...peer, data: { ...peer.data, machineRecipe: {
            ...state, inputs: { ...state.inputs, [entry.key]: (state.inputs[entry.key] ?? 0) - amount },
          } } });
          remaining -= amount;
        }
      }
      return { ...next, inputs: localInputs, inputItems: runtime.inputItems };
    },
  };
}

function slotCount(hatch: SpatialHatch) {
  if (hatch.kind === "itemInput" || hatch.kind === "itemOutput") {
    const meta = Number(hatch.item.split("@")[1]);
    return (meta - (hatch.kind === "itemInput" ? 69 : 79)) ** 2;
  }
  return 1;
}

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

function placement(topology: HatchTopology, kind: HatchKind, capacity: number) {
  const occupancy = new Map<string, Slot[]>();
  return (owner: string, content: Content, onPlaced?: (hatch: SpatialHatch, amount: number) => void) => {
    let count = content.count;
    const hatches = (topology.byMachine.get(owner) ?? []).filter((hatch) => hatch.kind === kind);
    const preferred = [...hatches].sort((a, b) => a.members.length - b.members.length);
    for (const hatch of preferred) {
      if (count <= 0) break;
      const slots = occupancy.get(hatch.key) ?? Array.from({ length: slotCount(hatch) }, () => ({ count: 0 }));
      occupancy.set(hatch.key, slots);
      const left = fitSlots(slots, { ...content, count }, capacity);
      if (left < count) onPlaced?.(hatch, count - left);
      count = left;
    }
    return count;
  };
}

function machineInputStocks(data: MachineNode["data"]): Content[] {
  if (data.automatic) return data.automatic.inputs.flatMap(({ stack, overflow, circuit }) =>
    stack && !overflow && !circuit ? [stack] : []);
  const state = data.machineRecipe;
  if (!state) return [];
  return machinePorts(state.recipe.inputs).flatMap((slot) => {
    const key = machineSlotKey(slot);
    const count = state.inputs[key] ?? 0;
    return count > 0 ? [{ resource: state.inputItems?.[key] ?? slot, count }] : [];
  });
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
  const capacity = kind === "itemInput" ? 64 : 64_000;
  const place = placement(topology, kind, capacity);
  for (const member of row.members) {
    const current = nodes.get(member.id);
    if (current?.type !== "machine") continue;
    for (const entry of machineInputStocks(current.data))
      if (entry.count > 0 && entry.resource.kind === resource.kind && place(member.id, entry) > 0) return 0;
  }
  return limit - place(id, { resource, count: limit });
}

function outputEntries(node: MachineNode) {
  if (node.data.automatic) return Object.entries(node.data.automatic.outputs).flatMap(([key, stack]) =>
    stack.count > 0 ? [{ key, stack }] : []);
  const state = node.data.machineRecipe;
  if (!state) return [];
  return machinePorts(state.recipe.outputs).flatMap((resource) => {
    const key = machineSlotKey(resource);
    const count = state.outputs[key] ?? 0;
    return count > 0 ? [{ key, stack: { resource, count } }] : [];
  });
}

export function reachableSharedOutputs(id: string, kind: "itemOutput" | "fluidOutput", topology: HatchTopology, nodes: IndexedNodes) {
  const accessible = new Set((topology.byMachine.get(id) ?? []).filter((hatch) =>
    hatch.kind === kind && hatch.members.length > 1).map((hatch) => hatch.key));
  const stocks: { owner: MachineNode; key: string; count: number }[] = [];
  if (!accessible.size) return stocks;
  const material = kind === "itemOutput" ? "item" : "fluid";
  const place = placement(topology, kind, material === "item" ? 64 : 64_000);
  for (const member of topology.rows.get(id)?.members ?? []) {
    const owner = nodes.get(member.id);
    if (owner?.type !== "machine") continue;
    for (const { key, stack } of outputEntries(owner)) {
      if (stack.resource.kind !== material) continue;
      let share = 0;
      place(owner.id, stack, (hatch, count) => {
        if (owner.id !== id && accessible.has(hatch.key)) share += count;
      });
      if (share > 0) stocks.push({ owner, key, count: share });
    }
  }
  return stocks;
}

/** Check a physical output layout once per completion. Existing buffers remain owned by their original cards. */
export function sharedOutputsFit(id: string, batch: MachineRecipeState, topology: HatchTopology, nodes: IndexedNodes) {
  const row = topology.rows.get(id);
  if (!row) return true;
  for (const kind of ["itemOutput", "fluidOutput"] as const) {
    if (!sharedHatchPeers(topology, id, kind).size) continue;
    const material = kind === "itemOutput" ? "item" : "fluid";
    const capacity = material === "item" ? 64 : 64_000;
    const place = placement(topology, kind, capacity);
    for (const member of row.members) {
      const current = nodes.get(member.id);
      if (current?.type !== "machine") continue;
      for (const { stack } of outputEntries(current))
        if (stack.resource.kind === material && place(member.id, stack) > 0) return false;
    }
    for (const resource of machinePorts(batch.recipe.outputs))
      if (resource.kind === material && resource.amount <= machineOutputCapacity(batch, resource) &&
          place(id, { resource, count: resource.amount * (batch.processing?.batches ?? 1) }) > 0) return false;
  }
  return true;
}

type AutoDonor = { owner: string; stack: Stack; index?: number; key?: string };

function inputEntries(node: MachineNode): AutoDonor[] {
  if (node.data.automatic) return node.data.automatic.inputs.flatMap((slot, index) =>
    slot.stack && !slot.overflow && !slot.circuit ? [{ owner: node.id, stack: slot.stack, index }] : []);
  const state = node.data.machineRecipe;
  if (!state) return [];
  return machinePorts(state.recipe.inputs).flatMap((port) => {
    const key = machineSlotKey(port);
    const count = state.inputs[key] ?? 0;
    return count > 0 ? [{ owner: node.id, key, stack: { resource: state.inputItems?.[key] ?? port, count } }] : [];
  });
}

function sharedInputDonors(id: string, topology: HatchTopology, nodes: IndexedNodes): AutoDonor[] {
  const row = topology.rows.get(id);
  if (!row) return [];
  const borrowed: AutoDonor[] = [];
  for (const kind of ["itemInput", "fluidInput"] as const) {
    const accessible = new Set((topology.byMachine.get(id) ?? []).filter((hatch) =>
      hatch.kind === kind && hatch.members.length > 1).map((hatch) => hatch.key));
    if (!accessible.size) continue;
    const material = kind === "itemInput" ? "item" : "fluid";
    const place = placement(topology, kind, material === "item" ? 64 : 64_000);
    for (const member of row.members) {
      const owner = nodes.get(member.id);
      if (owner?.type !== "machine") continue;
      for (const entry of inputEntries(owner)) {
        if (entry.stack.resource.kind !== material) continue;
        let share = 0;
        place(owner.id, entry.stack, (hatch, count) => {
          if (owner.id !== id && accessible.has(hatch.key)) share += count;
        });
        if (share > 0) borrowed.push({ ...entry, stack: { ...entry.stack, count: share } });
      }
    }
  }
  return borrowed;
}

export function sharedAutomaticInputs(node: MachineNode, topology: HatchTopology, nodes: IndexedNodes) {
  const automatic = node.data.automatic!;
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
        const count = entry.stack.count - (next.inputs[automatic.inputs.length + index]?.stack?.count ?? 0);
        if (count <= 0) return;
        const peer = nodes.get(entry.owner);
        if (peer?.type !== "machine") return;
        const { automatic, machineRecipe } = peer.data;
        if (automatic && entry.index !== undefined) {
          const inputs = automatic.inputs.slice();
          const slot = inputs[entry.index];
          const remaining = (slot.stack?.count ?? 0) - count;
          inputs[entry.index] = { ...slot, stack: slot.stack && remaining > 0 ? { ...slot.stack, count: remaining } : undefined };
          nodes.set(peer.id, { ...peer, data: { ...peer.data, automatic: { ...automatic, inputs } } });
        } else if (machineRecipe && entry.key) {
          const key = entry.key;
          nodes.set(peer.id, { ...peer, data: { ...peer.data, machineRecipe: {
            ...machineRecipe, inputs: { ...machineRecipe.inputs, [key]: (machineRecipe.inputs[key] ?? 0) - count },
          } } });
        }
      });
      return { ...next, inputs: next.inputs.slice(0, automatic.inputs.length) };
    },
  };
}

export function hatchEnergyView(topology: HatchTopology, id: string) {
  const row = topology.rows.get(id);
  if (!row) return;
  const own = topology.byMachine.get(id) ?? [];
  const privateHatches = own.filter(({ kind, members }) => kind === "energy" && members.length === 1);
  const shared = new Map<string, SpatialHatch>();
  for (const member of row.members)
    for (const hatch of topology.byMachine.get(member.id) ?? [])
      if (hatch.kind === "energy" && hatch.members.length > 1) shared.set(hatch.key, hatch);
  const byId = new Map(row.members.map((member) => [member.id, member]));
  const amounts = allocateHatchEnergy(topology, row.members, (member) => byId.get(member));
  const common: { key: string; item: string; cap: number; stored: number; using: string[] }[] = [];
  for (const hatch of shared.values()) {
    const members = row.members.filter((member) => hatch.members.some(({ id }) => id === member.id));
    const last = members.at(-1)!;
    const cap = hatchEnergyCapacity(hatch);
    const stored = amounts.get(hatch.key)?.total ?? 0;
    if (last.id !== id) continue;
    if (hatch.energyPort) common.push({ key: hatch.energyPort, item: hatch.item, cap, stored,
      using: members.map(({ data }) => data.title) });
  }
  return {
    privateHatches,
    privateCapacity: privateHatches.reduce((sum, hatch) => sum + hatchEnergyCapacity(hatch), 0),
    privateStored: privateHatches.reduce((sum, hatch) => sum + (amounts.get(hatch.key)?.owners.get(id) ?? 0), 0),
    common,
  };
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
    if (side === "inputs" && port.key.startsWith(ENERGY_HATCH_PORT_PREFIX)) {
      const hatch = topology.byMachine.get(id)?.find((hatch) => hatch.energyPort === port.key);
      return (hatch?.members ?? []).flatMap((member) =>
        removing.has(member.id) || !readPort(byId.get(member.id), handle) ? [] : [{ id: member.id, handle }]);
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

export function sharedPowerLimits(topology: HatchTopology, nodes: IndexedNodes) {
  const used = new Map<string, number>();
  return (id: string, voltage: number, port?: string) => {
    const row = topology.rows.get(id);
    const scoped = port?.startsWith(ENERGY_HATCH_PORT_PREFIX);
    const hatches = orderedEnergyHatches(topology, id);
    if (!row || !hatches.length) {
      const node = nodes.get(id);
      const entry = scoped && node?.type === "machine"
        ? installedEnergyPorts(node.data.machineItemId, node.data.spatialBuild).find(({ key }) => key === port) : undefined;
      if (!entry) return;
      const rate = voltage === VOLTAGES[energyHatchTier(entry.item) ?? 0]
        ? Math.max(0, 2 - (used.get(entry.key) ?? 0)) * voltage : 0;
      return { rate, room: rate, record(amount: number) { used.set(entry.key, (used.get(entry.key) ?? 0) + amount / voltage); } };
    }
    if (!scoped && !hatches.some(({ members }) => members.length > 1)) return;
    const amounts = allocateHatchEnergy(topology, row.members, (member) => nodes.get(member));
    const accounts: { key: string; budget: number }[] = [];
    for (const hatch of hatches) {
      if (scoped && (hatch.energyPort !== port || voltage !== VOLTAGES[energyHatchTier(hatch.item) ?? 0])) continue;
      const room = Math.max(0, hatchEnergyCapacity(hatch) - (amounts.get(hatch.key)?.total ?? 0));
      if (!room) continue;
      const budget = Math.min(room, Math.max(0, 2 - (used.get(hatch.key) ?? 0)) * voltage);
      accounts.push({ key: hatch.key, budget });
    }
    const budget = accounts.reduce((sum, entry) => sum + entry.budget, 0);
    return {
      rate: budget,
      room: budget,
      record(amount: number) {
        for (const entry of accounts) {
          if (amount <= 0) break;
          const accepted = Math.min(amount, entry.budget);
          used.set(entry.key, (used.get(entry.key) ?? 0) + accepted / voltage);
          amount -= accepted;
        }
      },
    };
  };
}


function moveStockToSurvivors(
  side: "inputs" | "outputs", resource: IndexedResource, count: number,
  role: HatchKind, peers: readonly string[], topology: HatchTopology, updated: IndexedNodes,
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
        data = { ...data, automatic: depositAutomatic(automatic, resource, moved, peer.data.uniqueItemInputs) };
        count -= moved;
      } else {
        const key = automaticOutputKey(resource);
        const old = automatic.outputs[key]?.count ?? 0;
        const used = Object.values(automatic.outputs).filter(({ count, resource: entry }) =>
          count > 0 && entry.kind === resource.kind).length;
        const maxSlots = (topology.byMachine.get(peerId) ?? []).filter((hatch) => hatch.kind === role)
          .reduce((sum, hatch) => sum + slotCount(hatch), 0);
        if (!old && used >= maxSlots) continue;
        const moved = Math.min(count, (resource.kind === "item" ? 64 : 64_000) - old);
        if (moved <= 0) continue;
        data = { ...data, automatic: { ...automatic, outputs: { ...automatic.outputs, [key]: { resource, count: old + moved } } } };
        count -= moved;
      }
    } else if (machineRecipe) {
      for (const slot of machinePorts(machineRecipe.recipe[side])) {
        const current = data.machineRecipe!;
        if (slot.kind !== resource.kind || (side === "inputs" ? !matches(slot, { ...resource, amount: 1 })
          : slot.id !== resource.id || slot.nbt !== resource.nbt)) continue;
        const key = machineSlotKey(slot);
        const old = current[side][key] ?? 0;
        const actual = current.inputItems?.[key] ?? slot;
        if (side === "inputs" && old && (resource.id !== actual.id || resource.nbt !== actual.nbt)) continue;
        const limit = side === "inputs" ? machineInputCapacity(slot, peer.data.liquidAirHatch) : machineOutputCapacity(current, slot);
        const moved = Math.min(count, Math.max(0, limit - old));
        if (!moved) continue;
        count -= moved;
        data = { ...data, machineRecipe: {
          ...current, [side]: { ...current[side], [key]: old + moved },
          ...(side === "inputs" && resource.kind === "item" ? { inputItems: { ...current.inputItems, [key]: resource } } : {}),
        } };
        if (!count) break;
      }
    }
    if (data !== peer.data) updated.set(peerId, { ...peer, data });
    if (!count) break;
  }
  return count;
}

type DismantleAllocation = { role: HatchKind; peers: string[]; count: number };

function dismantleAllocations(topology: HatchTopology, nodes: IndexedNodes, removing: ReadonlySet<string>) {
  const allocations = new Map<string, DismantleAllocation[]>();
  let blocked = false;
  for (const group of topology.groups) {
    if (!group.some(({ id }) => removing.has(id))) continue;
    for (const side of ["inputs", "outputs"] as const) {
      for (const material of ["item", "fluid"] as const) {
        const role = materialHatchKind(side, material)!;
        const place = placement(topology, role, material === "item" ? 64 : 64_000);
        for (const member of group) {
          const node = nodes.get(member.id);
          if (node?.type !== "machine") continue;
          const entries = side === "inputs" ? inputEntries(node) : outputEntries(node);
          for (const entry of entries) {
            if (entry.stack.resource.kind !== material) continue;
            const key = JSON.stringify([node.id, side, "index" in entry ? entry.index ?? entry.key : entry.key]);
            const unplaced = place(node.id, entry.stack, (hatch, count) => {
              if (!removing.has(node.id)) return;
              const peers = hatch.members.filter(({ id }) => !removing.has(id)).map(({ id }) => id);
              if (!peers.length) return;
              const shares = allocations.get(key) ?? [];
              shares.push({ role, peers, count });
              allocations.set(key, shares);
            });
            if (unplaced > 0 && material === "fluid" && removing.has(node.id) &&
                [...sharedHatchPeers(topology, node.id, role)].some((id) => !removing.has(id))) blocked = true;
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
        const left = moveStockToSurvivors(side, stack.resource, share.count, share.role, share.peers, topology, updated);
        if (left > 0 && stack.resource.kind === "fluid") blocked = true;
        count -= share.count - left;
      }
      return count;
    }

    let state = node.data.machineRecipe;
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
    } else if (state) {
      for (const side of ["inputs", "outputs"] as const) {
        for (const slot of machinePorts(state.recipe[side])) {
          const key = machineSlotKey(slot);
          const before = state[side][key] ?? 0;
          const resource = side === "inputs" ? state.inputItems?.[key] ?? slot : slot;
          const count = move(side, key, { resource, count: before });
          if (count !== before) state = { ...state, [side]: { ...state[side], [key]: count } };
        }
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
    if (state !== node.data.machineRecipe || automatic !== node.data.automatic || energy && remaining !== energy.stored)
      updated.set(id, { ...node, data: { ...node.data, machineRecipe: state, automatic,
        energy: energy ? { ...energy, stored: remaining } : undefined } });
  }
  return { nodes: nodes.map((node) => updated.get(node.id)!), blocked };
}
