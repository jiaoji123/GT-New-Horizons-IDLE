import { useEffect, type Dispatch, type SetStateAction } from "react";
import { flushSync } from "react-dom";
import { getInventory, setInventory } from "../../inventory/store";
import { boundMining } from "../resource-cards/veins/bound-vein";
import { isWorldPaused, readSaveState } from "../../saves/store";
import { publishPowerFlows } from "../energy/network-status";
import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import type { Expedition } from "../../exploration/world/world";
import { markTransportPaused, recordTransportStep, TRANSPORT_INTERVAL_MS } from "./transport-clock";
import { factorySpeed, recordFactorySpeed } from "../board/factory-speed";
import { factoryBatch, runSimulationSteps } from "./simulation-speed";
import { createTransportStepper } from "./transport-core";
import { createSimulationClient } from "./simulation-client";
import { applyNodeDeltas, applyRuntimePatch, sameRuntimeNodes, sameRuntimeEdges } from "./simulation-protocol";
import { manualVeinJob } from "../resource-cards/veins/manual-vein";
import { acquireMiningTransaction, releaseMiningTransaction, hasBoundMining, miningSnapshot,
  sameMiningSnapshot, mergeMiningLedger } from "./mining-transaction";

const STEPS_PER_PAINT_UPDATE = 4;
const WORKER_MIN_NODES = 24;
const SCOPE = "foreground";

function workerEligible(nodes: BoardNode[], accelerated = false) {
  const manual = manualVeinJob();
  return (accelerated || nodes.length >= WORKER_MIN_NODES || hasBoundMining(nodes)) &&
    (!manual || !nodes.some((node) => node.id === manual.id));
}

