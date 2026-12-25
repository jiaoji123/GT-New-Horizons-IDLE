import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import type { TransportCheckpoint } from "./transport-core";
import type { PowerFlow } from "../energy/network-status";
import { runtimePatch, applyRuntimePatch, type RuntimePatch } from "./runtime-patch";
export { runtimePatch, applyRuntimePatch, type RuntimePatch } from "./runtime-patch";

// Keep runtime snapshots independent of ReactFlow measurements, selection and position.
export function runtimeNode(node: BoardNode): BoardNode {
  return { id: node.id, type: node.type, board: node.board, groupId: node.groupId, data: node.data,
    productionMeter: node.productionMeter, position: { x: 0, y: 0 } } as BoardNode;
}
export function sameRuntimeNode(a: BoardNode, b: BoardNode) {
  return a.id === b.id && a.type === b.type && a.board === b.board && a.groupId === b.groupId &&
    a.data === b.data && a.productionMeter === b.productionMeter;
}
export function sameRuntimeNodes(a: BoardNode[], b: BoardNode[]) {
  return a === b || a.length === b.length && a.every((node, i) => sameRuntimeNode(node, b[i]));
}
export function sameRuntimeEdges(a: Wire[], b: Wire[]) {
  return a === b || a.length === b.length && a.every((edge, i) => sameRuntimeEdge(edge, b[i]));
}
export function sameRuntimeEdge(edge: Wire, other: Wire) {
  return edge.id === other.id && edge.source === other.source && edge.target === other.target &&
    edge.sourceHandle === other.sourceHandle && edge.targetHandle === other.targetHandle &&
    edge.board === other.board && edge.type === other.type && edge.data === other.data;
}
export function runtimeWire(edge: Wire): Wire {
  return { id: edge.id, source: edge.source, target: edge.target, sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle, board: edge.board, type: edge.type, data: edge.data };
}

export type NodeDelta = { id: string; data?: RuntimePatch; meter?: RuntimePatch };
export function nodeDeltas(before: BoardNode[], after: BoardNode[]): NodeDelta[] {
  if (before.length !== after.length || after.some((node, index) => node.id !== before[index].id))
    throw new Error("模拟不应改变节点成员或顺序");
  return after.flatMap((node, index) => {
    const old = before[index];
    const data = runtimePatch(old.data, node.data);
    const meter = runtimePatch(old.productionMeter, node.productionMeter);
    return data || meter ? [{ id: node.id, data, meter }] : [];
  });
}
export function applyNodeDeltas(nodes: BoardNode[], changes: NodeDelta[]) {
  if (!changes.length) return nodes;
  const byId = new Map(changes.map((change) => [change.id, change]));
  return nodes.map((node) => {
    const change = byId.get(node.id);
    return !change ? node : { ...node,
      data: change.data ? applyRuntimePatch(node.data, change.data) : node.data,
      productionMeter: change.meter ? applyRuntimePatch(node.productionMeter, change.meter) : node.productionMeter,
    } as BoardNode;
  });
}

export type NodeInput = { id: string; node: BoardNode } | NodeDelta;
export type SimulationScope = {
  scope: string;
  order?: string[];
  nodes: NodeInput[];
  edgeOrder?: string[];
  edges?: Wire[];
  checkpoint?: RuntimePatch;
  dt: number;
  steps: number;
  activeBoard: string;
  background: boolean;
};
export type SimulationRequest = {
  id: number;
  acceptPrevious: boolean;
  jobs: SimulationScope[];
  mining?: RuntimePatch;
};
export type SimulationResult = {
  scope: string;
  changes: NodeDelta[];
  checkpoint: TransportCheckpoint;
  flows: Map<string, PowerFlow>;
};
export type SimulationWireResult = Omit<SimulationResult, "checkpoint" | "flows"> & { checkpoint?: RuntimePatch; flows?: RuntimePatch };
export type SimulationWireReply = { id: number; error: string } | { id: number; results: SimulationWireResult[]; mining?: RuntimePatch; milliseconds: number };
export type SimulationReply = { id: number; error: string } | {
  id: number; results: SimulationResult[]; mining?: RuntimePatch; milliseconds: number;
};
