import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useStoreApi } from "@xyflow/react";
import { createEdgeVisibilityIndex, selectVisibleEdges } from "../../original/virtual/edge-culler";
import { useWireRoutes } from "./routes";
import { startPerformance, finishPerformance } from "../../performance/metrics";
import type { Wire } from "./model";

function sameIds(a?: ReadonlySet<string>, b?: ReadonlySet<string>) {
  if (a === b) return true;
  if (!a || !b || a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}
function createVisibilityStore() {
  let ids: ReadonlySet<string> | undefined;
  const keyed = new Map<string, Set<() => void>>();
  const all = new Set<() => void>();
  return {
    read: () => ids,
    visible: (id: string) => !ids || ids.has(id),
    subscribe(id: string, listener: () => void) {
      const listeners = keyed.get(id) ?? new Set<() => void>();
      listeners.add(listener); keyed.set(id, listeners);
      return () => { listeners.delete(listener); if (!listeners.size) keyed.delete(id); };
    },
    subscribeAll(listener: () => void) { all.add(listener); return () => { all.delete(listener); }; },
    publish(next: ReadonlySet<string> | undefined) {
      const previous = ids;
      if (sameIds(previous, next)) return;
      ids = next;
      // A camera step only wakes wires crossing the visibility boundary, never every mounted edge.
      const notify = (id: string) => { for (const listener of keyed.get(id) ?? []) listener(); };
      if (previous && next) {
        for (const id of previous) if (!next.has(id)) notify(id);
        for (const id of next) if (!previous.has(id)) notify(id);
      } else for (const id of keyed.keys())
        if ((!previous || previous.has(id)) !== (!next || next.has(id))) notify(id);
      for (const listener of all) listener();
    },
  };
}
const WireVisibility = createContext<ReturnType<typeof createVisibilityStore> | null>(null);
export function useWireVisible(id: string) {
  const store = useContext(WireVisibility);
  const subscribe = useCallback((listener: () => void) => store?.subscribe(id, listener) ?? (() => {}), [store, id]);
  const read = useCallback(() => store?.visible(id) ?? true, [store, id]);
  return useSyncExternalStore(subscribe, read);
}
export function useVisibleWires() {
  const store = useContext(WireVisibility);
  const subscribe = useCallback((listener: () => void) => store?.subscribeAll(listener) ?? (() => {}), [store]);
  const read = useCallback(() => store?.read(), [store]);
  return useSyncExternalStore(subscribe, read);
}
export function WireVisibilityProvider({ edges, children }: { edges: Wire[]; children: ReactNode }) {
  const { obstacles, routes, preview } = useWireRoutes();
  const flow = useStoreApi();
  const [visibility] = useState(createVisibilityStore);
  const boxes = useMemo(() => new Map(obstacles.map(({ id, left, top, right, bottom }) =>
    [id, { x: left, y: top, w: right - left, h: bottom - top }] as const)), [obstacles]);
  const index = useMemo(() => {
    // During a drag the geometry can change each frame. The original linear
    // pass is cheaper than rebuilding a spatial tree for every transient pose.
    if (!edges.length || preview) return undefined;
    const started = startPerformance();
    const next = createEdgeVisibilityIndex(edges, { detour: 160,
      boxOf: (id) => boxes.get(id), routeOf: (id) => routes.get(id)?.points });
    finishPerformance("visibility", started);
    return next;
  }, [edges, boxes, routes, preview]);
  useLayoutEffect(() => {
    if (!edges.length) { visibility.publish(undefined); return; }
    const alwaysIds = index ? undefined : new Set(edges.filter(({ source, target }) => !boxes.has(source) || !boxes.has(target)).map((edge) => edge.id));
    let frame = 0;
    const update = () => {
      frame = 0;
      const started = startPerformance();
      const { transform: [x, y, zoom], width, height } = flow.getState();
      if (!(zoom > 0 && width > 0 && height > 0)) visibility.publish(undefined);
      else {
        const view = { x: -x / zoom, y: -y / zoom, w: width / zoom, h: height / zoom };
        const kept = visibility.read();
        visibility.publish(index ? index.query(view, 180 / zoom, 240 / zoom, kept) :
          new Set(selectVisibleEdges(edges, view, {
            margin: 180 / zoom, keepMargin: 240 / zoom, kept, detour: 160,
            boxOf: (id) => boxes.get(id), routeOf: (id) => routes.get(id)?.points, alwaysIds,
          }).map((edge) => edge.id)));
      }
      finishPerformance("visibility", started);
    };
    update();
    const unsubscribe = flow.subscribe((state, previous) => {
      if (state.width === previous.width && state.height === previous.height &&
        state.transform[0] === previous.transform[0] && state.transform[1] === previous.transform[1] && state.transform[2] === previous.transform[2]) return;
      if (!frame) frame = requestAnimationFrame(update);
    });
    return () => { unsubscribe(); cancelAnimationFrame(frame); };
  }, [index, edges, boxes, routes, flow, visibility]);
  return <WireVisibility.Provider value={visibility}>{children}</WireVisibility.Provider>;
}
