import type { AENode } from "./model";
import { validAE } from "./model";
const KEY = "fzgtnh-base.ae-deleted.v1";
export interface AERecovery {
  id: string;
  world: string;
  at: number;
  node: AENode;
}
export function readRecoveries(world: string): AERecovery[] {
  const rows = JSON.parse(localStorage.getItem(KEY) ?? "[]") as AERecovery[];
  if (!Array.isArray(rows)) throw new Error("AE找回记录损坏，请先导出浏览器数据");
  return rows.filter((row) => row.world === world && validAE(row.node?.data?.ae));
}
export function deleteRecovery(world: string, id: string) {
  const rows = JSON.parse(localStorage.getItem(KEY) ?? "[]") as AERecovery[];
  if (!Array.isArray(rows)) throw new Error("AE找回记录损坏，已取消删除");
  const remaining = rows.filter((row) => row?.world !== world || row.id !== id);
  if (remaining.length !== rows.length) localStorage.setItem(KEY, JSON.stringify(remaining));
}
/** A failed write must abort deletion. Recovery is independent of world autosave. */
export function archiveCores(world: string, nodes: AENode[]) {
  if (!nodes.length) return;
  const rows = JSON.parse(localStorage.getItem(KEY) ?? "[]") as AERecovery[];
  if (!Array.isArray(rows)) throw new Error("AE找回记录损坏，已取消删除");
  const at = Date.now();
  localStorage.setItem(
    KEY,
    JSON.stringify([
      ...rows,
      ...nodes.map((node) => ({ id: crypto.randomUUID(), world, at, node })),
    ]),
  );
}
