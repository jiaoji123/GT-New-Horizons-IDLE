import type { BoardNode } from "../board/node-types";
import type { PackFlow } from "../packs/pack-core";
import { meterKey, type ProductionMeter } from "./production-meter";
export interface ProductionRates { realtime: PackFlow[]; recent: PackFlow[]; status: Map<string, string> }
const emptyRates = (): ProductionRates => ({ realtime: [], recent: [], status: new Map() });
function flowsFrom(values: ReadonlyMap<string, number>, seconds: number): PackFlow[] {
  const net = new Map<string, { kind: "item" | "fluid"; id: string; amount: number }>();
  for (const [encoded, count] of values) {
    const [direction, kind, id] = JSON.parse(encoded) as [string, "item" | "fluid", string];
    const key = kind + ":" + id;
    const entry = net.get(key) ?? { kind, id, amount: 0 };
    entry.amount += direction === "output" ? count : -count;
    net.set(key, entry);
  }
  return [...net.values()].filter(entry => Math.abs(entry.amount) > 1e-8).map(entry => ({
    resourceKind: entry.kind, resourceId: entry.id, direction: entry.amount > 0 ? "output" : "input",
    rate: Math.abs(entry.amount) / Math.max(.25, seconds),
  }));
}
interface ResourceInterval {
  kind: "item" | "fluid";
  id: string;
  last: number;
  produced: boolean;
  pendingInput: number;
  pendingOutput: number;
  intervals: Array<{ input: number; output: number; seconds: number }>;
}
/** Close both sides of a resource's interval on production, so a later consumption event cannot erase its rate. */
export function createProductionSampler() {
  const previous = new Map<string, ProductionMeter | undefined>();
  const events = new Map<string, ResourceInterval>();
  let recentStarted = 0, last = 0;
  let initialized = false;
  const samples: Array<{ at: number; values: Map<string, number> }> = [];
  const reset = (nodes: readonly BoardNode[], now: number) => {
    previous.clear(); events.clear(); samples.length = 0;
    for (const node of nodes) previous.set(node.id, node.productionMeter);
    recentStarted = last = now; initialized = true;
  };
  const sample = (nodes: readonly BoardNode[], now: number): ProductionRates => {
    if (previous.size !== nodes.length || nodes.some(node => !previous.has(node.id)) || !initialized) { reset(nodes, now); return emptyRates(); }
    const gap = now - last;
    last = now;
    if (gap > 5000) { samples.length = 0; recentStarted = now; }
    const values = new Map<string, number>();
    const changes = new Map<string, number>();
    for (const node of nodes) {
      const meter = node.productionMeter;
      const before = previous.get(node.id);
      if (meter && previous.has(node.id) && meter !== before)
        for (const [resource, value] of Object.entries(meter.counts)) {
          const difference = value - (before?.epoch === meter.epoch ? before.counts[resource] ?? 0 : 0);
          if (difference > 0 && Number.isFinite(difference)) {
            changes.set(resource, (changes.get(resource) ?? 0) + difference);
            if (gap <= 5000) values.set(resource, (values.get(resource) ?? 0) + difference);
          }
        }
      previous.set(node.id, meter);
    }
    const resources = new Map<string, { kind: "item" | "fluid"; id: string; input: number; output: number }>();
    for (const [key, amount] of changes) {
      const [direction, kind, id] = JSON.parse(key) as ["input" | "output", "item" | "fluid", string];
      const identity = JSON.stringify([kind, id]);
      const entry = resources.get(identity) ?? { kind, id, input: 0, output: 0 };
      entry[direction] += amount;
      resources.set(identity, entry);
    }
    for (const [key, change] of resources) {
      let event = events.get(key);
      if (!event) {
        event = { kind: change.kind, id: change.id, last: now, produced: change.output > 0,
          pendingInput: 0, pendingOutput: 0, intervals: [] };
        events.set(key, event);
        continue;
      }
      if (change.output > 0 && !event.produced) {
        // The first production establishes a complete production-to-production baseline.
        event.produced = true;
        event.last = now;
        event.pendingInput = event.pendingOutput = 0;
        event.intervals.length = 0;
        continue;
      }
      event.pendingInput += change.input;
      event.pendingOutput += change.output;
      const seconds = (now - event.last) / 1000;
      if (seconds > 0 && (event.produced ? change.output > 0 : change.input > 0)) {
        event.intervals.push({ input: event.pendingInput, output: event.pendingOutput, seconds });
        if (event.intervals.length > 5) event.intervals.shift();
        event.last = now;
        event.pendingInput = event.pendingOutput = 0;
      }
    }
    samples.push({ at: now, values });
    while (samples.length && (samples[0].at <= now - 5000 || samples.length > 21)) samples.shift();
    const recent = new Map<string, number>();
    for (const entry of samples) for (const [key, count] of entry.values) recent.set(key, (recent.get(key) ?? 0) + count);
    const recentFlows: PackFlow[] = [];
    const status = new Map<string, string>();
    for (const event of events.values()) {
      let input = 0, output = 0, seconds = 0;
      for (const interval of event.intervals) {
        input += interval.input; output += interval.output; seconds += interval.seconds;
      }
      const stale = now - event.last > Math.max(5000, seconds / Math.max(1, event.intervals.length) * 2000);
      for (const direction of ["input", "output"] as const) {
        status.set(meterKey(direction, event.kind, event.id), !event.intervals.length ? "采样中" :
          stale ? direction === "input" ? "暂无消耗" : "暂无产出" : "");
      }
      const amount = output - input;
      if (seconds > 0 && Math.abs(amount) > 1e-8) recentFlows.push({
        resourceKind: event.kind, resourceId: event.id,
        direction: amount > 0 ? "output" : "input", rate: Math.abs(amount) / seconds,
      });
    }
    return { realtime: flowsFrom(recent, Math.min(5, (now - recentStarted) / 1000)), recent: recentFlows, status };
  };
  return { sample, reset };
}
