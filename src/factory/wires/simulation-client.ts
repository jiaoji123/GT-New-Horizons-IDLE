import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import type { PowerFlow } from "../energy/network-status";
import type { TransportCheckpoint } from "./transport-core";
import type { Expedition } from "../../exploration/world/world";
import { finishPerformance, performanceSession, recordPerformance, registerPerformanceGauge, startPerformance } from "../../performance/metrics";
import { runtimeNode, runtimeWire, runtimePatch, applyRuntimePatch, sameRuntimeNode, sameRuntimeEdge, sameRuntimeEdges, type NodeInput, type SimulationWireReply, type SimulationReply, type SimulationRequest } from "./simulation-protocol";

let workers = 0, failures = 0, rejected = 0;
let fullNodesSent = 0, deltaNodesSent = 0, edgesSent = 0;
const workerCounts = { foreground: 0, background: 0 };
registerPerformanceGauge("生产工作线程", () => workers);
registerPerformanceGauge("前台生产工作线程", () => workerCounts.foreground);
registerPerformanceGauge("后台工厂工作线程", () => workerCounts.background);
registerPerformanceGauge("生产线程降级次数", () => failures);
registerPerformanceGauge("生产线程过期事务次数", () => rejected);

registerPerformanceGauge("生产线程发送完整节点累计", () => fullNodesSent);
registerPerformanceGauge("生产线程发送节点差量累计", () => deltaNodesSent);
registerPerformanceGauge("生产线程发送连线记录累计", () => edgesSent);

type World = { nodes: BoardNode[]; edges: Wire[] };
type Mirror = World & { checkpoint: TransportCheckpoint; flows?: Map<string, PowerFlow> };
export type SimulationJob = World & {
  scope: string; checkpoint: TransportCheckpoint; dt: number; steps: number; budgetMs?: number;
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
  let mirrors = new Map<string, Mirror>();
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
      worker.onmessage = ({ data }: MessageEvent<SimulationWireReply>) => {
        const pending = job;
        if (!pending || pending.id !== data.id || disposed) return;
        if ("error" in data) { fail(); return; }
        window.clearTimeout(timer);
        timer = 0;
        const started = startPerformance();
        try {
          if (pending.session !== null && pending.session === performanceSession())
            recordPerformance("simulationWorker", data.milliseconds);
          const inputs = new Map(pending.worlds.map(world => [world.scope, world]));
          const results = data.results.map(result => {
            const input = inputs.get(result.scope);
            if (!input) throw new Error("未知生产线程范围");
            const checkpoint = result.checkpoint ? applyRuntimePatch(input.checkpoint, result.checkpoint) as TransportCheckpoint : input.checkpoint;
            const previousFlows = mirrors.get(result.scope)?.flows;
            const flows = result.flows ? applyRuntimePatch(previousFlows, result.flows) as Map<string, PowerFlow> : previousFlows ?? new Map<string, PowerFlow>();
            return { ...result, checkpoint, flows };
          });
          const committed = pending.commit({ ...data, results });
          if (disposed || job !== pending) return;
          acceptPrevious = committed !== undefined;
          if (!acceptPrevious) rejected++;
          const byScope = new Map(results.map(result => [result.scope, result]));
          mirrors = new Map(pending.worlds.map((world) => [world.scope, {
            nodes: committed?.nodes.get(world.scope) ?? world.nodes, edges: world.edges,
            checkpoint: committed ? byScope.get(world.scope)!.checkpoint : world.checkpoint,
            // Flow snapshots are transport-only; both sides advance even when the game rejects a proposal.
            flows: byScope.get(world.scope)?.flows,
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
            const orderChanged = !previous || previous.nodes.length !== world.nodes.length ||
              world.nodes.some((node, i) => node.id !== previous.nodes[i].id);
            const old = orderChanged ? new Map(previous?.nodes.map(node => [node.id, node])) : undefined;
            const nodes: NodeInput[] = [];
            for (let i = 0; i < world.nodes.length; i++) {
              const node = world.nodes[i];
              const before = old ? old.get(node.id) : previous?.nodes[i];
              if (!before || before.type !== node.type || before.board !== node.board) {
                nodes.push({ id: node.id, node: runtimeNode(node) });
              } else if (!sameRuntimeNode(before, node)) {
                const data = runtimePatch(before.data, node.data);
                const meter = runtimePatch(before.productionMeter, node.productionMeter);
                if (data || meter) nodes.push({ id: node.id, data, meter });
              }
            }
            let edges: Wire[] | undefined, edgeOrder: string[] | undefined;
            if (!previous || !sameRuntimeEdges(previous.edges, world.edges)) {
              const edgeOrderChanged = !previous || previous.edges.length !== world.edges.length ||
                world.edges.some((edge, i) => edge.id !== previous.edges[i].id);
              if (edgeOrderChanged) edgeOrder = world.edges.map(edge => edge.id);
              const oldEdges = edgeOrderChanged ? new Map(previous?.edges.map(edge => [edge.id, edge])) : undefined;
              edges = world.edges.filter((edge, i) => {
                const before = oldEdges ? oldEdges.get(edge.id) : previous?.edges[i];
                return !before || !sameRuntimeEdge(before, edge);
              }).map(runtimeWire);
            }
            return {
              scope: world.scope,
              order: orderChanged ? world.nodes.map((node) => node.id) : undefined,
              nodes,
              edgeOrder, edges,
              checkpoint: runtimePatch(previous?.checkpoint, world.checkpoint), dt: world.dt, steps: world.steps, budgetMs: world.budgetMs,
              activeBoard: world.activeBoard, background: world.background,
            };
          }),
        };
        worker!.postMessage(input);
        for (const scope of input.jobs) {
          for (const node of scope.nodes) {
            if ("node" in node) fullNodesSent++; else deltaNodesSent++;
          }
          edgesSent += scope.edges?.length ?? 0;
        }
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
