import type { AutomaticMachine } from "../automatic";
import type { Stack } from "../../../inventory/model";
import { carryRuleStructure } from "../../energy/machine-rules";
import type { BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import { machineOutputCapacity, machinePorts, machineSlotKey, type MachineRecipeState } from "../machine-recipes";
import { machineInputCapacity } from "../liquid-air-hatch";
import { matches, readPort, wireStillFits, type Wire } from "../../wires/model";
import { productionEnergy, energyHatchTier } from "../../energy/production-power";
import { energyCapacity, type EnergyState } from "../../energy/model";
import type { IndexedResource } from "../../../items/types";
import { hatchTopology, type HatchTopology, type SpatialHatch } from "./hatch-topology";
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

export function sharedEnergyDraw(node: MachineNode, base: EnergyState, topology: HatchTopology, nodes: IndexedNodes) {
  const donors = [...sharedHatchPeers(topology, node.id, "energy")].flatMap((id) => {
    const peer = nodes.get(id);
    if (peer?.type !== "machine") return [];
    const energy = productionEnergy(peer.data);
    const privateCapacity = (topology.byMachine.get(id) ?? []).filter(({ kind, members }) => kind === "energy" && members.length === 1)
      .reduce((sum, hatch) => sum + energyCapacity({ tier: energyHatchTier(hatch.item) ?? 0, stored: 0 }), 0);
    return [{ id, energy, share: Math.max(0, energy.stored - privateCapacity) }];
  });
  const borrowed = donors.reduce((sum, donor) => sum + donor.share, 0);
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
        const taken = Math.min(spent, donor.share);
        if (taken <= 0) continue;
        nodes.set(peer.id, { ...peer, data: { ...peer.data, energy: { ...donor.energy, stored: donor.energy.stored - taken } } });
        spent -= taken;
      }
      return remaining === base ? base : { ...remaining, stored: base.stored - local };
    },
  };
}

