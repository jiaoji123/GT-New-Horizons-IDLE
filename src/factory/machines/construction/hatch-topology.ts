import type { BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import { hatchKind, MATERIAL_HATCH_PORT_PREFIX, type HatchKind } from "./shared-hatches";
import { spatialPosition, structureCells, type SpatialBuild } from "./spatial";

export type SpatialHatch = {
  key: string;
  kind: HatchKind;
  item: string;
  copies?: number;
  energyPort?: string;
  materialPort?: string;
  members: { id: string; cell: string; layer: number }[];
};
export type HatchTopology = {
  byMachine: ReadonlyMap<string, readonly SpatialHatch[]>;
  groups: readonly (readonly MachineNode[])[];
  rows: ReadonlyMap<string, { root: string; index: number; members: readonly MachineNode[] }>;
};
const empty: HatchTopology = { byMachine: new Map(), groups: [], rows: new Map() };
const locations = new WeakMap<SpatialBuild, Map<string | undefined, Array<{
  position: ReturnType<typeof spatialPosition>; cell: string; layer: number; item: string; kind: HatchKind;
}>>>();

function installedHatches(itemId: string | undefined, state: SpatialBuild) {
  let variants = locations.get(state);
  if (!variants) locations.set(state, variants = new Map());
  let cached = variants.get(itemId);
  if (!cached) {
    cached = structureCells(itemId, state).flatMap((cell) => {
      const item = state.cells[cell.key];
      const kind = item && hatchKind(item);
      return kind ? [{ position: spatialPosition(cell, state), cell: cell.key, layer: cell.y + 1, item, kind }] : [];
    });
    variants.set(itemId, cached);
  }
  return cached;
}

export const ENERGY_HATCH_PORT_PREFIX = "special:energy-hatch:";
function energyHatchPort(group: string, position: ReturnType<typeof spatialPosition>, item: string) {
  return ENERGY_HATCH_PORT_PREFIX + JSON.stringify([group, position, item]);
}

export { MATERIAL_HATCH_PORT_PREFIX };
function materialHatchPort(group: string, position: ReturnType<typeof spatialPosition>, item: string) {
  return MATERIAL_HATCH_PORT_PREFIX + JSON.stringify([group, position, item]);
}

function hatchInstances(itemId: string | undefined, state: SpatialBuild, owner?: string, copies = 1) {
  const group = state.group!;
  return installedHatches(itemId, state).flatMap(hatch => {
    const shared = { ...hatch, group, copies: 1 };
    return copies > 1 && owner
      ? [shared, { ...hatch, group: JSON.stringify([group, owner, "stack"]), copies: copies - 1 }]
      : [shared];
  });
}

const materialPorts = new WeakMap<SpatialBuild, Map<string | undefined, { key: string; kind: HatchKind }[]>>();
const energyPorts = new WeakMap<SpatialBuild, Map<string | undefined, { key: string; item: string; copies: number }[]>>();

export function installedMaterialPorts(itemId?: string, state?: SpatialBuild, owner?: string, copies = 1) {
  if (!state?.group) return [];
  const cacheKey = copies > 1 ? JSON.stringify([itemId, owner, copies]) : itemId;
  let variants = materialPorts.get(state);
  if (!variants) materialPorts.set(state, variants = new Map());
  let ports = variants.get(cacheKey);
  if (!ports) {
    ports = hatchInstances(itemId, state, owner, copies).flatMap(({ kind, position, item, group }) =>
      kind !== "energy" ? [{ key: materialHatchPort(group, position, item), kind }] : []);
    variants.set(cacheKey, ports);
  }
  return ports;
}

export function installedEnergyPorts(itemId?: string, state?: SpatialBuild, owner?: string, copies = 1) {
  if (!state?.group) return [];
  const cacheKey = copies > 1 ? JSON.stringify([itemId, owner, copies]) : itemId;
  let variants = energyPorts.get(state);
  if (!variants) energyPorts.set(state, variants = new Map());
  let ports = variants.get(cacheKey);
  if (!ports) {
    ports = hatchInstances(itemId, state, owner, copies).flatMap(({ kind, position, item, group, copies: count }) =>
      kind === "energy" ? [{ key: energyHatchPort(group, position, item), item, copies: count }] : []);
    variants.set(cacheKey, ports);
  }
  return ports;
}

const ENERGY_GROUP_PREFIX = "special:energy-group:";
export function groupedEnergyPort(ports: string[]) {
  const sorted = [...ports].sort();
  return sorted.length === 1 ? sorted[0] : ENERGY_GROUP_PREFIX + JSON.stringify(sorted);
}
export function energyPortMembers(key?: string): string[] | undefined {
  if (key?.startsWith(ENERGY_HATCH_PORT_PREFIX)) return [key];
  if (!key?.startsWith(ENERGY_GROUP_PREFIX)) return;
  try {
    const ports: unknown = JSON.parse(key.slice(ENERGY_GROUP_PREFIX.length));
    if (Array.isArray(ports) && ports.length > 1 && new Set(ports).size === ports.length &&
        ports.every((entry) => typeof entry === "string" && entry.startsWith(ENERGY_HATCH_PORT_PREFIX))) return ports;
  } catch { return; }
}

function eligibleMachines(nodes: readonly BoardNode[]) {
  return nodes.filter((node): node is MachineNode => node.type === "machine" &&
    !!node.data.spatialBuild?.group && !node.data.pendingConstruction && !node.data.awaitingDevice);
}

function buildHatchStructure(machines: readonly MachineNode[]) {
  const hatches = new Map<string, SpatialHatch>();
  const order = new Map(machines.map(({ id }, index) => [id, index]));
  const byMachine = new Map<string, SpatialHatch[]>();

  for (const node of machines) {
    const state = node.data.spatialBuild!;
    for (const { position, cell, layer, item, kind, group, copies } of hatchInstances(node.data.machineItemId, state, node.id, node.data.aePatterns?.copies)) {
      // Item identity is part of the key so an incompatible legacy overlap cannot become a shared port.
      const key = JSON.stringify([node.board ?? "main", group, position, item]);
      let hatch = hatches.get(key);
      if (!hatch) {
        hatch = { key, kind, item, copies, members: [],
          energyPort: kind === "energy" ? energyHatchPort(group, position, item) : undefined,
          materialPort: kind !== "energy" ? materialHatchPort(group, position, item) : undefined };
        hatches.set(key, hatch);
      }
      hatch.members.push({ id: node.id, cell, layer });
      const own = byMachine.get(node.id) ?? [];
      own.push(hatch);
      byMachine.set(node.id, own);
    }
  }
  const visited = new Set<string>();
  const groups: string[][] = [];
  for (const [id, hatches] of byMachine) {
    if (visited.has(id) || !hatches.some(({ members }) => members.length > 1)) continue;
    const queue = [id];
    visited.add(id);
    for (let cursor = 0; cursor < queue.length; cursor++) {
      for (const { members } of byMachine.get(queue[cursor]) ?? [])
        for (const member of members) {
          if (visited.has(member.id)) continue;
          visited.add(member.id);
          queue.push(member.id);
        }
    }
    groups.push(queue.sort((a, b) => order.get(a)! - order.get(b)!));
  }

  return { groups, byMachine };
}

function hydrateHatches(structure: ReturnType<typeof buildHatchStructure>, machines: readonly MachineNode[]): HatchTopology {
  if (!machines.length) return empty;
  const byId = new Map(machines.map((node) => [node.id, node]));
  const groups = structure.groups.map((ids) => ids.map((id) => byId.get(id)!));
  const byMachine = structure.byMachine;
  const rows = new Map<string, { root: string; index: number; members: readonly MachineNode[] }>();
  for (const members of groups) members.forEach((member, index) => {
    rows.set(member.id, { root: members[0].id, index, members });
  });
  return { groups, byMachine, rows };
}


export function createHatchTopologyCache(): typeof hatchTopology {
  let previous: MachineNode[] = [];
  let structure = buildHatchStructure(previous);
  let result = empty;
  return (nodes) => {
    const machines = eligibleMachines(nodes);
    const sameStructure = machines.length === previous.length && machines.every((node, i) => {
      const old = previous[i];
      return node.id === old.id && node.board === old.board &&
        node.data.machineItemId === old.data.machineItemId && node.data.spatialBuild === old.data.spatialBuild &&
        node.data.aePatterns?.copies === old.data.aePatterns?.copies;
    });
    if (sameStructure && machines.every((node, i) => node === previous[i])) return result;
    if (!sameStructure) structure = buildHatchStructure(machines);
    previous = machines;
    result = hydrateHatches(structure, machines);
    return result;
  };
}

export function hatchTopology(nodes: readonly BoardNode[]): HatchTopology {
  const machines = eligibleMachines(nodes);
  return hydrateHatches(buildHatchStructure(machines), machines);
}

export function ownsMaterialInput(topology: HatchTopology, id: string, kind: string) {
  const role = kind === "item" ? "itemInput" : kind === "fluid" ? "fluidInput" : undefined;
  if (!role || !topology.rows.has(id)) return true;
  const hatches = (topology.byMachine.get(id) ?? []).filter((hatch) => hatch.kind === role);
  return !hatches.length || hatches.some((hatch) => hatch.members[0]?.id === id);
}
