import type { BoardNode } from "../board/node-types";
import { aeTargetIds } from "../../ae/networks/factory-links";
import { ENERGY_SLOT } from "../energy/model";
import { nodePorts } from "../wires/snap";
import { portId, readPort, wireStillFits, type RateUnit, type Wire } from "../wires/model";
import { createPack, MAIN_BOARD, type PackWire } from "./pack-core";
import { packPowerSide } from "./factory-energy";
import { groupMembers } from "../board/groups/group-model";

const boardOf = (node: { board?: string }) => node.board ?? MAIN_BOARD;

function moveToBoard(node: BoardNode, board: string | undefined, selected: boolean): BoardNode {
  if (node.type === "pack")
    return { ...node, board, selected, data: { ...node.data, pack: { ...node.data.pack, parentBoard: board ?? MAIN_BOARD } } };
  return { ...node, board, selected };
}

/** The first inner port that carries this resource in this direction, for reattaching a pack's outer wire. */
const findInnerPort = (
  innerNodes: readonly BoardNode[],
  key: string,
  kind: string,
  side: "inputs" | "outputs",
) => {
  for (const node of innerNodes)
    for (const handle of nodePorts(node, side === "inputs" ? "input" : "output")) {
      const port = readPort(node, handle);
      if (!port || port.resource.id !== key || port.resource.kind !== kind) continue;
      if (port.side !== side) continue;
      return { nodeId: node.id, handleId: handle, recipe: port.recipe };
    }
  return undefined;
};