/** Borrow only eligible stock and debit its real owner only when the recipe consumes it. */
export function sharedRecipeInputs(node: MachineNode, runtime: MachineRecipeState | undefined, topology: HatchTopology, nodes: IndexedNodes) {
  if (!runtime || runtime.processing) return { runtime, settle: (next: MachineRecipeState | undefined) => next };
  const inputs = { ...runtime.inputs };
  const inputItems = { ...runtime.inputItems };
  const taken = new Map<string, Array<{ owner: string; key: string; amount: number; index?: number }>>();
  const reserved = new Map<string, Map<string, number>>();
  for (const ingredient of machinePorts(runtime.recipe.inputs)) {
    const kind = materialHatchKind("inputs", ingredient.kind);
    if (!kind) continue;
    const key = machineSlotKey(ingredient);
    const local = runtime.inputs[key] ?? 0;
    let room = machineInputCapacity(ingredient, node.data.liquidAirHatch) - local;
    const actual = inputItems[key];
    for (const id of sharedHatchPeers(topology, node.id, kind)) {
      if (room <= 0) continue;
      const peer = nodes.get(id);
      if (peer?.type !== "machine") continue;
      const peerRecipe = peer.data.machineRecipe;
      const committed = reserved.get(id) ?? new Map<string, number>();
      reserved.set(id, committed);
      const privateSlots = (topology.byMachine.get(id) ?? []).filter((hatch) => hatch.kind === kind && hatch.members.length === 1)
        .reduce((sum, hatch) => sum + slotCount(hatch), 0);
      let indexInKind = 0;
      const matching = peer.data.automatic ? peer.data.automatic.inputs.flatMap((slot, index) =>
        slot.kind === ingredient.kind && !slot.overflow && indexInKind++ >= privateSlots && slot.stack
          ? [{ resource: slot.stack.resource, count: slot.stack.count, peerKey: String(index), index }] : [])
        : peerRecipe ? machinePorts(peerRecipe.recipe.inputs).filter((slot) => slot.kind === ingredient.kind)
          .slice(privateSlots).map((slot) => {
            const peerKey = machineSlotKey(slot);
            return { peerKey, resource: peerRecipe.inputItems?.[peerKey] ?? slot, count: peerRecipe.inputs[peerKey] ?? 0, index: undefined };
          }) : [];
      for (const { resource, count, peerKey, index } of matching) {
        if (room <= 0) break;
        if (!matches(ingredient, { ...resource, amount: 1 }) ||
            (actual && (actual.id !== resource.id || actual.nbt !== resource.nbt)) ||
            (inputItems[key] && (inputItems[key].id !== resource.id || inputItems[key].nbt !== resource.nbt))) continue;
        const amount = Math.min(room, count - (committed.get(peerKey) ?? 0));
        if (amount <= 0) continue;
        const entries = taken.get(key) ?? [];
        entries.push({ owner: id, key: peerKey, amount, index });
        taken.set(key, entries);
        committed.set(peerKey, (committed.get(peerKey) ?? 0) + amount);
        inputs[key] = (inputs[key] ?? 0) + amount;
        if (ingredient.kind === "item") inputItems[key] = resource;
        room -= amount;
      }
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
  return (owner: string, content: Content) => {
    let count = content.count;
    const hatches = (topology.byMachine.get(owner) ?? []).filter((hatch) => hatch.kind === kind);
    const preferred = [...hatches].sort((a, b) => a.members.length - b.members.length);
    for (const hatch of preferred) {
      const slots = occupancy.get(hatch.key) ?? Array.from({ length: slotCount(hatch) }, () => ({ count: 0 }));
      occupancy.set(hatch.key, slots);
      count = fitSlots(slots, { ...content, count }, capacity);
      if (!count) break;
    }
    return count;
  };
}

function machineInputStocks(data: MachineNode["data"]): Content[] {
  if (data.automatic) return data.automatic.inputs.flatMap(({ stack }) => stack ? [stack] : []);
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
      const all = current.data.automatic
        ? Object.values(current.data.automatic.outputs)
        : current.data.machineRecipe ? machinePorts(current.data.machineRecipe.recipe.outputs).map((resource) =>
          ({ resource, count: current.data.machineRecipe!.outputs[machineSlotKey(resource)] ?? 0 })) : [];
      for (const content of all)
        if (content.count > 0 && content.resource.kind === material && place(member.id, content) > 0) return false;
    }
    for (const resource of machinePorts(batch.recipe.outputs))
      if (resource.kind === material && resource.amount <= machineOutputCapacity(batch, resource) &&
          place(id, { resource, count: resource.amount * (batch.processing?.batches ?? 1) }) > 0) return false;
  }
  return true;
}

type AutoDonor = { owner: string; stack: Stack; index?: number; key?: string };
export function sharedAutomaticInputs(node: MachineNode, topology: HatchTopology, nodes: IndexedNodes) {
  const automatic = node.data.automatic!;
  const borrowed: AutoDonor[] = [];
  for (const kind of ["itemInput", "fluidInput"] as const) {
    const material = kind === "itemInput" ? "item" : "fluid";
    for (const owner of sharedHatchPeers(topology, node.id, kind)) {
      const peer = nodes.get(owner);
      if (peer?.type !== "machine") continue;
      const privateSlots = (topology.byMachine.get(owner) ?? []).filter(({ kind: role, members }) =>
        role === kind && members.length === 1).reduce((sum, hatch) => sum + slotCount(hatch), 0);
      if (peer.data.automatic) {
        let slotIndex = 0;
        peer.data.automatic.inputs.forEach((slot, index) => {
          if (slot.kind !== material || slot.overflow || slotIndex++ < privateSlots || !slot.stack) return;
          borrowed.push({ owner, stack: slot.stack, index });
        });
      } else {
        const state = peer.data.machineRecipe;
        if (!state) continue;
        const inputs = machinePorts(state.recipe.inputs).filter((resource) => resource.kind === material);
        for (const resource of inputs.slice(privateSlots)) {
          const key = machineSlotKey(resource);
          const count = state.inputs[key] ?? 0;
          if (count > 0) borrowed.push({ owner, key, stack: { count, resource: state.inputItems?.[key] ?? resource } });
        }
      }
    }
  }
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
  const commonByMembers = new Map<string, { key: string; item: string; cap: number; stored: number; using: string[] }>();
  for (const hatch of shared.values()) {
    const members = row.members.filter((member) => hatch.members.some(({ id }) => id === member.id));
    const last = members.at(-1)!;
    const cap = energyCapacity({ tier: energyHatchTier(hatch.item) ?? 0, stored: 0 });
    // An old machine can still hold an attributed share. Count each controller's energy only once.
    const stored = members.reduce((sum, member) => {
      const privateCapacity = (topology.byMachine.get(member.id) ?? []).filter(
        ({ kind, members }) => kind === "energy" && members.length === 1)
        .reduce((total, hatch) => total + energyCapacity({ tier: energyHatchTier(hatch.item) ?? 0, stored: 0 }), 0);
      const sharedCount = (topology.byMachine.get(member.id) ?? []).filter(
        ({ kind, members }) => kind === "energy" && members.length > 1).length;
      return sum + Math.max(0, productionEnergy(member.data).stored - privateCapacity) / Math.max(1, sharedCount);
    }, 0);
    if (last.id !== id) continue;
    const key = JSON.stringify([hatch.item, members.map((member) => member.id)]);
    const entry = commonByMembers.get(key);
    if (entry) {
      entry.cap += cap;
      entry.stored += stored;
    } else commonByMembers.set(key, { key, item: hatch.item, cap, stored, using: members.map(({ data }) => data.title) });
  }
  return {
    privateHatches,
    privateCapacity: privateHatches.reduce((sum, hatch) =>
      sum + energyCapacity({ tier: energyHatchTier(hatch.item) ?? 0, stored: 0 }), 0),
    common: [...commonByMembers.values()],
  };
}


