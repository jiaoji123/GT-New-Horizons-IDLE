import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import type { TransportCheckpoint } from "./transport-core";
import { finishPerformance, performanceSession, recordPerformance, registerPerformanceGauge, startPerformance } from "../../performance/metrics";
import { runtimeNode, runtimeWire, sameRuntimeNode, sameRuntimeEdges, type SimulationReply, type SimulationRequest } from "./simulation-protocol";

let workers = 0, failures = 0, rejected = 0;
registerPerformanceGauge("生产工作线程", () => workers);
registerPerformanceGauge("生产线程降级次数", () => failures);
registerPerformanceGauge("生产线程过期事务次数", () => rejected);

type World = { nodes: BoardNode[]; edges: Wire[] };
type Result = Exclude<SimulationReply, { error: string }>;
type Job = { id: number; world: World; session: number | null;
  commit: (reply: Result) => BoardNode[] | undefined; fail: () => void };

/** One in-flight transaction. No backlog; only committed proposals become the next mirror. */
export function createSimulationClient() {
  let worker: Worker | undefined;
  let mirror: World | undefined;
  let acceptPrevious = false, disabled = false, disposed = false, serial = 0, timer = 0;
  let job: Job | undefined;
  const stop = () => {
    window.clearTimeout(timer);
    timer = 0;
    if (worker) { worker.terminate(); workers--; }
    worker = undefined;
    mirror = undefined;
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
          mirror = { nodes: committed ?? pending.world.nodes, edges: pending.world.edges };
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
    request(world: World, checkpoint: TransportCheckpoint, dt: number, steps: number, activeBoard: string,
      commit: Job["commit"], onFail: Job["fail"]) {
      if (job || !ensure()) return false;
      const started = startPerformance();
      const previous = mirror;
      const old = new Map(previous?.nodes.map((node) => [node.id, node]));
      const orderChanged = !previous || previous.nodes.length !== world.nodes.length ||
        world.nodes.some((node, i) => node.id !== previous.nodes[i].id);
      const nodes = world.nodes.filter((node) => {
        const before = old.get(node.id);
        return !before || !sameRuntimeNode(before, node);
      }).map(runtimeNode);
      const id = ++serial;
      job = { id, world, session: performanceSession(), commit, fail: onFail };
      const input: SimulationRequest = { id, acceptPrevious,
        order: orderChanged ? world.nodes.map((node) => node.id) : undefined, nodes,
        edges: !previous || !sameRuntimeEdges(previous.edges, world.edges) ? world.edges.map(runtimeWire) : undefined,
        checkpoint, dt, steps, activeBoard };
      try {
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
