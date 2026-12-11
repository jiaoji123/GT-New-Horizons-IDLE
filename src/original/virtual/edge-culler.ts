/**
 * ONLY THE WIRES ON OR NEAR THE SCREEN NEED DRAWING.
 *
 * A wire is 7-8 elements and a React Flow wrapper, and its hit area is hit-test work for the browser whether it
 * is on screen or not. This picks the wires worth mounting: those whose box (the two cards and, when the router
 * has already routed the wire, its whole route) meets the camera's rectangle grown a little. Nothing here reads
 * the DOM, and the routes themselves stay a function of the cards' published boxes (grid-edge-router), so what
 * is mounted never changes where a wire goes.
 */

export type VRect = { x: number; y: number; w: number; h: number };
const grow = (rect: VRect, margin: number): VRect => ({
  x: rect.x - margin, y: rect.y - margin, w: rect.w + margin * 2, h: rect.h + margin * 2,
});

export interface CullableEdge {
  id: string;
  source: string;
  target: string;
  selected?: boolean;
}

export type RoutePoints = ReadonlyArray<{ x: number; y: number }>;

/** The box of a route, kept per points array (a route is rebuilt, never edited, so identity is the key). */
const routeBoxes = new WeakMap<object, VRect | null>();

export function routeBox(points: RoutePoints | undefined): VRect | undefined {
  if (!points || points.length === 0) return undefined;
  const cached = routeBoxes.get(points);
  if (cached !== undefined) return cached ?? undefined;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const point of points) {
    if (point.x < x0) x0 = point.x;
    if (point.x > x1) x1 = point.x;
    if (point.y < y0) y0 = point.y;
    if (point.y > y1) y1 = point.y;
  }
  const box = Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  routeBoxes.set(points, box);
  return box ?? undefined;
}

/**
 * The edges to mount, in their original order. `boxOf` is a card's published box; an edge with an end that has no
 * measured box is left out (React Flow cannot draw it yet either). `routeOf` gives the route the router found, if
 * any; without one the wire's box is the two cards' union grown by `detour` px for the way round obstacles.
 *
 * Plain numbers throughout: this runs on every camera step over every wire of the plan (2,400 of them were 3 ms of
 * allocation a step when each wire built three rectangles).
 */
export function selectVisibleEdges<E extends CullableEdge>(
  edges: readonly E[],
  view: VRect,
  options: {
    margin: number;
    /** Wires already mounted stay until they are out of this larger reach (the camera's rectangle grown by it). */
    keepMargin?: number;
    kept?: ReadonlySet<string>;
    detour: number;
    boxOf: (cardId: string) => VRect | undefined;
    routeOf?: (edgeId: string) => RoutePoints | undefined;
    alwaysIds?: ReadonlySet<string>;
  },
): E[] {
  const reach = grow(view, options.margin);
  const keepReach = options.keepMargin !== undefined && options.kept ? grow(view, options.keepMargin) : undefined;
  const kept = options.kept;
  const rx0 = reach.x;
  const ry0 = reach.y;
  const rx1 = reach.x + reach.w;
  const ry1 = reach.y + reach.h;
  const kx0 = keepReach ? keepReach.x : 0;
  const ky0 = keepReach ? keepReach.y : 0;
  const kx1 = keepReach ? keepReach.x + keepReach.w : 0;
  const ky1 = keepReach ? keepReach.y + keepReach.h : 0;
  const shown: E[] = [];
  for (const edge of edges) {
    if (edge.selected || options.alwaysIds?.has(edge.id)) {
      shown.push(edge);
      continue;
    }
    const a = options.boxOf(edge.source);
    const b = options.boxOf(edge.target);
    if (!a || !b || !(a.w > 0) || !(b.w > 0)) continue;
    let x0 = a.x < b.x ? a.x : b.x;
    let y0 = a.y < b.y ? a.y : b.y;
    let x1 = a.x + a.w > b.x + b.w ? a.x + a.w : b.x + b.w;
    let y1 = a.y + a.h > b.y + b.h ? a.y + a.h : b.y + b.h;
    // Stroke, arrow and hops reach a little past the route; an unrouted wire may detour round obstacles.
    let pad = options.detour;
    const route = routeBox(options.routeOf?.(edge.id));
    if (route) {
      if (route.x < x0) x0 = route.x;
      if (route.y < y0) y0 = route.y;
      if (route.x + route.w > x1) x1 = route.x + route.w;
      if (route.y + route.h > y1) y1 = route.y + route.h;
      pad = 40;
    }
    x0 -= pad;
    y0 -= pad;
    x1 += pad;
    y1 += pad;
    const wide = keepReach !== undefined && kept!.has(edge.id);
    if (wide ? x0 < kx1 && x1 > kx0 && y0 < ky1 && y1 > ky0 : x0 < rx1 && x1 > rx0 && y0 < ry1 && y1 > ry0) shown.push(edge);
  }
  return shown;
}
/** Immutable spatial tree for camera culling. A long wire occupies one leaf,
 * rather than every grid cell it crosses. Geometry is indexed only when the
 * endpoints/routes change, never for a camera transform. */
