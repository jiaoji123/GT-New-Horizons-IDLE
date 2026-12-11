import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import type { TransportCheckpoint } from "./transport-core";
import type { PowerFlow } from "../energy/network-status";

// Keep runtime snapshots independent of ReactFlow measurements, selection and position.
export function runtimeNode(node: BoardNode): BoardNode {
  return { id: node.id, type: node.type, board: node.board, data: node.data,
    productionMeter: node.productionMeter, position: { x: 0, y: 0 } } as BoardNode;
}
export function sameRuntimeNode(a: BoardNode, b: BoardNode) {
  return a.id === b.id && a.type === b.type && a.board === b.board &&
    a.data === b.data && a.productionMeter === b.productionMeter;
}
export function sameRuntimeNodes(a: BoardNode[], b: BoardNode[]) {
  return a === b || a.length === b.length && a.every((node, i) => sameRuntimeNode(node, b[i]));
}
export function sameRuntimeEdges(a: Wire[], b: Wire[]) {
  return a === b || a.length === b.length && a.every((edge, i) => {
    const other = b[i];
    return edge.id === other.id && edge.source === other.source && edge.target === other.target &&
      edge.sourceHandle === other.sourceHandle && edge.targetHandle === other.targetHandle &&
      edge.board === other.board && edge.data === other.data;
  });
}
export function runtimeWire(edge: Wire): Wire {
  return { id: edge.id, source: edge.source, target: edge.target, sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle, board: edge.board, type: edge.type, data: edge.data };
}

// Recursive reference-based delta for plain records. Arrays are replaced, not
// edited in place. This keeps unchanged recipes/structures shared on the UI thread.
export type RuntimePatch = { value: unknown } | { fields: [string, RuntimePatch][]; removed: string[] };
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
export function runtimePatch(before: unknown, after: unknown): RuntimePatch | undefined {
  if (Object.is(before, after)) return;
  if (!record(before) || !record(after)) return { value: after };
  const fields: [string, RuntimePatch][] = [];
  const removed = Object.keys(before).filter((key) => !Object.hasOwn(after, key));
  for (const key of Object.keys(after)) {
    const patch = !Object.hasOwn(before, key) ? { value: after[key] } : runtimePatch(before[key], after[key]);
    if (patch) fields.push([key, patch]);
  }
  return fields.length || removed.length ? { fields, removed } : undefined;
}
export function applyRuntimePatch(before: unknown, patch: RuntimePatch): unknown {
  if ("value" in patch) return patch.value;
  const result = { ...(before as Record<string, unknown>) };
  for (const key of patch.removed) delete result[key];
  for (const [key, value] of patch.fields) {
    Object.defineProperty(result, key, { value: applyRuntimePatch(result[key], value), enumerable: true,
      writable: true, configurable: true });
  }
  return result;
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

export type SimulationScope = {
  scope: string;
  order?: string[];
  nodes: BoardNode[];
  edges?: Wire[];
  checkpoint: TransportCheckpoint;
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
export type SimulationReply = { id: number; error: string } | {
  id: number; results: SimulationResult[]; mining?: RuntimePatch; milliseconds: number;
};
