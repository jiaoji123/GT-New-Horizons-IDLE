import { useEffect, type Dispatch, type SetStateAction } from "react";
import { getInventory, setInventory } from "../../inventory/store";
import { boundMining } from "../resource-cards/veins/bound-vein";
import { isWorldPaused } from "../../saves/store";
import { publishPowerFlows } from "../energy/network-status";
import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import { markTransportPaused, recordTransportStep, TRANSPORT_INTERVAL_MS } from "./transport-clock";
import { createTransportStepper } from "./transport-core";

const STEPS_PER_PAINT_UPDATE = 4;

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
    let last = performance.now();
    let pausedBefore = true;
    let pendingNodes: BoardNode[] | undefined;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = pausedBefore ? 0 : Math.min(1, (now - last) / 1000);
      if (isWorldPaused()) {
        last = now;
        pausedBefore = true;
        transport.pause();
        markTransportPaused();
        publishPowerFlows(new Map());
        return;
      }
      pausedBefore = false;
      if (!dt) { last = now; return; }
      const world = readWorld();
      // Let React commit the previous tick before allocating a new batch for the same snapshot.
      if (pendingNodes === world.nodes) return;
      pendingNodes = undefined;
      last = now;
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
      window.clearInterval(timer);
      markTransportPaused();
      publishPowerFlows(new Map());
    };
  }, [readWorld, activeBoard, setNodes]);
  return null;
}
