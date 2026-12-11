import { applyRuntimePatch, runtimePatch } from "./runtime-patch";
import { IncrementalRouter } from "../../original/incremental-router";
import { calculateRouteLayout, type Route, type RouteInput, type RouteReply } from "./route-layout";
import { finishPerformance, performanceSession, recordPerformance, registerPerformanceGauge, startPerformance } from "../../performance/metrics";

let liveWorkers = 0, fallbacks = 0;
registerPerformanceGauge("路由工作线程", () => liveWorkers);
registerPerformanceGauge("路由后台降级次数", () => fallbacks);

type Job = { id: number; input: RouteInput; session: number | null };
/** At most one running job and one replacement; fast edits never build a worker message queue. */
export function createRouteClient(accept: (input: RouteInput, routes: Map<string, Route>) => void) {
  let worker: Worker | undefined;
  let fallback: IncrementalRouter | undefined;
  let mirrorInput: RouteInput | undefined, mirrorRoutes: Map<string, Route> | undefined;
  let queued: Job | undefined, running: Job | undefined;
  let sequence = 0, disposed = false, timer = 0;
  const finish = (job: Job, routes: Map<string, Route>, milliseconds: number, background: boolean) => {
    running = undefined;
    if (!disposed && job.session !== null && job.session === performanceSession())
      recordPerformance(background ? "routeWorker" : "routes", milliseconds);
    if (!disposed && job.id === sequence) {
      accept(job.input, routes);
    }
    pump();
  };
  const failWorker = () => {
    if (worker) { worker.terminate(); liveWorkers--; fallbacks++; }
    worker = undefined;
    mirrorInput = mirrorRoutes = undefined;
    queued ??= running?.id === sequence ? running : undefined;
    running = undefined;
    pump();
  };
  const pump = () => {
    if (disposed || running || !queued) return;
    const job = queued; queued = undefined; running = job;
    if (worker) {
      const started = startPerformance();
      try { worker.postMessage({ id: job.id, input: runtimePatch(mirrorInput, job.input) }); mirrorInput = job.input; }
      catch { failWorker(); }
      finally { finishPerformance("routes", started); }
      return;
    }
    // Unsupported workers retain the original algorithm, scheduled after the current commit.
    timer = window.setTimeout(() => {
      timer = 0;
      if (disposed) return;
      if (job.id !== sequence) { running = undefined; pump(); return; }
      const started = performance.now();
      let routes: Map<string, Route>;
      try { routes = calculateRouteLayout(fallback ??= new IncrementalRouter(), job.input); }
      catch { fallback = undefined; routes = new Map(); }
      finish(job, routes, performance.now() - started, false);
    }, 0);
  };
  try {
    worker = new Worker(new URL("./routes.worker.ts", import.meta.url), { type: "module" });
    liveWorkers++;
    worker.onmessage = ({ data }: MessageEvent<RouteReply>) => {
      const job = running;
      if (disposed || !job || job.id !== data.id) return;
      if ("error" in data) { failWorker(); return; }
      try {
        // Even stale results advance the wire-level mirror; only current results
        // are published to the canvas by finish().
        if (data.routes) mirrorRoutes = applyRuntimePatch(mirrorRoutes, data.routes) as Map<string, Route>;
        if (!mirrorRoutes) throw new Error("路由结果基线缺失");
      } catch { failWorker(); return; }
      finish(job, mirrorRoutes, data.milliseconds, true);
    };
    worker.onerror = event => { event.preventDefault(); failWorker(); };
    worker.onmessageerror = failWorker;
  } catch { worker = undefined; fallbacks++; }
  return {
    request(input: RouteInput) {
      queued = { id: ++sequence, input, session: performanceSession() };
      pump();
    },
    cancel() { sequence++; queued = undefined; },
    dispose() {
      disposed = true; window.clearTimeout(timer);
      if (worker) { worker.terminate(); liveWorkers--; }
      worker = undefined; queued = running = undefined; fallback = undefined;
      mirrorInput = mirrorRoutes = undefined;
    },
  };
}