type EdgeBounds = { id: string; box: VRect };
type EdgeTree = { box: VRect; entries: EdgeBounds[] } | { box: VRect; left: EdgeTree; right: EdgeTree };
const overlaps = (a: VRect, b: VRect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function union(a: VRect, b: VRect): VRect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}
function edgeTree(entries: EdgeBounds[]): EdgeTree | undefined {
  if (!entries.length) return;
  const box = entries.reduce((bounds, entry) => union(bounds, entry.box), entries[0].box);
  if (entries.length <= 12) return { box, entries };
  const horizontal = box.w >= box.h;
  entries.sort((a, b) => horizontal
    ? a.box.x + a.box.w / 2 - b.box.x - b.box.w / 2
    : a.box.y + a.box.h / 2 - b.box.y - b.box.h / 2);
  const middle = Math.floor(entries.length / 2);
  return { box, left: edgeTree(entries.slice(0, middle))!, right: edgeTree(entries.slice(middle))! };
}
export function createEdgeVisibilityIndex<E extends CullableEdge>(edges: readonly E[], options: {
  detour: number;
  boxOf: (cardId: string) => VRect | undefined;
  routeOf?: (edgeId: string) => RoutePoints | undefined;
}) {
  const always = new Set<string>();
  const entries: EdgeBounds[] = [];
  for (const edge of edges) {
    const a = options.boxOf(edge.source), b = options.boxOf(edge.target);
    if (edge.selected || !a || !b) { always.add(edge.id); continue; }
    if (!(a.w > 0) || !(b.w > 0)) continue;
    const route = routeBox(options.routeOf?.(edge.id));
    const endpoints = union(a, b);
    const box = grow(route ? union(endpoints, route) : endpoints, route ? 40 : options.detour);
    // Bad geometry must never cause a visible wire to disappear.
    if (![box.x, box.y, box.w, box.h].every(Number.isFinite)) { always.add(edge.id); continue; }
    entries.push({ id: edge.id, box });
  }
  const tree = edgeTree(entries);
  return {
    query(view: VRect, margin: number, keepMargin: number, kept?: ReadonlySet<string>) {
      const shown = new Set(always);
      const reach = grow(view, margin), keepReach = grow(view, Math.max(margin, keepMargin));
      const search = kept ? keepReach : reach;
      const walk = (node?: EdgeTree) => {
        if (!node || !overlaps(node.box, search)) return;
        if ("entries" in node) {
          for (const entry of node.entries)
            if (overlaps(entry.box, kept?.has(entry.id) ? keepReach : reach)) shown.add(entry.id);
        } else { walk(node.left); walk(node.right); }
      };
      walk(tree);
      return shown;
    },
  };
}
