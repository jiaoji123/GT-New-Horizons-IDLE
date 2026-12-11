import { createTransportStepper } from "./transport-core";
import { readPowerFlows } from "../energy/network-status";
import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import { nodeDeltas, type SimulationRequest, type SimulationReply } from "./simulation-protocol";

const transport = createTransportStepper();
let nodes: BoardNode[] = [], edges: Wire[] = [];
let proposal: BoardNode[] | undefined;
self.onmessage = ({ data }: MessageEvent<SimulationRequest>) => {
  try {
    if (data.acceptPrevious && proposal) nodes = proposal;
    proposal = undefined;
    if (data.order || data.nodes.length) {
      const byId = new Map(nodes.map((node) => [node.id, node]));
      for (const node of data.nodes) byId.set(node.id, node);
      nodes = (data.order ?? nodes.map((node) => node.id)).map((id) => {
        const node = byId.get(id);
        if (!node) throw new Error("模拟节点快照不完整");
        return node;
      });
    }
    if (data.edges) edges = data.edges;
    transport.restore(data.checkpoint);
    const start = performance.now();
    let next = nodes;
    for (let step = 0; step < data.steps; step++)
      next = transport.step({ nodes: next, edges }, data.dt / data.steps, data.activeBoard, step < data.steps - 1);
    proposal = next;
    self.postMessage({ id: data.id, changes: nodeDeltas(nodes, next), checkpoint: transport.checkpoint(),
      flows: readPowerFlows(), milliseconds: performance.now() - start } satisfies SimulationReply);
  } catch (error) {
    self.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) } satisfies SimulationReply);
  }
};
