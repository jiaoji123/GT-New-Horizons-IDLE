import type { BoardNode } from "../board/node-types";
import type { AssemblyStep } from "../../ae/crafting/assembler";
export interface ProductionMeter { epoch: string; counts: Record<string, number> }
type Direction = "input" | "output";
let scope: { changes?: Map<string, number> } | undefined;
export const meterKey = (direction: Direction, kind: string, id: string) => JSON.stringify([direction, kind, id]);
export function recordProduction(direction: Direction, kind: string, id: string, amount: number) {
  if (!scope || !["item", "fluid"].includes(kind) || !(amount > 0) || !Number.isFinite(amount)) return;
  const key = meterKey(direction, kind, id);
  const changes = scope.changes ??= new Map<string, number>();
  changes.set(key, (changes.get(key) ?? 0) + amount);
}
function addMeter<T extends BoardNode>(node: T, changes: Map<string, number>): T {
  if (!changes.size) return node;
  let previous = node.productionMeter;
  // AUTO machines can see many recipes. Bound this transient cache instead of retaining a history.
  if (previous && (Object.keys(previous.counts).length + [...changes.keys()].filter(key => !(key in previous!.counts)).length > 128 || [...changes].some(([key, amount]) => (previous!.counts[key] ?? 0) + amount > Number.MAX_SAFE_INTEGER))) previous = undefined;
  const counts = { ...previous?.counts };
  for (const [key, amount] of changes) counts[key] = (counts[key] ?? 0) + amount;
  return { ...node, productionMeter: { epoch: previous?.epoch ?? Date.now().toString(36) + Math.random().toString(36).slice(2), counts } };
}
export function captureProduction<T extends BoardNode>(before: T, work: () => T): T {
  const parent = scope;
  const capture: { changes?: Map<string, number> } = {};
  scope = capture;
  try {
    const after = work();
    if (before !== after) {
      if (before.type === "machine" && after.type === "machine") {
        const fuel = before.data.furnace?.fuel;
        if (fuel) recordProduction("input", fuel.resource.kind, fuel.resource.id, fuel.count - (after.data.furnace?.fuel?.count ?? 0));
        const device = before.data.powerDevice;
        if (device && after.data.powerDevice) recordProduction("input", "item", device.fuelId, device.fuelCount - after.data.powerDevice.fuelCount);
      }
      if (before.type === "plant" && after.type === "plant") {
        if (after.data.industrialFarm) {
          for (const [id, slot] of Object.entries(after.data.industrialFarm.outputs))
            recordProduction("output", "item", id, slot.count - (before.data.industrialFarm?.outputs[id]?.count ?? 0));
          for (const [id, count] of Object.entries(after.data.industrialFarm.inputs))
            recordProduction("input", "fluid", id, (before.data.industrialFarm?.inputs[id] ?? 0) - count);
        } else if (after.data.cropManager) {
          for (const [id, slot] of Object.entries(after.data.cropManager.outputs))
            recordProduction("output", "item", id, slot.count - (before.data.cropManager?.outputs[id]?.count ?? 0));
        } else {
          for (const [id, amount] of Object.entries(after.data.plant.buffer))
            recordProduction("output", "item", id, amount - (before.data.plant.buffer[id] ?? 0));
        }
      }
      if (before.type === "vein" && after.type === "vein")
        for (const [id, amount] of Object.entries(after.data.vein.buffer)) recordProduction("output", "item", id, amount - (before.data.vein.buffer[id] ?? 0));
      if (before.type === "oil" && after.type === "oil") recordProduction("output", "fluid", "oil", after.data.oil.buffer - before.data.oil.buffer);
      if (before.type === "water" && after.type === "water") recordProduction("output", "fluid", "water", after.data.water.buffer - before.data.water.buffer);
      if (before.type === "pack" && after.type === "pack") {
        for (const direction of ["input", "output"] as const) {
          const old = direction === "input" ? before.data.pack.inputs : before.data.pack.outputs;
          const next = direction === "input" ? after.data.pack.inputs : after.data.pack.outputs;
          for (const [key, value] of Object.entries(next)) {
            const split = key.indexOf(":");
            recordProduction(direction, key.slice(0, split), key.slice(split + 1), direction === "input" ? (old[key] ?? 0) - value : value - (old[key] ?? 0));
          }
        }
      }
    }
    return capture.changes ? addMeter(after, capture.changes) : after;
  } finally { scope = parent; }
}
export function meterAssemblyStep<T extends BoardNode>(node: T, before: AssemblyStep, after: AssemblyStep): T {
  return captureProduction(node, () => {
    const completed = Math.max(0, before.remaining - after.remaining);
    const started = Math.max(0, completed + (after.feed?.running ?? 0) - (before.feed?.running ?? 0));
    for (const line of before.feed?.lines ?? []) {
      let skip = (before.total - before.remaining + (before.feed?.running ?? 0)) * line.perBatch;
      let amount = started * line.perBatch;
      for (const item of line.lots) {
        const bypass = Math.min(skip, item.count);
        skip -= bypass;
        const consumed = Math.min(amount, item.count - bypass);
        recordProduction("input", item.resource.kind, item.resource.id, consumed);
        amount -= consumed;
      }
    }
    for (const item of before.produced.slice(0, before.feed?.batchOutputs ?? before.produced.length))
      recordProduction("output", item.resource.kind, item.resource.id, completed * item.count / before.total);
    return node;
  });
}

export function meterResource<T extends BoardNode>(node: T, direction: Direction, kind: string, id: string, amount: number): T {
  return captureProduction(node, () => { recordProduction(direction, kind, id, amount); return node; });
}

export function validProductionMeter(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== "object") return false;
  const meter = value as ProductionMeter;
  if (typeof meter.epoch !== "string" || meter.epoch.length > 128 || !meter.counts || typeof meter.counts !== "object" || Array.isArray(meter.counts) || Object.keys(meter.counts).length > 128) return false;
  return Object.entries(meter.counts).every(([key, count]) => {
    if (!Number.isFinite(count) || count < 0 || count > Number.MAX_SAFE_INTEGER) return false;
    try { const parts = JSON.parse(key); return Array.isArray(parts) && parts.length === 3 && ["input", "output"].includes(parts[0]) && ["item", "fluid"].includes(parts[1]) && typeof parts[2] === "string"; } catch { return false; }
  });
}