export function packBoard(nodes: BoardNode[], edges: Wire[], ids: readonly string[]) {
  const selection = groupMembers(nodes, ids);
  const selected = nodes.filter((node) => selection.has(node.id));
  if (selected.length !== selection.size) throw new Error("部分卡片已不存在");
  const activeBoard = selected.length ? boardOf(selected[0]) : MAIN_BOARD;
  if (selected.some((node) => boardOf(node) !== activeBoard)) throw new Error("请在同一画布选择卡片");
  const visibleNodes = nodes.filter((node) => boardOf(node) === activeBoard);
  const visibleEdges = edges.filter((edge) => boardOf(edge) === activeBoard);
  const boardField = () => activeBoard === MAIN_BOARD ? {} : { board: activeBoard };
  if (!selected.length) {
    throw new Error("请先选择要打包的卡片");
  }
  if (nodes.length >= 2000) throw new Error("画布卡片已达存档上限");
  const innerIds = new Set(selected.map((node) => node.id));
  const aeTargets = aeTargetIds(nodes);
  const liveIds = new Set(selected.filter((node) => aeTargets.has(node.id) || node.type === "power").map((node) => node.id));
  const crossing = visibleEdges.filter((edge) => {
    const sourceInside = innerIds.has(edge.source);
    return sourceInside !== innerIds.has(edge.target) &&
      !liveIds.has(sourceInside ? edge.source : edge.target);
  });
  const wires: PackWire[] = [];
  const originalEdges = new Map<PackWire, Wire>();
  for (const edge of crossing) {
    const innerIsTarget = innerIds.has(edge.target);
    const innerNodeId = innerIsTarget ? edge.target : edge.source,
      innerHandleId = (innerIsTarget ? edge.targetHandle : edge.sourceHandle)!,
      outerNodeId = innerIsTarget ? edge.source : edge.target,
      outerHandleId = (innerIsTarget ? edge.sourceHandle : edge.targetHandle)!;
    const port = readPort(
      visibleNodes.find((node) => node.id === innerNodeId),
      innerHandleId,
    );
    if (!port || !edge.data) {
      continue;
    }
    const saved: PackWire = {
      key: port.resource.id,
      kind: port.resource.kind as PackWire["kind"],
      direction: innerIsTarget ? "input" : "output",
      innerNodeId,
      innerHandleId,
      outerNodeId,
      outerHandleId,
      sourceRecipe: edge.data.sourceRecipe,
      targetRecipe: edge.data.targetRecipe,
      rate: edge.data.rate,
      unit: edge.data.unit,
      transport: edge.data.transport,
      paused: edge.data.paused,
      powerLimit: edge.data.powerLimit,
      filter: edge.data.filter,
      materialRateLimit: edge.data.materialRateLimit,
    };
    wires.push(saved);
    originalEdges.set(saved, edge);
  }
  const boardId = crypto.randomUUID(),
    packId = crypto.randomUUID(),
    innerEdges = visibleEdges.filter(
      (edge) => innerIds.has(edge.source) && innerIds.has(edge.target),
    ),
    created = createPack(
      boardId,
      activeBoard,
      selected,
      wires,
      innerEdges,
      aeTargets,
    );
  // Bridge ports the pack can represent and retain the remaining wires until unpacking.
  const matched = wires.filter((wire) =>
    wire.kind === "power"
      ? wire.direction === packPowerSide(created)
      : created.flows.some(
          (flow) =>
            flow.direction === wire.direction &&
            flow.resourceId === wire.key &&
            flow.resourceKind === wire.kind,
        ),
  );
  const bridged = new Set(matched.map(wire => originalEdges.get(wire)?.id));
  const parkedWires = crossing.filter(wire => !bridged.has(wire.id));
  const pack = { ...created, wires: matched, parkedWires: parkedWires.length ? parkedWires : undefined };
  const center = selected.reduce(
      (sum, node) => ({ x: sum.x + node.position.x, y: sum.y + node.position.y }),
      { x: 0, y: 0 },
    ),
    position = {
      x: Math.round(center.x / selected.length / 20) * 20,
      y: Math.round(center.y / selected.length / 20) * 20,
    };
  const packRecipe = `pack:${packId}`;
  const rewired: Wire[] = matched.map((wire) => {
    const outerSource = wire.direction === "input";
    const packHandle = portId(
      outerSource ? "input" : "output",
      wire.kind === "power" ? ENERGY_SLOT : wire.key,
    );
    return {
      id: crypto.randomUUID(),
      type: "resource",
      source: outerSource ? wire.outerNodeId : packId,
      target: outerSource ? packId : wire.outerNodeId,
      sourceHandle: outerSource ? wire.outerHandleId : packHandle,
      targetHandle: outerSource ? packHandle : wire.outerHandleId,
      data: {
        rate: wire.rate,
        transport: wire.transport,
        paused: wire.paused,
        powerLimit: wire.powerLimit,
        filter: wire.filter,
        materialRateLimit: wire.materialRateLimit,
        unit: wire.unit as RateUnit,
        sourceRecipe: outerSource ? wire.sourceRecipe : packRecipe,
        targetRecipe: outerSource ? packRecipe : wire.targetRecipe,
      },
      ...boardField(),
    } as Wire;
  });
  const nextNodes = [
    ...nodes.map((node) =>
      innerIds.has(node.id)
        ? moveToBoard({ ...node, groupId: node.groupId && innerIds.has(node.groupId) ? node.groupId : undefined,
          ...(node.type === "pack" ? { data: { ...node.data, pack: { ...node.data.pack, parentBoard: boardId } } } : {}),
        } as BoardNode, boardId, false)
        : { ...node, selected: false },
    ),
    {
      id: packId,
      type: "pack",
      position,
      selected: false,
      data: { title: pack.title, pack },
      ...boardField(),
    } as BoardNode,
  ];
  const nextEdges = [
    ...edges
      .filter((edge) => !crossing.some((item) => item.id === edge.id))
      .map((edge) =>
        innerIds.has(edge.source) && innerIds.has(edge.target)
          ? { ...edge, board: boardId }
          : edge,
      ),
    ...rewired,
  ];
  const message = parkedWires.length
      ? `已打包 ${selected.length} 张卡片，${parkedWires.length} 条边界连线将在拆包时恢复`
      : `已打包 ${selected.length} 张卡片`;
  return { nodes: nextNodes, edges: nextEdges, message };
}

