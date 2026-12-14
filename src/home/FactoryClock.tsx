import { useEffect } from "react";
import { useMachineCatalog } from "../factory/machines/useMachineCatalog";
import { flushSync } from "react-dom";
import { getInventory, setInventory } from "../inventory/store";
import { isWorldPaused, readSaveState, transferBetweenFactories, updateBackgroundFactories, useSaveSelection } from "../saves/store";
import { hasLiveFactoryLinks } from "../factory/links/runtime";
import { MAIN_BOARD } from "../factory/packs/pack-core";
import { factorySpeed, recordFactorySpeed } from "../factory/board/factory-speed";
import { factoryBatch, runSimulationSteps } from "../factory/wires/simulation-speed";
import { createTransportStepper } from "../factory/wires/transport-core";
import { TRANSPORT_INTERVAL_MS } from "../factory/wires/transport-clock";
import { createSimulationClient } from "../factory/wires/simulation-client";
import { applyNodeDeltas, applyRuntimePatch, sameRuntimeNodes, sameRuntimeEdges } from "../factory/wires/simulation-protocol";
import { acquireMiningTransaction, releaseMiningTransaction, hasBoundMining, miningSnapshot,
  sameMiningSnapshot, mergeMiningLedger } from "../factory/wires/mining-transaction";
import { boundMining } from "../factory/resource-cards/veins/bound-vein";
import { manualVeinJob, stopManualVein } from "../factory/resource-cards/veins/manual-vein";
import { startPerformance, finishPerformance } from "../performance/metrics";
import type { BoardNode } from "../factory/board/node-types";
import type { Wire } from "../factory/wires/model";
import type { Expedition } from "../exploration/world/world";
import type { FactoryPlan } from "../saves/codec";

const BACKGROUND_STEPS = 2;
const EMPTY_EDGES: Wire[] = [];
const edgesOf = (plan: FactoryPlan) => plan.board.edges ?? EMPTY_EDGES;
const savedLinksExist = (state: ReturnType<typeof readSaveState>) =>
  hasLiveFactoryLinks() || state.factories.some((plan) => plan.board.nodes.some((node) => node.type === "factoryLink"));
const backgroundPlans = (state: ReturnType<typeof readSaveState>) =>
  state.factories.filter((plan) => plan.id !== state.factoryId);
function samePlans(before: FactoryPlan[], after: FactoryPlan[]) {
  return before.length === after.length && before.every((plan, i) =>
    plan.id === after[i].id && sameRuntimeNodes(plan.board.nodes, after[i].board.nodes) &&
    sameRuntimeEdges(edgesOf(plan), edgesOf(after[i])));
}

/** One worker for all background factories; foreground retains its separate
 * worker. The shared mining gate serializes only batches touching the ledger. */
