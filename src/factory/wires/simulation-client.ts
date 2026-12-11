import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import type { TransportCheckpoint } from "./transport-core";
import type { Expedition } from "../../exploration/world/world";
import { finishPerformance, performanceSession, recordPerformance, registerPerformanceGauge, startPerformance } from "../../performance/metrics";
import { runtimeNode, runtimeWire, runtimePatch, sameRuntimeNode, sameRuntimeEdges, type SimulationReply, type SimulationRequest } from "./simulation-protocol";

let workers = 0, failures = 0, rejected = 0;
const workerCounts = { foreground: 0, background: 0 };
registerPerformanceGauge("生产工作线程", () => workers);
registerPerformanceGauge("前台生产工作线程", () => workerCounts.foreground);
registerPerformanceGauge("后台工厂工作线程", () => workerCounts.background);
registerPerformanceGauge("生产线程降级次数", () => failures);
registerPerformanceGauge("生产线程过期事务次数", () => rejected);

type World = { nodes: BoardNode[]; edges: Wire[] };
export type SimulationJob = World & {
  scope: string; checkpoint: TransportCheckpoint; dt: number; steps: number;
  activeBoard: string; background: boolean;
};
type Result = Exclude<SimulationReply, { error: string }>;
type Commit = { nodes: Map<string, BoardNode[]>; mining?: Expedition };
type Job = { id: number; worlds: SimulationJob[]; mining?: Expedition; session: number | null;
  commit: (reply: Result) => Commit | undefined; fail: () => void };

/** One in-flight transaction per client. A background client batches all factories
 * into one worker and keeps a separate runtime mirror/checkpoint for each scope. */
export function createSimulationClient(kind: keyof typeof workerCounts = "foreground") {
  let worker: Worker | undefined;
  let mirrors = new Map<string, World>();
  let terrain: Expedition | undefined;
  let acceptPrevious = false, disabled = false, disposed = false, serial = 0, timer = 0;
  let job: Job | undefined;
  const stop = () => {
    window.clearTimeout(timer);
    timer = 0;
    if (worker) { worker.terminate(); workers--; workerCounts[kind]--; }
    worker = undefined;
    mirrors.clear();
    terrain = undefined;
    acceptPrevious = false;
    job = undefined;
  };
  const fail = () => {
    const previous = job;
    stop();
    if (!disabled) failures++;
    disabled = true;
    previous?.fail();
  };
  const ensure = () => {
    if (worker) return true;
    if (disabled || disposed) return false;
    try {
      worker = new Worker(new URL("./simulation.worker.ts", import.meta.url), { type: "module" });
      workers++;
      workerCounts[kind]++;
      worker.onerror = (event) => { event.preventDefault(); fail(); };
      worker.onmessageerror = fail;
      worker.onmessage = ({ data }: MessageEvent<SimulationReply>) => {
        const pending = job;
        if (!pending || pending.id !== data.id || disposed) return;
        if ("error" in data) { fail(); return; }
        window.clearTimeout(timer);
        timer = 0;
        const started = startPerformance();
        try {
          if (pending.session !== null && pending.session === performanceSession())
            recordPerformance("simulationWorker", data.milliseconds);
          const committed = pending.commit(data);
          if (disposed || job !== pending) return;
          acceptPrevious = committed !== undefined;
          if (!acceptPrevious) rejected++;
          mirrors = new Map(pending.worlds.map((world) => [world.scope, {
            nodes: committed?.nodes.get(world.scope) ?? world.nodes, edges: world.edges,
          }]));
          terrain = committed ? committed.mining : pending.mining;
          job = undefined;
        } catch {
          fail();
        } finally { finishPerformance("simulationMessage", started); }
      };
      return true;
    } catch {
      fail();
      return false;
    }
  };
  return {
    get pending() { return !!job; },
    get available() { return !disabled && !disposed; },
    request(worlds: SimulationJob[], mining: Expedition | undefined, commit: Job["commit"], onFail: Job["fail"]) {
      if (job || !ensure()) return false;
      const started = startPerformance();
      const id = ++serial;
      job = { id, worlds, mining, session: performanceSession(), commit, fail: onFail };
      try {
        const input: SimulationRequest = {
          id, acceptPrevious, mining: runtimePatch(terrain, mining),
          jobs: worlds.map((world) => {
            const previous = mirrors.get(world.scope);
            const old = new Map(previous?.nodes.map((node) => [node.id, node]));
            const orderChanged = !previous || previous.nodes.length !== world.nodes.length ||
              world.nodes.some((node, i) => node.id !== previous.nodes[i].id);
            return {
              scope: world.scope,
              order: orderChanged ? world.nodes.map((node) => node.id) : undefined,
              nodes: world.nodes.filter((node) => {
                const before = old.get(node.id);
                return !before || !sameRuntimeNode(before, node);
              }).map(runtimeNode),
              edges: !previous || !sameRuntimeEdges(previous.edges, world.edges) ? world.edges.map(runtimeWire) : undefined,
              checkpoint: world.checkpoint, dt: world.dt, steps: world.steps,
              activeBoard: world.activeBoard, background: world.background,
            };
          }),
        };
        worker!.postMessage(input);
        timer = window.setTimeout(fail, 10_000);
        return true;
      } catch {
        fail();
        return false;
      } finally { finishPerformance("simulationMessage", started); }
    },
    cancel() { stop(); },
    dispose() { disposed = true; stop(); },
  };
}
