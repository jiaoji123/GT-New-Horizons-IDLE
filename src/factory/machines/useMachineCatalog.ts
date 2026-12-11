import { useEffect, useSyncExternalStore } from "react";
import { loadMachineCatalog } from "./load-machine-catalog";
import type { MachineCatalogEntry } from "./machine-catalog";
let state = { machines: [] as MachineCatalogEntry[], error: "" };
let pending: Promise<void> | undefined;
const listeners = new Set<() => void>();
export function useMachineCatalog() {
  useEffect(() => {
    if (pending) return;
    pending = loadMachineCatalog()
      .then((machines) => {
        state = { machines, error: "" };
      })
      .catch((error) => {
        state = { machines: [], error: String(error.message || error) };
        pending = undefined;
      })
      .finally(() => {
        for (const listener of listeners) listener();
      });
  }, []);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}
