import { IncrementalRouter } from "../../original/incremental-router";
import { calculateRouteLayout, type RouteReply, type RouteRequest, type RouteInput, type Route } from "./route-layout";

import { applyRuntimePatch, runtimePatch } from "./runtime-patch";

const router = new IncrementalRouter();
let input: RouteInput | undefined;
let previous: Map<string, Route> | undefined;
self.onmessage = ({ data }: MessageEvent<RouteRequest>) => {
  try {
    const started = performance.now();
    if (data.input) input = applyRuntimePatch(input, data.input) as RouteInput;
    if (!input) throw new Error("路由输入基线缺失");
    const routes = calculateRouteLayout(router, input);
    self.postMessage({ id: data.id, routes: runtimePatch(previous, routes), milliseconds: performance.now() - started } satisfies RouteReply);
    previous = routes;
  } catch (error) {
    self.postMessage({ id: data.id, error: error instanceof Error ? error.message : "路由计算失败" } satisfies RouteReply);
  }
};