export function preserveSharedHatchWires(nodes: readonly BoardNode[], edges: Wire[], removing: ReadonlySet<string>,
  explicit: ReadonlySet<string>) {
  const topology = hatchTopology(nodes);
  if (!topology.groups.length) return new Map<string, Wire>();
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const moved = new Map<string, Wire>();
  for (const edge of edges) {
    if (!edge.data || explicit.has(edge.id) || (!removing.has(edge.source) && !removing.has(edge.target))) continue;
    function endpoint(id: string, handle: string | null | undefined, side: "inputs" | "outputs") {
      if (!removing.has(id)) return id;
      const port = readPort(byId.get(id), handle);
      if (!port) return;
      const kind = port.resource.kind === "power" && side === "inputs" ? "energy" : materialHatchKind(side, port.resource.kind);
      if (!kind || independentHatchCount(topology, id, kind)) return;
      return [...sharedHatchPeers(topology, id, kind)].find((peer) => !removing.has(peer) && !!readPort(byId.get(peer), handle));
    }
    const source = endpoint(edge.source, edge.sourceHandle, "outputs");
    const target = endpoint(edge.target, edge.targetHandle, "inputs");
    if (!source || !target || source === target) continue;
    const a = readPort(byId.get(source), edge.sourceHandle);
    const b = readPort(byId.get(target), edge.targetHandle);
    if (!a) continue;
    const updated = { ...edge, source, target, data: {
      ...edge.data, sourceRecipe: a.recipe, targetRecipe: b?.recipe ?? edge.data.targetRecipe,
    } };
    if (wireStillFits(updated, (id) => byId.get(id))) moved.set(edge.id, updated);
  }
  return moved;
}