export function unpackBoard(nodes: BoardNode[], edges: Wire[], packId: string) {
  const packNode = nodes.find((node) => node.id === packId && node.type === "pack");
  if (!packNode || packNode.type !== "pack") throw new Error("工厂已不存在");
  const pack = packNode.data.pack;
  const parentField = pack.parentBoard === MAIN_BOARD ? {} : { board: pack.parentBoard };
  const restoredExternal = new Set<string>();
  const restored: Wire[] = pack.wires.flatMap(
    (original) => {
      const current = edges.find((edge) => !restoredExternal.has(edge.id) && (
        original.direction === "input"
          ? edge.target === packId && edge.source === original.outerNodeId && edge.sourceHandle === original.outerHandleId &&
            edge.targetHandle === portId("input", original.kind === "power" ? ENERGY_SLOT : original.key)
          : edge.source === packId && edge.target === original.outerNodeId && edge.targetHandle === original.outerHandleId &&
            edge.sourceHandle === portId("output", original.kind === "power" ? ENERGY_SLOT : original.key)));
      // The saved mapping locates the original ports. The live wire owns the installed pipe.
      if (!current?.data) return [];
      restoredExternal.add(current.id);
      const wire = { ...original, rate: current.data.rate, unit: current.data.unit,
        transport: current.data.transport, paused: current.data.paused, powerLimit: current.data.powerLimit,
        filter: current.data.filter, materialRateLimit: current.data.materialRateLimit };
      return ({
        id: crypto.randomUUID(),
        type: "resource",
        source: wire.direction === "input" ? wire.outerNodeId : wire.innerNodeId,
        target: wire.direction === "input" ? wire.innerNodeId : wire.outerNodeId,
        sourceHandle:
          wire.direction === "input" ? wire.outerHandleId : wire.innerHandleId,
        targetHandle:
          wire.direction === "input" ? wire.innerHandleId : wire.outerHandleId,
        data: {
          rate: wire.rate,
          transport: wire.transport,
          paused: wire.paused,
          powerLimit: wire.powerLimit,
          filter: wire.filter,
          materialRateLimit: wire.materialRateLimit,
          unit: wire.unit,
          sourceRecipe: wire.sourceRecipe,
          targetRecipe: wire.targetRecipe,
        },
        ...parentField,
      }) as Wire;
    },
  );
  restored.push(...(pack.parkedWires ?? []).map(wire => ({ ...wire, board: parentField.board })));
  const innerNodes = nodes.filter((node) => boardOf(node) === pack.boardId);
  // Wires made to the pack after it was packed are reattached to a matching inner port where one exists.
  for (const edge of edges.filter((item) => item.source === packId || item.target === packId)) {
    const packHandle =
      (edge.source === packId ? edge.sourceHandle : edge.targetHandle) ?? "";
    const port = readPort(packNode, packHandle);
    if (!port) continue;
    const output = edge.source === packId,
      outerSource = !output;
    if (restoredExternal.has(edge.id)) continue;
    const inner = findInnerPort(
      innerNodes,
      port.resource.id,
      port.resource.kind,
      output ? "outputs" : "inputs",
    );
    if (!inner) continue;
    restored.push({
      id: crypto.randomUUID(),
      type: "resource",
      source: outerSource ? edge.target : inner.nodeId,
      target: outerSource ? inner.nodeId : edge.target,
      sourceHandle: outerSource ? edge.targetHandle! : inner.handleId,
      targetHandle: outerSource ? inner.handleId : edge.targetHandle!,
      data: {
        rate: edge.data?.rate ?? 0,
        transport: edge.data?.transport,
        paused: edge.data?.paused,
        powerLimit: edge.data?.powerLimit,
        filter: edge.data?.filter,
        materialRateLimit: edge.data?.materialRateLimit,
        unit: edge.data?.unit ?? "/s",
        sourceRecipe: outerSource ? (edge.data?.sourceRecipe ?? "") : inner.recipe,
        targetRecipe: outerSource ? inner.recipe : (edge.data?.targetRecipe ?? ""),
      },
      ...parentField,
    } as Wire);
  }
  const nextNodes = nodes
      .filter((node) => node.id !== packId)
      .map((node) =>
        boardOf(node) === pack.boardId
          ? moveToBoard(node.type === "pack" ? { ...node, data: { ...node.data,
              pack: { ...node.data.pack, parentBoard: pack.parentBoard } } } : node, parentField.board, true)
          : node,
      );
  const innerIds = new Set(innerNodes.map((node) => node.id));
  const parentIds = new Set(nodes.filter((node) => boardOf(node) === pack.parentBoard).map((node) => node.id));
  const inParent = (id: string) => innerIds.has(id) || parentIds.has(id);
  const byId = new Map(nextNodes.map((node) => [node.id, node]));
  const nextEdges = [
    ...edges.filter((edge) => edge.source !== packId && edge.target !== packId)
      .map((edge) => (innerIds.has(edge.source) || innerIds.has(edge.target)) &&
        inParent(edge.source) && inParent(edge.target)
          ? { ...edge, board: parentField.board }
          : edge),
    ...restored.filter((wire) => wireStillFits(wire, (id) => byId.get(id))),
  ];
  return { nodes: nextNodes, edges: nextEdges, message: "已拆包，内部卡片已选中" };
}
