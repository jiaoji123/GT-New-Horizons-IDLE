import { runSimulationSteps } from "./simulation-speed";
import { createTransportStepper, type TransportCheckpoint } from "./transport-core";
import { loadMachineCatalog } from "../machines/load-machine-catalog";
import { readPowerFlows, type PowerFlow } from "../energy/network-status";
import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import type { Expedition } from "../../exploration/world/world";
import { boundMining } from "../resource-cards/veins/bound-vein";
import { miningSnapshot } from "./mining-transaction";
import { applyRuntimePatch, nodeDeltas, runtimePatch, type SimulationRequest, type SimulationWireReply } from "./simulation-protocol";

type Engine = {
  transport: ReturnType<typeof createTransportStepper>;
  nodes: BoardNode[];
  edges: Wire[];
  proposal?: BoardNode[];
  checkpoint?: TransportCheckpoint;
  proposedCheckpoint?: TransportCheckpoint;
  flows?: Map<string, PowerFlow>;
};
const engines = new Map<string, Engine>();
const EMPTY_FLOWS = new Map<string, PowerFlow>();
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
      if (data.acceptPrevious && engine.proposal) {
        engine.nodes = engine.proposal;
        engine.checkpoint = engine.proposedCheckpoint;
      }
      engine.proposal = undefined;
      if (job.order || job.nodes.length) {
        const byId = new Map(engine.nodes.map((node) => [node.id, node]));
        for (const change of job.nodes) {
          if ("node" in change) byId.set(change.id, change.node);
          else {
            const before = byId.get(change.id);
            if (!before) throw new Error("模拟节点增量基线缺失");
            byId.set(change.id, { ...before,
              data: change.data ? applyRuntimePatch(before.data, change.data) : before.data,
              productionMeter: change.meter ? applyRuntimePatch(before.productionMeter, change.meter) : before.productionMeter,
            } as BoardNode);
          }
        }
        engine.nodes = (job.order ?? engine.nodes.map((node) => node.id)).map((id) => {
          const node = byId.get(id);
          if (!node) throw new Error("模拟节点快照不完整");
          return node;
        });
      }
      if (job.edgeOrder || job.edges?.length) {
        const byId = new Map(engine.edges.map(edge => [edge.id, edge]));
        for (const edge of job.edges ?? []) byId.set(edge.id, edge);
        engine.edges = (job.edgeOrder ?? engine.edges.map(edge => edge.id)).map(id => {
          const edge = byId.get(id);
          if (!edge) throw new Error("模拟连线快照不完整");
          return edge;
        });
      }
      if (job.checkpoint) engine.checkpoint = applyRuntimePatch(engine.checkpoint, job.checkpoint) as TransportCheckpoint;
      if (!engine.checkpoint) throw new Error("模拟检查点基线缺失");
      // Accepted proposal already owns the correct transport state unless the
      // main thread supplied a local-fallback checkpoint correction.
      if (!data.acceptPrevious || job.checkpoint || !engine.proposedCheckpoint)
        engine.transport.restore(engine.checkpoint);
      let next = engine.nodes;
      const stepsCompleted = runSimulationSteps(job.steps, job.budgetMs, (last) => {
        next = engine.transport.step({ nodes: next, edges: engine.edges, expedition: terrain, boundMining: mining.apply },
          job.dt / job.steps, job.activeBoard, job.background || (!last && job.budgetMs === undefined));
      });
      engine.proposal = next;
      engine.proposedCheckpoint = engine.transport.checkpoint();
      const flows = job.background ? EMPTY_FLOWS : readPowerFlows();
      const flowPatch = runtimePatch(engine.flows, flows);
      engine.flows = flows;
      return { scope: job.scope, changes: nodeDeltas(engine.nodes, next), stepsCompleted,
        checkpoint: runtimePatch(engine.checkpoint, engine.proposedCheckpoint), flows: flowPatch };
    });
    proposedTerrain = miningSnapshot(mining.world);
    self.postMessage({ id: data.id, results, mining: runtimePatch(terrain, proposedTerrain),
      milliseconds: performance.now() - start } satisfies SimulationWireReply);
  } catch (error) {
    self.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) } satisfies SimulationWireReply);
  }
};
