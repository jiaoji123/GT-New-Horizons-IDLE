import type { RuntimePatch } from "./runtime-patch";
import { IncrementalRouter } from "../../original/incremental-router";
import { DEFAULT_ROUTER_TUNING } from "../../original/router-tuning";
import { cardRimDocks, type GridObstacle, type GridPoint, type GridRouteRequest } from "../../original/grid-edge-router";
import { buildHoppedPath, type HopCrossedSegment, type HopSpan } from "../../original/wire-hops";

export type RouteEdge = { id: string; source: string; target: string; waypoints?: GridPoint[] };
export type Route = { points: GridPoint[]; path: string; spans: HopSpan[]; width: number };
export type RouteInput = { obstacles: GridObstacle[]; edges: RouteEdge[]; width: number };
export type RouteReply = { id: number; routes?: RuntimePatch; milliseconds: number } | { id: number; error: string };
export type RouteRequest = { id: number; input?: RuntimePatch };

/** The original solver, tuning, negotiation and hop order run together in either execution environment. */
export function calculateRouteLayout(router: IncrementalRouter, input: RouteInput): Map<string, Route> {
  const { obstacles, edges, width } = input;
  const byId = new Map(obstacles.map(box => [box.id, box]));
  const jobs: GridRouteRequest[] = edges.flatMap((edge, order) => {
    const from = byId.get(edge.source), to = byId.get(edge.target);
    return from && to ? [{ edgeId: edge.id, order, sources: cardRimDocks(from), targets: cardRimDocks(to),
      sourceCardId: from.id, targetCardId: to.id, strokeWidth: width, waypoints: edge.waypoints }] : [];
  });
  const routes = new Map<string, Route>();
  if (!jobs.length) { router.reset(); return routes; }
  const solved = router.solve(obstacles, jobs, DEFAULT_ROUTER_TUNING, { thorough: true });
  const crossed: HopCrossedSegment[] = [];
  for (const edge of edges) {
    const route = solved.get(edge.id);
    if (!route) continue;
    routes.set(edge.id, { points: route.points, width, ...buildHoppedPath(route.points, crossed, width) });
    for (let i = 1; i < route.points.length; i++) crossed.push({ start: route.points[i - 1], end: route.points[i], width });
  }
  return routes;
}
