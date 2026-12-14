import { useSyncExternalStore } from "react";
import { isDebugMode } from "./debug-mode";
import type { FactorySpeed } from "../wires/simulation-speed";

type Scope = { id: string | null; revision: number };
type Sample = { elapsed: number; simulated: number; rate?: number };
const listeners = new Set<() => void>();
let scope: Scope | undefined;
let all: FactorySpeed = 1;
let overrides = new Map<string, FactorySpeed>();
const samples = new Map<string, Sample>();
let version = 0;

function matches(save: Scope) {
  return scope?.id === save.id && scope?.revision === save.revision;
}
function notify() {
  version++;
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function factorySpeed(save: Scope, factoryId: string | null) {
  return isDebugMode() && matches(save) ? (factoryId && overrides.get(factoryId)) || all : 1;
}

export function setFactorySpeed(save: Scope, factoryId: string | null, rate: FactorySpeed) {
  if (!isDebugMode() || !save.id) return;
  if (!matches(save)) {
    scope = { id: save.id, revision: save.revision };
    all = 1;
    overrides = new Map();
    samples.clear();
  }
  if (factoryId === null) {
    all = rate;
    overrides.clear();
    samples.clear();
  } else {
    if (all === rate) overrides.delete(factoryId);
    else overrides.set(factoryId, rate);
    samples.delete(factoryId);
  }
  notify();
}

export function recordFactorySpeed(save: Scope, factoryId: string | null, elapsed: number, simulated: number) {
  if (!factoryId || factorySpeed(save, factoryId) === 1 || elapsed <= 0) return;
  const sample: Sample = samples.get(factoryId) ?? { elapsed: 0, simulated: 0 };
  sample.elapsed += elapsed;
  sample.simulated += simulated;
  samples.set(factoryId, sample);
  if (sample.elapsed < 0.75) return;
  sample.rate = sample.simulated / sample.elapsed;
  sample.elapsed = 0;
  sample.simulated = 0;
  notify();
}

export function useFactorySpeed(save: Scope, factoryId: string | null) {
  useSyncExternalStore(subscribe, () => version);
  return {
    target: factorySpeed(save, factoryId),
    all: matches(save) ? all : 1,
    actual: factoryId && matches(save) ? samples.get(factoryId)?.rate : undefined,
  };
}
