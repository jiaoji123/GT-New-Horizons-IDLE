import { useSyncExternalStore } from "react";
export interface PowerFlow {
  eut: number;
  problem: string;
  source?: string;
  target?: string;
}
const EMPTY: PowerFlow = { eut: 0, problem: "" };
let flows = new Map<string, PowerFlow>();
const listeners = new Set<() => void>();
const EMPTY_NODE = { input: 0, output: 0 };
let nodeFlows = new Map<string, typeof EMPTY_NODE>();
export function publishPowerFlows(next: Map<string, PowerFlow>) {
  // Unchanged worker flow deltas reuse this exact map. No node sum or notification is needed.
  if (next === flows) return;
  let changed = next.size !== flows.size;
  for (const [id, value] of next) {
    const old = flows.get(id);
    if (
      old?.eut === value.eut &&
      old.problem === value.problem &&
      old.source === value.source &&
      old.target === value.target
    )
      next.set(id, old);
    else changed = true;
  }
  flows = next;
  const nodes = new Map<string, typeof EMPTY_NODE>();
  for (const flow of next.values()) {
    if (flow.source) {
      const current = nodes.get(flow.source) ?? { ...EMPTY_NODE };
      current.output += flow.eut;
      nodes.set(flow.source, current);
    }
    if (flow.target) {
      const current = nodes.get(flow.target) ?? { ...EMPTY_NODE };
      current.input += flow.eut;
      nodes.set(flow.target, current);
    }
  }
  for (const [id, value] of nodes) {
    const old = nodeFlows.get(id);
    if (old?.input === value.input && old.output === value.output) nodes.set(id, old);
  }
  nodeFlows = nodes;
  if (changed) for (const fn of listeners) fn();
}
export function usePowerNodeFlow(id: string) {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => nodeFlows.get(id) ?? EMPTY_NODE,
  );
}
export function getPowerFlow(id: string): PowerFlow {
  return flows.get(id) ?? EMPTY;
}
export function usePowerFlow(id: string) {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => flows.get(id) ?? EMPTY,
  );
}

/** Snapshot for the simulation worker; callers never mutate its entries. */
export function readPowerFlows() { return flows; }
