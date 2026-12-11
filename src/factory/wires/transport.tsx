import { useEffect, type Dispatch, type SetStateAction } from "react";
import { flushSync } from "react-dom";
import { getInventory, setInventory } from "../../inventory/store";
import { boundMining } from "../resource-cards/veins/bound-vein";
import { isWorldPaused } from "../../saves/store";
import { publishPowerFlows } from "../energy/network-status";
import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import { markTransportPaused, recordTransportStep, TRANSPORT_INTERVAL_MS } from "./transport-clock";
import { createTransportStepper } from "./transport-core";
import { createSimulationClient } from "./simulation-client";
import { applyNodeDeltas, sameRuntimeNodes, sameRuntimeEdges } from "./simulation-protocol";
import { manualVeinJob } from "../resource-cards/veins/manual-vein";

const STEPS_PER_PAINT_UPDATE = 4;
const WORKER_MIN_NODES = 24;

// Shared exploration ledger and manual mining progress still belong to the main
// thread. Do not split one item's production and its debit across two authorities.
function workerEligible(nodes: BoardNode[]) {
  return nodes.length >= WORKER_MIN_NODES && !manualVeinJob() &&
    !nodes.some((node) => node.type === "vein" && node.data.vein.binding);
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
    let last = performance.now();
    let pausedBefore = true;
    let disposed = false, forceLocalNext = false;
    let pendingNodes: BoardNode[] | undefined;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = pausedBefore ? 0 : Math.min(1, (now - last) / 1000);
      if (isWorldPaused()) {
        if (!pausedBefore || client.pending) client.cancel();
        last = now;
        pausedBefore = true;
        transport.pause();
        markTransportPaused();
        publishPowerFlows(new Map());
        return;
      }
      pausedBefore = false;
      if (client.pending) return;
      if (!dt) { last = now; return; }
      const world = readWorld();
      // Let React commit the previous tick before allocating a new batch for the same snapshot.
      if (pendingNodes === world.nodes) return;
      pendingNodes = undefined;
      const previousLast = last;
      last = now;
      const eligible = workerEligible(world.nodes);
      if (!eligible) client.cancel();
      const tryWorker = !forceLocalNext && client.available && eligible;
      forceLocalNext = false;
      if (tryWorker) {
        const sent = client.request(world, transport.checkpoint(), dt, STEPS_PER_PAINT_UPDATE, activeBoard, (reply) => {
          if (disposed || isWorldPaused()) return;
          const reject = () => {
            last = previousLast;
            forceLocalNext = true;
            return undefined;
          };
          // Flush earlier queued user edits before checking the entire transaction.
          // A stale source, target, recipe or edge rejects ALL debits and credits.
          flushSync(() => {});
          const current = readWorld();
          if (disposed || isWorldPaused()) return;
          if (!workerEligible(current.nodes) || !sameRuntimeNodes(world.nodes, current.nodes) ||
              !sameRuntimeEdges(world.edges, current.edges)) return reject();
          let applied: BoardNode[] | undefined;
          if (reply.changes.length) {
            flushSync(() => setNodes((latest) => {
              if (disposed || isWorldPaused() || !workerEligible(latest) ||
                  !sameRuntimeNodes(world.nodes, latest) || !sameRuntimeEdges(world.edges, readWorld().edges)) {
                applied = undefined;
                return latest;
              }
              applied = applyNodeDeltas(latest, reply.changes);
              return applied;
            }));
            if (disposed || isWorldPaused()) return;
            if (!applied) return reject();
          } else applied = current.nodes;
          transport.restore(reply.checkpoint);
          publishPowerFlows(reply.flows);
          for (let step = 0; step < STEPS_PER_PAINT_UPDATE; step++) recordTransportStep();
          return applied;
        }, () => { last = previousLast; });
        if (sent) return;
        // A synchronous Worker creation/clone failure falls through to the old path.
        last = now;
      }
      let nodes = world.nodes;
      const inventory = getInventory();
      const mining = boundMining(inventory.expedition);
      // Run the normal logical steps together before a single canvas update.
      for (let step = 0; step < STEPS_PER_PAINT_UPDATE; step++) {
        nodes = transport.step({ ...world, nodes, expedition: inventory.expedition, boundMining: mining.apply }, dt / STEPS_PER_PAINT_UPDATE, activeBoard, step < STEPS_PER_PAINT_UPDATE - 1);
        recordTransportStep();
      }
      if (nodes === world.nodes) return;
      if (mining.world !== inventory.expedition) setInventory({ ...inventory, expedition: mining.world });
      const before = new Map(world.nodes.map(node=>[node.id,node]));
      const changes = new Map(nodes.flatMap(node=>{
        const old=before.get(node.id);
        return old && (old.data!==node.data || old.productionMeter!==node.productionMeter)
          ? [[node.id,{old,next:node}] as const] : [];
      }));
      if(!changes.size)return;
      pendingNodes=world.nodes;
      setNodes(current=>{
        let changed=false;
        const next=current.map(node=>{
          const delta=changes.get(node.id);
          // Position, selection and measurements are presentation fields. Concurrent edits to
          // the actual device or inventory still win rather than being overwritten by a stale tick.
          if(!delta||node.type!==delta.old.type||node.board!==delta.old.board||
            node.data!==delta.old.data||node.productionMeter!==delta.old.productionMeter)return node;
          changed=true;
          return node===delta.old?delta.next:{...node,data:delta.next.data,productionMeter:delta.next.productionMeter} as BoardNode;
        });
        return changed?next:current;
      });
    }, TRANSPORT_INTERVAL_MS * STEPS_PER_PAINT_UPDATE);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      client.dispose();
      markTransportPaused();
      publishPowerFlows(new Map());
    };
  }, [readWorld, activeBoard, setNodes]);
  return null;
}
