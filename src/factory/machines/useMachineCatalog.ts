import { useEffect, useSyncExternalStore } from "react";
import { registerMachines } from "./machine-recipes";
import type { MachineCatalogEntry } from "./machine-catalog";
let state = { machines: [] as MachineCatalogEntry[], error: "" };
let pending: Promise<void> | undefined;
const listeners = new Set<() => void>();
export function useMachineCatalog() {
  useEffect(() => {
    if (pending) return;
    pending = fetch("/api/machines")
      .then(async (response) => {
        if (!response.ok) throw new Error("机器列表读取失败，请刷新重试");
        const machines = (await response.json()) as MachineCatalogEntry[];
        registerMachines(machines);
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
