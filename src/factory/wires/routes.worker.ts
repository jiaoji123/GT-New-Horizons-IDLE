import { IncrementalRouter } from "../../original/incremental-router";
import { calculateRouteLayout, type RouteReply, type RouteRequest } from "./route-layout";

const router = new IncrementalRouter();
self.onmessage = ({ data }: MessageEvent<RouteRequest>) => {
  try {
    const started = performance.now();
    const routes = calculateRouteLayout(router, data.input);
    self.postMessage({ id: data.id, routes, milliseconds: performance.now() - started } satisfies RouteReply);
  } catch (error) {
    self.postMessage({ id: data.id, error: error instanceof Error ? error.message : "路由计算失败" } satisfies RouteReply);
  }
};