export function TransportController({
  readWorld,
  activeBoard,
  setNodes,
}: {
  readWorld: () => { nodes: BoardNode[]; edges: Wire[] };
  activeBoard: string;
  setNodes: Dispatch<SetStateAction<BoardNode[]>>;
}) {
  useEffect(() => {
    const transport = createTransportStepper();
    const client = createSimulationClient();
    const token = {};
    let last = performance.now();
    let pausedBefore = true;
    let disposed = false, forceLocalNext = false;
    let pendingNodes: BoardNode[] | undefined;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = pausedBefore ? 0 : Math.min(1, (now - last) / 1000);
      if (isWorldPaused()) {
        if (!pausedBefore || client.pending) client.cancel();
        releaseMiningTransaction(token);
        last = now;
        pausedBefore = true;
        forceLocalNext = false;
        transport.pause();
        markTransportPaused();
        publishPowerFlows(new Map());
        return;
      }
      pausedBefore = false;
      if (client.pending) return;
      if (!dt) { last = now; return; }
      let world = readWorld();
      if (pendingNodes === world.nodes) return;
      pendingNodes = undefined;
      let usesMining = hasBoundMining(world.nodes);
      let sharesWorld = usesMining || world.nodes.some((node) => node.type === "factoryLink");
      // A pending foreground/background ledger operation owns the shared stock.
      // Do not advance the clock until this batch can run.
      if (sharesWorld && !acquireMiningTransaction(token)) return;
      if (!sharesWorld) releaseMiningTransaction(token);
      else {
        flushSync(() => {});
        if (disposed || isWorldPaused()) { releaseMiningTransaction(token); return; }
        world = readWorld();
        usesMining = hasBoundMining(world.nodes);
        sharesWorld = usesMining || world.nodes.some((node) => node.type === "factoryLink");
        if (!sharesWorld) releaseMiningTransaction(token);
      }
      const previousLast = last;
      last = now;
      const savedWorld = readSaveState();
      const rate = factorySpeed(savedWorld, savedWorld.factoryId);
      const batch = factoryBatch(dt, STEPS_PER_PAINT_UPDATE, rate);
      const accelerated = rate > 1;
      const eligible = workerEligible(world.nodes, accelerated);
      if (!eligible) client.cancel();
      const tryWorker = !forceLocalNext && client.available && eligible;
      forceLocalNext = false;
      if (tryWorker) {
        const terrain = usesMining ? miningSnapshot(getInventory().expedition) : undefined;
        const sent = client.request([{ ...world, scope: SCOPE, checkpoint: transport.checkpoint(),
          ...batch, budgetMs: accelerated ? 28 : undefined, activeBoard, background: false }], terrain, (reply) => {
          try {
            if (disposed || isWorldPaused()) return;
            const reject = () => {
              last = previousLast;
              forceLocalNext = true;
              return undefined;
            };
            // Flush earlier queued player edits, then validate cards, wires and stock
            // together. Do not accept only one side of a material transfer.
            flushSync(() => {});
            const current = readWorld(), save = readSaveState();
            const expedition = getInventory().expedition;
            if (disposed || isWorldPaused() || save.id !== savedWorld.id || save.revision !== savedWorld.revision || save.factoryId !== savedWorld.factoryId) return;
            if (factorySpeed(save, save.factoryId) !== rate) return;
            if (!workerEligible(current.nodes, accelerated) || !sameRuntimeNodes(world.nodes, current.nodes) ||
                !sameRuntimeEdges(world.edges, current.edges) ||
                (usesMining && !sameMiningSnapshot(terrain, miningSnapshot(expedition)))) return reject();
            const result = reply.results[0];
            if (reply.results.length !== 1 || result.scope !== SCOPE) throw new Error("前台模拟范围无效");
            const applied = applyNodeDeltas(current.nodes, result.changes);
            const proposed = reply.mining ? applyRuntimePatch(terrain, reply.mining) as Expedition | undefined : terrain;
            if (reply.mining && (!usesMining || !expedition || !proposed)) throw new Error("矿储事务缺少世界");
            const nextExpedition = expedition && proposed ? mergeMiningLedger(expedition, proposed) : expedition;
            // Both writes are issued in the same synchronous commit, after all
            // fallible computation and all checks. Keep UI-only node fields.
            if (applied !== current.nodes || nextExpedition !== expedition) flushSync(() => {
              if (applied !== current.nodes) setNodes(applied);
              if (nextExpedition !== expedition) setInventory((bag) => ({ ...bag, expedition: nextExpedition }));
            });
            transport.restore(result.checkpoint);
            publishPowerFlows(result.flows);
            for (let step = 0; step < result.stepsCompleted; step++) recordTransportStep();
            recordFactorySpeed(savedWorld, savedWorld.factoryId, (now - previousLast) / 1000,
              batch.dt * result.stepsCompleted / batch.steps);
            return { nodes: new Map([[SCOPE, applied]]), mining: proposed };
          } finally { releaseMiningTransaction(token); }
        }, () => { last = previousLast; releaseMiningTransaction(token); });
        if (sent) return;
        // A synchronous Worker creation/clone failure can release the ledger;
        // acquire it again before invoking the original simulation.
        if (sharesWorld && !acquireMiningTransaction(token)) { last = previousLast; return; }
        last = now;
      }
      try {
        if (sharesWorld) {
          flushSync(() => {});
          if (disposed || isWorldPaused()) return;
          world = readWorld();
        }
        let nodes = world.nodes;
        const inventory = getInventory();
        const mining = boundMining(inventory.expedition);
        const completed = runSimulationSteps(batch.steps, accelerated ? 7 : undefined, (lastStep) => {
          nodes = transport.step({ ...world, nodes, expedition: inventory.expedition, boundMining: mining.apply },
            batch.dt / batch.steps, activeBoard, !lastStep && !accelerated);
          recordTransportStep();
        });
        recordFactorySpeed(savedWorld, savedWorld.factoryId, (now - previousLast) / 1000,
          batch.dt * completed / batch.steps);
        if (sharesWorld) {
          // Synchronous fallback still commits the card buffers and ledger together.
          const nextExpedition = mining.world;
          if (nodes !== world.nodes || nextExpedition !== inventory.expedition) flushSync(() => {
            if (nodes !== world.nodes) setNodes(nodes);
            if (nextExpedition !== inventory.expedition) setInventory((bag) => ({ ...bag, expedition: nextExpedition }));
          });
          return;
        }
        if (nodes === world.nodes) return;
        const before = new Map(world.nodes.map((node) => [node.id, node]));
        const changes = new Map(nodes.flatMap((node) => {
          const old = before.get(node.id);
          return old && (old.data !== node.data || old.productionMeter !== node.productionMeter)
            ? [[node.id, { old, next: node }] as const] : [];
        }));
        if (!changes.size) return;
        pendingNodes = world.nodes;
        setNodes((current) => {
          let changed = false;
          const next = current.map((node) => {
            const delta = changes.get(node.id);
            if (!delta || node.type !== delta.old.type || node.board !== delta.old.board ||
                node.data !== delta.old.data || node.productionMeter !== delta.old.productionMeter) return node;
            changed = true;
            return node === delta.old ? delta.next : { ...node, data: delta.next.data, productionMeter: delta.next.productionMeter } as BoardNode;
          });
          return changed ? next : current;
        });
      } finally { releaseMiningTransaction(token); }
    }, TRANSPORT_INTERVAL_MS * STEPS_PER_PAINT_UPDATE);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      client.dispose();
      releaseMiningTransaction(token);
      markTransportPaused();
      publishPowerFlows(new Map());
    };
  }, [readWorld, activeBoard, setNodes]);
  return null;
}
