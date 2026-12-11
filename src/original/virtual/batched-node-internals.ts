import { useCallback } from "react";
import { useStoreApi } from "@xyflow/react";
import { startPerformance, finishPerformance } from "../../performance/metrics";

type GetState = ReturnType<typeof useStoreApi>["getState"];
const queues = new WeakMap<GetState, { ids: Set<string>; frame: number }>();

/** Batch all explicit port-layout invalidations for one ReactFlow store into
 * one measurement publication per paint. Resolve DOM at flush time, not at
 * request time (a card may have been remounted or removed in the meantime).
 * Uses the same store operation as XYFlow 12.10.2's useUpdateNodeInternals. */
export function useBatchedNodeInternals() {
  const store = useStoreApi();
  return useCallback((id: string | string[]) => {
    const read = store.getState;
    let queue = queues.get(read);
    if (!queue) { queue = { ids: new Set(), frame: 0 }; queues.set(read, queue); }
    for (const key of Array.isArray(id) ? id : [id]) queue.ids.add(key);
    if (queue.frame) return;
    queue.frame = requestAnimationFrame(() => {
      const pending = queues.get(read);
      queues.delete(read);
      if (!pending) return;
      const { domNode, updateNodeInternals } = read();
      if (!domNode?.isConnected) return;
      const started = startPerformance();
      const updates = new Map<string, { id: string; nodeElement: HTMLDivElement; force: boolean }>();
      for (const id of pending.ids) {
        const nodeElement = domNode.querySelector<HTMLDivElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
        if (nodeElement) updates.set(id, { id, nodeElement, force: true });
      }
      if (updates.size) updateNodeInternals(updates, { triggerFitView: false });
      finishPerformance("portMeasure", started);
    });
  }, [store]);
}
