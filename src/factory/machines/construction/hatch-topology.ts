import type { BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import { hatchKind, type HatchKind } from "./shared-hatches";
import { spatialPosition, structureCells, type SpatialBuild } from "./spatial";

export type SpatialHatch = {
  key: string;
  kind: HatchKind;
  item: string;
  members: { id: string; cell: string; layer: number }[];
};
export type HatchTopology = {
  byMachine: ReadonlyMap<string, readonly SpatialHatch[]>;
  groups: readonly (readonly MachineNode[])[];
  rows: ReadonlyMap<string, { root: string; index: number; members: readonly MachineNode[] }>;
};
const empty: HatchTopology = { byMachine: new Map(), groups: [], rows: new Map() };
const locations = new WeakMap<SpatialBuild, Array<{
  position: ReturnType<typeof spatialPosition>; cell: string; layer: number; item: string; kind: HatchKind;
}>>();

function installedHatches(node: MachineNode, state: SpatialBuild) {
  let cached = locations.get(state);
  if (!cached) {
    cached = structureCells(node.data.machineItemId, state).flatMap((cell) => {
      const item = state.cells[cell.key];
      const kind = item && hatchKind(item);
      return kind ? [{ position: spatialPosition(cell, state), cell: cell.key, layer: cell.y + 1, item, kind }] : [];
    });
    locations.set(state, cached);
  }
  return cached;
}

export function hatchTopology(nodes: readonly BoardNode[]): HatchTopology {
  const machines = nodes.filter((node): node is MachineNode => node.type === "machine" &&
    !!node.data.spatialBuild?.group && !node.data.pendingConstruction && !node.data.awaitingDevice);
  if (machines.length < 2) return empty;
  const hatches = new Map<string, SpatialHatch>();
  const byId = new Map(machines.map((node) => [node.id, node]));
  const order = new Map(machines.map(({ id }, index) => [id, index]));
  const byMachine = new Map<string, SpatialHatch[]>();

  for (const node of machines) {
    const state = node.data.spatialBuild!;
    for (const { position, cell, layer, item, kind } of installedHatches(node, state)) {
      // Item identity is part of the key so an incompatible legacy overlap cannot become a shared port.
      const key = JSON.stringify([node.board ?? "main", state.group, position, item]);
      let hatch = hatches.get(key);
      if (!hatch) {
        hatch = { key, kind, item, members: [] };
        hatches.set(key, hatch);
      }
      hatch.members.push({ id: node.id, cell, layer });
      const own = byMachine.get(node.id) ?? [];
      own.push(hatch);
      byMachine.set(node.id, own);
    }
  }
  const visited = new Set<string>();
  const groups: MachineNode[][] = [];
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
    groups.push(queue.sort((a, b) => order.get(a)! - order.get(b)!).map((member) => byId.get(member)!));
  }
  if (!groups.length) return empty;
  const rows = new Map<string, { root: string; index: number; members: readonly MachineNode[] }>();
  for (const members of groups) members.forEach((member, index) => {
    rows.set(member.id, { root: members[0].id, index, members });
  });
  return { groups, byMachine, rows };
}
