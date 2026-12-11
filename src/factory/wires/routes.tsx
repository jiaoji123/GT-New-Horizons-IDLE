import { startPerformance, finishPerformance } from "../../performance/metrics";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useStore, type ReactFlowState } from "@xyflow/react";
import type { Wire } from "./model";
import { laneWidthForHeat, type GridObstacle, type GridPoint } from "../../original/grid-edge-router";
import { createRouteClient } from "./route-client";
import type { Route, RouteEdge, RouteInput } from "./route-layout";

import type { SettledRoutes } from "./factory-canvas-cache";
import type { BoardNode } from "../board/node-types";
import { isRoutingObstacle } from "../board/groups/group-model";
type GeometryField = string | number;
// Camera transforms do not change node geometry or request a route solve.
const geometryFields = (state: ReactFlowState) => {
  const fields: GeometryField[] = [];
  for (const node of state.nodeLookup.values()) {
    if (!isRoutingObstacle(node as BoardNode)) continue;
    const { x, y } = node.internals.positionAbsolute;
    fields.push(node.id, x, y, x + (node.measured?.width || 320), y + (node.measured?.height || 200));
  }
  return fields;
};
const emptyGeometry: GeometryField[] = [];
const noGeometry = () => emptyGeometry;
const sameFields = (a: GeometryField[], b: GeometryField[]) => a.length === b.length && a.every((v, i) => v === b[i]);
function sameRouteInput(a: RouteInput, b: RouteInput) {
  if (a === b) return true;
  return a.width === b.width && a.obstacles.length === b.obstacles.length && a.edges.length === b.edges.length &&
    a.obstacles.every((box, index) => {
      const other = b.obstacles[index];
      return box.id === other.id && box.left === other.left && box.top === other.top &&
        box.right === other.right && box.bottom === other.bottom;
    }) && a.edges.every((edge, index) => {
      const other = b.edges[index];
      if (edge.id !== other.id || edge.source !== other.source || edge.target !== other.target) return false;
      const { waypoints } = edge;
      const otherPoints = other.waypoints;
      return waypoints === otherPoints || (!!waypoints && !!otherPoints &&
        waypoints.length === otherPoints.length &&
        waypoints.every((point, i) => point.x === otherPoints[i].x && point.y === otherPoints[i].y));
    });
}
export const WireRoutes = createContext<{ routes: Map<string, Route>; obstacles: GridObstacle[]; preview: boolean }>({
  routes: new Map(), obstacles: [], preview: false,
});
export const useWireRoutes = () => useContext(WireRoutes);
type EdgeRouteView = { route?: Route; preview: boolean };
type RoutesValue = { routes: Map<string, Route>; obstacles: GridObstacle[]; preview: boolean };
const emptyRouteView: EdgeRouteView = { preview: false };
const emptyObstacles: GridObstacle[] = [];
function createRouteSubscriptions(initial: RoutesValue) {
  let current = initial;
  const listeners = new Map<string, Set<() => void>>();
  const snapshots = new Map<string, EdgeRouteView>();
  return {
    read(id: string) {
      const route = current.routes.get(id);
      const old = snapshots.get(id);
      if (old && old.route === route && old.preview === current.preview) return old;
      const next = { route, preview: current.preview };
      snapshots.set(id, next);
      return next;
    },
    readObstacles: () => current.obstacles,
    subscribe(id: string, listener: () => void) {
      const set = listeners.get(id) ?? new Set<() => void>();
      listeners.set(id, set); set.add(listener);
      return () => { set.delete(listener); if (!set.size) { listeners.delete(id); snapshots.delete(id); } };
    },
    publish(next: RoutesValue) {
      const previous = current;
      current = next;
      if (previous.routes === next.routes && previous.preview === next.preview) return;
      for (const [id, set] of listeners)
        if (previous.preview !== next.preview || previous.routes.get(id) !== next.routes.get(id))
          for (const listener of set) listener();
      for (const id of snapshots.keys()) if (!listeners.has(id) && !next.routes.has(id)) snapshots.delete(id);
    },
  };
}
const RouteSubscriptions = createContext<ReturnType<typeof createRouteSubscriptions> | null>(null);
export function WireRouteSubscriptions({ value, children }: { value: RoutesValue; children: ReactNode }) {
  const [store] = useState(() => createRouteSubscriptions(value));
  useLayoutEffect(() => store.publish(value), [store, value]);
  return <RouteSubscriptions.Provider value={store}>{children}</RouteSubscriptions.Provider>;
}
export function useWireRoute(id: string) {
  const store = useContext(RouteSubscriptions);
  const subscribe = useCallback((listener: () => void) => store?.subscribe(id, listener) ?? (() => {}), [store, id]);
  const read = useCallback(() => store?.read(id) ?? emptyRouteView, [store, id]);
  const view = useSyncExternalStore(subscribe, read);
  return { ...view, readObstacles: store?.readObstacles ?? (() => emptyObstacles) };
}
function sameRoute(a: Route, b: Route) {
  return a.width === b.width && a.path === b.path &&
    a.points.length === b.points.length && a.points.every((p, i) => p.x === b.points[i].x && p.y === b.points[i].y) &&
    a.spans.length === b.spans.length && a.spans.every((span, i) => span.from === b.spans[i].from && span.to === b.spans[i].to);
}
export function useRoutes(edges: Wire[], preview = false, cached?: SettledRoutes) {
  const hasRoutes=edges.length>0;
  const selectGeometry=useMemo(()=>{
    let previous:ReactFlowState|undefined;
    let fields:GeometryField[]=emptyGeometry;
    return (state:ReactFlowState)=>{
      if(previous===state)return fields;
      // React Flow publishes camera transforms separately from setNodes and updateNodeInternals.
      // Measurements can mutate nodeLookup in place, so do not skip other notifications.
      const cameraOnly=previous&&state.transform!==previous.transform&&
        state.nodes===previous.nodes&&state.nodeLookup===previous.nodeLookup&&
        state.parentLookup===previous.parentLookup&&state.nodeOrigin===previous.nodeOrigin&&
        state.nodeExtent===previous.nodeExtent&&state.nodesInitialized===previous.nodesInitialized;
      previous=state;
      if(cameraOnly)return fields;
      const next=geometryFields(state);
      if(!sameFields(fields,next))fields=next;
      return fields;
    };
  },[hasRoutes]);
  const geometry = useStore(hasRoutes ? selectGeometry : noGeometry, sameFields);
  const previousEdges = useRef<RouteEdge[]>([]);
  if (edges.length !== previousEdges.current.length || !edges.every((edge, i) => {
    const previous = previousEdges.current[i];
    return edge.id === previous.id && edge.source === previous.source && edge.target === previous.target &&
      edge.data?.waypoints === previous.waypoints;
  })) previousEdges.current = edges.map(edge => ({ id: edge.id, source: edge.source, target: edge.target, waypoints: edge.data?.waypoints }));
  const requests = previousEdges.current;
  const obstacles = useMemo(() => {
    const boxes: GridObstacle[] = [];
    for (let i = 0; i < geometry.length; i += 5) boxes.push({ id: geometry[i] as string,
      left: geometry[i + 1] as number, top: geometry[i + 2] as number,
      right: geometry[i + 3] as number, bottom: geometry[i + 4] as number });
    return boxes;
  }, [geometry]);
  const input = useMemo<RouteInput>(() => ({ obstacles, edges: requests, width: laneWidthForHeat(0) }), [obstacles, requests]);
  const latest = useRef({ input, preview });
  useLayoutEffect(() => { latest.current = { input, preview }; }, [input, preview]);
  const settled = useRef<SettledRoutes | undefined>(undefined);
  const [computed, setComputed] = useState(cached);
  const matching = useMemo(() => !preview && computed && sameRouteInput(computed.input, input) ? computed : undefined,
    [preview, computed, input]);
  const client = useRef<ReturnType<typeof createRouteClient> | undefined>(undefined);
  useEffect(() => {
    const instance = createRouteClient((solved, routes) => {
      if (latest.current.input !== solved || latest.current.preview) return;
      const started = startPerformance();
      const previous = settled.current?.routes;
      if (previous) for (const [id, route] of routes) {
        const old = previous.get(id);
        if (old && sameRoute(old, route)) routes.set(id, old);
      }
      const result = { input: solved, routes, boxes: new Map(solved.obstacles.map(box => [box.id, box])) };
      settled.current = result; setComputed(result);
      finishPerformance("routes", started);
    });
    client.current = instance;
    return () => { instance.dispose(); client.current = undefined; };
  }, []);
  useEffect(() => {
    if (matching) settled.current = matching;
    if (!requests.length || preview || matching) client.current?.cancel();
    else client.current?.request(input);
  }, [input, preview, matching, requests.length]);
  return useMemo(() => {
    if (matching) return { routes: matching.routes, obstacles, preview: false, settled: matching };
    const started = startPerformance();
    const routes = new Map<string, Route>();
    const boxes = new Map(obstacles.map(box => [box.id, box]));
    // Keep stationary paths; moving endpoints use the same lightweight drag preview until the latest solve arrives.
    for (const edge of requests) {
      const from = boxes.get(edge.source), to = boxes.get(edge.target);
      const previous = settled.current?.routes.get(edge.id);
      const oldFrom = settled.current?.boxes.get(edge.source), oldTo = settled.current?.boxes.get(edge.target);
      const start = previous?.points[0], end = previous?.points.at(-1);
      if (!from || !to || !previous || !oldFrom || !oldTo || !start || !end) continue;
      const dx = from.left - oldFrom.left, dy = from.top - oldFrom.top;
      const tx = to.left - oldTo.left, ty = to.top - oldTo.top;
      if (dx === 0 && dy === 0 && tx === 0 && ty === 0) { routes.set(edge.id, previous); continue; }
      const points = [{ x: start.x + dx, y: start.y + dy }, { x: end.x + tx, y: end.y + ty }];
      routes.set(edge.id, { points, path: "M" + points[0].x + " " + points[0].y + "L" + points[1].x + " " + points[1].y,
        spans: [], width: previous.width });
    }
    finishPerformance("routes", started);
    return { routes, obstacles, preview: requests.length > 0, settled: undefined };
  }, [matching, input, obstacles, requests]);
}
export function clearWaypoint(point: GridPoint, obstacles: GridObstacle[]) {
  const x = Math.round(point.x / 20) * 20,
    y = Math.round(point.y / 20) * 20;
  for (let radius = 0; radius < 30; radius++)
    for (let dx = -radius; dx <= radius; dx++)
      for (let dy = -radius; dy <= radius; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const candidate = { x: x + dx * 20, y: y + dy * 20 };
        if (
          obstacles.every(
            (box) =>
              candidate.x <= box.left - 20 ||
              candidate.x >= box.right + 20 ||
              candidate.y <= box.top - 20 ||
              candidate.y >= box.bottom + 20,
          )
        )
          return candidate;
      }
  return { x, y };
}
