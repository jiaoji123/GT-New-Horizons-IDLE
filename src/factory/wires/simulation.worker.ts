import { createTransportStepper } from "./transport-core";
import { loadMachineCatalog } from "../machines/load-machine-catalog";
import { readPowerFlows } from "../energy/network-status";
import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import type { Expedition } from "../../exploration/world/world";
import { boundMining } from "../resource-cards/veins/bound-vein";
import { miningSnapshot } from "./mining-transaction";
import { applyRuntimePatch, nodeDeltas, runtimePatch, type SimulationRequest, type SimulationReply } from "./simulation-protocol";

type Engine = {
  transport: ReturnType<typeof createTransportStepper>;
  nodes: BoardNode[];
  edges: Wire[];
  proposal?: BoardNode[];
};
const engines = new Map<string, Engine>();
let terrain: Expedition | undefined, proposedTerrain: Expedition | undefined;
self.onmessage = async ({ data }: MessageEvent<SimulationRequest>) => {
  try {
    // The UI initializes its own machine registry; that registry is NOT shared
    // with a module worker. Refuse to simulate until its catalog is ready.
    await loadMachineCatalog();
    if (data.acceptPrevious) terrain = proposedTerrain;
    if (data.mining) terrain = applyRuntimePatch(terrain, data.mining) as Expedition | undefined;
    // All scopes in this batch debit the SAME ledger in factory order.
    const mining = boundMining(terrain);
    const start = performance.now();
    const included = new Set(data.jobs.map((job) => job.scope));
    for (const key of engines.keys()) if (!included.has(key)) engines.delete(key);
    const results = data.jobs.map((job) => {
      let engine = engines.get(job.scope);
      if (!engine) {
        engine = { transport: createTransportStepper(), nodes: [], edges: [] };
        engines.set(job.scope, engine);
      }
      if (data.acceptPrevious && engine.proposal) engine.nodes = engine.proposal;
      engine.proposal = undefined;
      if (job.order || job.nodes.length) {
        const byId = new Map(engine.nodes.map((node) => [node.id, node]));
        for (const node of job.nodes) byId.set(node.id, node);
        engine.nodes = (job.order ?? engine.nodes.map((node) => node.id)).map((id) => {
          const node = byId.get(id);
          if (!node) throw new Error("模拟节点快照不完整");
          return node;
        });
      }
      if (job.edges) engine.edges = job.edges;
      engine.transport.restore(job.checkpoint);
      let next = engine.nodes;
      for (let step = 0; step < job.steps; step++)
        next = engine.transport.step({ nodes: next, edges: engine.edges, expedition: terrain, boundMining: mining.apply },
          job.dt / job.steps, job.activeBoard, job.background || step < job.steps - 1);
      engine.proposal = next;
      return { scope: job.scope, changes: nodeDeltas(engine.nodes, next), checkpoint: engine.transport.checkpoint(),
        flows: job.background ? new Map() : readPowerFlows() };
    });
    proposedTerrain = miningSnapshot(mining.world);
    self.postMessage({ id: data.id, results, mining: runtimePatch(terrain, proposedTerrain),
      milliseconds: performance.now() - start } satisfies SimulationReply);
  } catch (error) {
    self.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) } satisfies SimulationReply);
  }
};
