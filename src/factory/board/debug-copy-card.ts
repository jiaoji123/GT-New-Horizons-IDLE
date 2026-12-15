import type { BoardNode } from "./node-types";
import type { Wire } from "../wires/model";
import { detachFluid } from "../resource-cards/oil/bound-fluid";

export function debugCopyCard(source: BoardNode, nodes: readonly BoardNode[], edges: readonly Wire[],
  position: BoardNode["position"]) {
  const originals = [source];
  const boards = new Map<string, string>();
  const ids = new Map([[source.id, crypto.randomUUID()]]);
  for (const node of originals) {
    if (node.type !== "pack" || boards.has(node.data.pack.boardId)) continue;
    const board = node.data.pack.boardId;
    boards.set(board, crypto.randomUUID());
    for (const child of nodes) {
      if (child.board !== board || ids.has(child.id)) continue;
      ids.set(child.id, crypto.randomUUID());
      originals.push(child);
    }
  }
  if (nodes.length + originals.length > 2000) return;
  const copies = originals.map(original => {
    const node = structuredClone(original);
    node.id = ids.get(original.id)!;
    node.selected = original === source;
    node.dragging = false;
    if (original === source) node.position = position;
    else if (node.board) node.board = boards.get(node.board) ?? node.board;
    if (node.groupId) node.groupId = ids.get(node.groupId) ?? (original === source ? node.groupId : undefined);
    if (node.type === "machine") {
      node.data.stationAccess = undefined;
      node.data.timeVialBoost = undefined;
    }
    if (node.type === "machine" && node.data.spatialBuild?.group) {
      const { group, column, pose, ...structure } = node.data.spatialBuild;
      node.data.spatialBuild = node.data.sharedStructureError ? {
        ...structure, group: node.id, pose: { offset: [0, 0, 0], turns: pose?.turns ?? [0, 0, 0] },
      } : structure;
      node.data.hatchContents = undefined;
      if (node.data.energy) node.data.energy.hatchStored = undefined;
    }
    if (node.type === "plant" && node.data.industrialFarm?.structure?.group) {
      const { group, column, pose, ...structure } = node.data.industrialFarm.structure;
      node.data.industrialFarm.structure = structure;
    }
    if (node.type === "vein" && node.data.vein.binding) {
      node.data.vein.detachedOres = node.data.vein.binding.ores;
      node.data.vein.binding = undefined;
    }
    if (node.type === "oil" && node.data.oil.field) node.data.oil = detachFluid(node.data.oil);
    if (node.type === "annotation") {
      node.data.annotation.id = node.id;
      node.data.annotation.position = { ...node.position };
    }
    if (node.type === "ae") node.data.ae.orders = undefined;
    if (node.type === "pack") {
      const pack = node.data.pack;
      pack.boardId = boards.get(pack.boardId)!;
      pack.parentBoard = boards.get(pack.parentBoard) ?? pack.parentBoard;
      pack.parkedWires = pack.parkedWires?.flatMap(wire => {
        const source = ids.get(wire.source), target = ids.get(wire.target);
        return source && target ? [{ ...wire, id: crypto.randomUUID(), source, target,
          board: wire.board ? boards.get(wire.board) ?? wire.board : undefined,
        }] : [];
      });
      pack.wires = pack.wires.flatMap(wire => {
        const innerNodeId = ids.get(wire.innerNodeId), outerNodeId = ids.get(wire.outerNodeId);
        return innerNodeId && outerNodeId ? [{ ...wire, innerNodeId, outerNodeId }] : [];
      });
    }
    return node;
  });
  const internalEdges = edges.flatMap(edge => {
    const from = ids.get(edge.source), to = ids.get(edge.target);
    const board = edge.board && boards.get(edge.board);
    if (!from || !to || !board) return [];
    const copy = structuredClone(edge);
    copy.id = crypto.randomUUID();
    copy.source = from;
    copy.target = to;
    copy.board = board;
    copy.selected = false;
    if (copy.data?.sourceRecipe === `energy:${edge.source}`) copy.data.sourceRecipe = `energy:${from}`;
    if (copy.data?.targetRecipe === `energy:${edge.target}`) copy.data.targetRecipe = `energy:${to}`;
    return [copy];
  });
  if (edges.length + internalEdges.length > 10000) return;
  return { nodes: copies, edges: internalEdges };
}
