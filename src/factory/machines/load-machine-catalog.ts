import { registerMachines } from "./machine-recipes";
import type { MachineCatalogEntry } from "./machine-catalog";

let pending: Promise<MachineCatalogEntry[]> | undefined;

/** One catalog request per JavaScript realm. Workers do not share the UI's
 * module registry, so each simulation worker must initialize its own profiles. */
export function loadMachineCatalog(): Promise<MachineCatalogEntry[]> {
  if (!pending) {
    pending = fetch("/api/machines")
      .then(async (response) => {
        if (!response.ok) throw new Error("机器列表读取失败，请刷新重试");
        const machines = (await response.json()) as MachineCatalogEntry[];
        if (!Array.isArray(machines) || !machines.length) throw new Error("机器列表为空");
        registerMachines(machines);
        return machines;
      })
      .catch((error) => {
        pending = undefined;
        throw error;
      });
  }
  return pending;
}
