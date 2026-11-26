import { useSyncExternalStore } from "react";

let enabled = false;
const listeners = new Set<() => void>();

export const isDebugMode = () => enabled;

export function toggleDebugMode() {
  enabled = !enabled;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useDebugMode() {
  return useSyncExternalStore(subscribe, () => enabled);
}