export function sharedPowerLimits(topology: HatchTopology, nodes: IndexedNodes) {
  const used = new Map<string, number>();
  return (id: string, voltage: number) => {
    if (independentHatchCount(topology, id, "energy")) return;
    const hatches = (topology.byMachine.get(id) ?? []).filter(({ kind, members }) => kind === "energy" && members.length > 1);
    if (!hatches.length) return;
    const peerIds = new Set(hatches.flatMap(({ members }) => members.map((member) => member.id)));
    const stored = [...peerIds].reduce((sum, key) => {
      const peer = nodes.get(key);
      return sum + (peer?.type === "machine" && !independentHatchCount(topology, key, "energy")
        ? productionEnergy(peer.data).stored : 0);
    }, 0);
    // Each physical hatch can accept at most two packets per tick, regardless of the number of controllers.
    const accounts = hatches.map((hatch) => ({
      key: hatch.key,
      amps: Math.max(0, 2 - (used.get(hatch.key) ?? 0)),
      capacity: energyCapacity({ tier: energyHatchTier(hatch.item) ?? 0, stored: 0 }),
    }));
    return {
      rate: accounts.reduce((sum, entry) => sum + entry.amps * voltage, 0),
      room: Math.max(0, accounts.reduce((sum, entry) => sum + entry.capacity, 0) - stored),
      record(amount: number) {
        let packets = amount / voltage;
        for (const entry of accounts) {
          const accepted = Math.min(packets, entry.amps);
          used.set(entry.key, (used.get(entry.key) ?? 0) + accepted);
          packets -= accepted;
          if (packets <= 0) break;
        }
      },
    };
  };
}


/** Keep reachable legacy buffers with surviving references before calculating a deletion refund. */
export function retainSharedMachineBuffers(nodes: readonly BoardNode[], removing: ReadonlySet<string>) {
  const topology = hatchTopology(nodes);
  if (!topology.groups.length) return nodes;
  const updated = new Map(nodes.map((node) => [node.id, node]));
  for (const id of removing) {
    const node = updated.get(id);
    if (node?.type !== "machine" || !topology.rows.has(id)) continue;
    let state = node.data.machineRecipe;
    if (state && !node.data.automatic) {
      for (const side of ["inputs", "outputs"] as const) {
        for (const slot of machinePorts(state.recipe[side])) {
          const kind = materialHatchKind(side, slot.kind);
          const key = machineSlotKey(slot);
          let count = state[side][key] ?? 0;
          if (!kind || count <= 0 || independentHatchCount(topology, id, kind)) continue;
          const resource = side === "inputs" ? state.inputItems?.[key] ?? slot : slot;
          for (const peerId of sharedHatchPeers(topology, id, kind)) {
            if (removing.has(peerId)) continue;
            const peer = updated.get(peerId);
            const next = peer?.type === "machine" && !peer.data.automatic ? peer.data.machineRecipe : undefined;
            if (!next || peer?.type !== "machine") continue;
            const target = machinePorts(next.recipe[side]).find((entry) => machineSlotKey(entry) === key);
            if (!target) continue;
            const old = next[side][key] ?? 0;
            const actual = next.inputItems?.[key] ?? target;
            if (side === "inputs" && old && (resource.id !== actual.id || resource.nbt !== actual.nbt)) continue;
            const limit = side === "inputs" ? machineInputCapacity(target, peer.data.liquidAirHatch) : machineOutputCapacity(next, target);
            const moved = Math.min(count, Math.max(0, limit - old));
            if (!moved) continue;
            count -= moved;
            updated.set(peer.id, { ...peer, data: { ...peer.data, machineRecipe: {
              ...next, [side]: { ...next[side], [key]: old + moved },
              ...(side === "inputs" && resource.kind === "item" ? { inputItems: { ...next.inputItems, [key]: resource } } : {}),
            } } });
            state = { ...state, [side]: { ...state[side], [key]: count } };
            if (!count) break;
          }
        }
      }
    }
    const energy = node.data.energy;
    let remaining = energy?.stored ?? 0;
    if (remaining && !independentHatchCount(topology, id, "energy")) {
      for (const peerId of sharedHatchPeers(topology, id, "energy")) {
        if (removing.has(peerId)) continue;
        const peer = updated.get(peerId);
        if (peer?.type !== "machine") continue;
        const target = productionEnergy(peer.data);
        const moved = Math.min(remaining, energyCapacity(target) - target.stored);
        if (moved <= 0) continue;
        updated.set(peerId, { ...peer, data: { ...peer.data, energy: { ...target, stored: target.stored + moved } } });
        remaining -= moved;
        if (!remaining) break;
      }
    }
    if (state !== node.data.machineRecipe || energy && remaining !== energy.stored)
      updated.set(id, { ...node, data: { ...node.data, machineRecipe: state,
        energy: energy ? { ...energy, stored: remaining } : undefined } });
  }
  return nodes.map((node) => updated.get(node.id)!);
}