export function FactoryClock() {
  // HOME can simulate without ever mounting a canvas or machine card.
  useMachineCatalog();
  const id = useSaveSelection((state) => state.id);
  useEffect(() => {
    const steppers = new Map<string, ReturnType<typeof createTransportStepper>>();
    const client = createSimulationClient("background");
    const token = {};
    let last = performance.now(), forceLocalNext = false, disposed = false;
    let inFlight: { factoryId: string | null; revision: number; previousLast: number } | undefined;
    const stepperFor = (scope: string) => {
      let stepper = steppers.get(scope);
      if (!stepper) { stepper = createTransportStepper(); steppers.set(scope, stepper); }
      return stepper;
    };
    const timer = window.setInterval(() => {
      const start = startPerformance();
      let acquired = false;
      try {
        const now = performance.now(), dt = Math.min(1, (now - last) / 1000);
        if (isWorldPaused() || document.hidden || readSaveState().id !== id) {
          last = now;
          client.cancel();
          inFlight = undefined;
          releaseMiningTransaction(token);
          for (const stepper of steppers.values()) stepper.pause();
          forceLocalNext = false;
          return;
        }
        if (client.pending) {
          const state = readSaveState();
          if (inFlight && (state.factoryId !== inFlight.factoryId || state.revision !== inFlight.revision)) {
            client.cancel();
            releaseMiningTransaction(token);
            last = inFlight.previousLast;
            inFlight = undefined;
          }
          return;
        }
        if (!dt) { last = now; return; }
        const current = readSaveState();
        const plansBeforeExchange = backgroundPlans(current);
        const usesMining = plansBeforeExchange.some((plan) => hasBoundMining(plan.board.nodes));
        const sharesWorld = usesMining || savedLinksExist(current);
        if (sharesWorld && !acquireMiningTransaction(token)) return;
        acquired = sharesWorld;
        if (!sharesWorld) releaseMiningTransaction(token);
        const previousLast = last;
        last = now;
        // Cross-factory exchange remains authoritative on the main thread.
        // Run once before the batch, never repeatedly on an in-flight snapshot.
        transferBetweenFactories();
        const saved = readSaveState(), plans = backgroundPlans(saved);
        const included = new Set(plans.map((plan) => plan.id));
        for (const key of steppers.keys()) if (!included.has(key)) steppers.delete(key);
        if (!plans.some((plan) => plan.board.nodes.length)) {
          client.cancel();
          releaseMiningTransaction(token);
          return;
        }
        const manual = manualVeinJob();
        const hasManual = !!manual && plans.some((plan) => plan.board.nodes.some((node) => node.id === manual.id));
        const tryWorker = client.available && !hasManual && !forceLocalNext;
        forceLocalNext = false;
        if (hasManual) client.cancel();
        const batches = new Map(plans.map((plan) => {
          const rate = factorySpeed(saved, plan.id);
          return [plan.id, { rate, ...factoryBatch(dt, BACKGROUND_STEPS, rate) }] as const;
        }));
        if (tryWorker) {
          const terrain = usesMining ? miningSnapshot(getInventory().expedition) : undefined;
          const jobs = plans.map((plan) => ({
            scope: plan.id, nodes: plan.board.nodes, edges: edgesOf(plan),
            checkpoint: stepperFor(plan.id).checkpoint(),
            dt: batches.get(plan.id)!.dt, steps: batches.get(plan.id)!.steps,
            budgetMs: batches.get(plan.id)!.rate > 1 ? 12 : undefined,
            activeBoard: MAIN_BOARD, background: true,
          }));
          inFlight = { factoryId: saved.factoryId, revision: saved.revision, previousLast };
          const sent = client.request(jobs, terrain, (reply) => {
            const commitStart = startPerformance();
            try {
              const reject = () => {
                last = previousLast;
                forceLocalNext = true;
                return undefined;
              };
              if (disposed || isWorldPaused() || document.hidden) return;
              const latest = readSaveState(), latestPlans = backgroundPlans(latest);
              if (latest.id !== saved.id || latest.revision !== saved.revision || latest.factoryId !== saved.factoryId) {
                last = previousLast;
                return;
              }
              if (latestPlans.some((plan) => factorySpeed(latest, plan.id) !== batches.get(plan.id)?.rate)) return;
              const currentManual = manualVeinJob();
              const expedition = getInventory().expedition;
              if ((currentManual && latestPlans.some((plan) => plan.board.nodes.some((node) => node.id === currentManual.id))) ||
                  !samePlans(plans, latestPlans) ||
                  (usesMining && !sameMiningSnapshot(terrain, miningSnapshot(expedition)))) return reject();
              const results = new Map(reply.results.map((result) => [result.scope, result]));
              if (results.size !== latestPlans.length || reply.results.length !== latestPlans.length)
                throw new Error("后台模拟工厂范围无效");
              const nodes = new Map<string, BoardNode[]>();
              for (const plan of latestPlans) {
                const result = results.get(plan.id);
                if (!result) throw new Error("后台模拟结果缺少工厂");
                nodes.set(plan.id, applyNodeDeltas(plan.board.nodes, result.changes));
              }
              const proposed = reply.mining ? applyRuntimePatch(terrain, reply.mining) as Expedition | undefined : terrain;
              if (reply.mining && (!usesMining || !expedition || !proposed)) throw new Error("后台矿储事务缺少世界");
              const nextExpedition = expedition && proposed ? mergeMiningLedger(expedition, proposed) : expedition;
              // All factories and their shared ledger are validated first; publish
              // them together without yielding to any other game clock.
              if (nextExpedition !== expedition || latestPlans.some((plan) => nodes.get(plan.id) !== plan.board.nodes)) flushSync(() => {
                updateBackgroundFactories((plan) => {
                  const next = nodes.get(plan.id);
                  return next && next !== plan.board.nodes ? { ...plan.board, nodes: next } : plan.board;
                });
                if (nextExpedition !== expedition) setInventory((bag) => ({ ...bag, expedition: nextExpedition }));
              });
              for (const [scope, result] of results) {
                stepperFor(scope).restore(result.checkpoint);
                const batch = batches.get(scope)!;
                recordFactorySpeed(saved, scope, (now - previousLast) / 1000,
                  batch.dt * result.stepsCompleted / batch.steps);
              }
              return { nodes, mining: proposed };
            } finally {
              inFlight = undefined;
              releaseMiningTransaction(token);
              finishPerformance("background", commitStart);
            }
          }, () => { inFlight = undefined; last = previousLast; releaseMiningTransaction(token); });
          if (sent) return;
          inFlight = undefined;
          if (sharesWorld && !acquireMiningTransaction(token)) { acquired = false; last = previousLast; return; }
          acquired = sharesWorld;
          last = now;
        }
        // Original synchronous path for a failed worker or a manual mining job.
        const expedition = getInventory().expedition, mining = boundMining(expedition);
        const nodes = new Map<string, BoardNode[]>();
        for (const plan of plans) {
          let next = plan.board.nodes;
          const stepper = stepperFor(plan.id);
          const batch = batches.get(plan.id)!;
          const completed = runSimulationSteps(batch.steps, batch.rate > 1 ? 4 : undefined, () => {
            next = stepper.step({ nodes: next, edges: edgesOf(plan), expedition, boundMining: mining.apply },
              batch.dt / batch.steps, MAIN_BOARD, true);
          });
          recordFactorySpeed(saved, plan.id, (now - previousLast) / 1000,
            batch.dt * completed / batch.steps);
          nodes.set(plan.id, next);
        }
        const nextExpedition = mining.world;
        if (nextExpedition !== expedition || plans.some((plan) => nodes.get(plan.id) !== plan.board.nodes)) flushSync(() => {
          updateBackgroundFactories((plan) => {
            const next = nodes.get(plan.id);
            return next && next !== plan.board.nodes ? { ...plan.board, nodes: next } : plan.board;
          });
          if (nextExpedition !== expedition) setInventory((bag) => ({ ...bag, expedition: nextExpedition }));
        });
        releaseMiningTransaction(token);
      } finally {
        // A sent worker owns the token until its reply/timeout/cleanup.
        if (acquired && !client.pending) releaseMiningTransaction(token);
        finishPerformance("background", start);
      }
    }, TRANSPORT_INTERVAL_MS * BACKGROUND_STEPS);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      client.dispose();
      releaseMiningTransaction(token);
      stopManualVein();
    };
  }, [id]);
  return null;
}
