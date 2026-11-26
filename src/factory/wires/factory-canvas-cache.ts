import type { GridObstacle } from "../../original/grid-edge-router";
import type { Route, RouteInput } from "./route-layout";

export type SettledRoutes = { input: RouteInput; routes: Map<string, Route>; boxes: Map<string, GridObstacle> };

export class FactoryCanvasCache {
  private entries = new Map<string, SettledRoutes | undefined>();

  has(id: string) { return this.entries.has(id); }

  routes(id: string) { return this.entries.get(id); }

  remember(id: string, routes?: SettledRoutes) {
    this.entries.delete(id);
    this.entries.set(id, routes);
    if (this.entries.size > 3) {
      const oldest = this.entries.keys().next();
      if (!oldest.done) this.entries.delete(oldest.value);
    }
  }

  retain(open: Record<string, number>) {
    for (const id of this.entries.keys()) {
      if (!Object.hasOwn(open, id)) this.entries.delete(id);
    }
  }
}
