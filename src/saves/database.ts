import type { PackedWorld } from "./codec";
export type Checkpoint = { savedAt: number; data: PackedWorld; checksum: string };
export type WorldRecord = Checkpoint & {
  id: string;
  version: 1;
  dataset: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  backups: Checkpoint[];
};
export type WorldInfo = Pick<WorldRecord, "id" | "name" | "createdAt" | "updatedAt">;
let pending: Promise<IDBDatabase> | undefined;
function database() {
  return (pending ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("fzgtnh-base.saves", 1);
    request.onupgradeneeded = () => {
      for (const name of ["worlds", "catalog", "meta"])
        if (!request.result.objectStoreNames.contains(name))
          request.result.createObjectStore(name, { keyPath: "id" });
    };
    request.onerror = () => {
      pending = undefined;
      reject(new Error("无法打开本地存档数据库"));
    };
    request.onblocked = () => {
      pending = undefined;
      reject(new Error("请关闭其他游戏页面后重试"));
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        pending = undefined;
      };
      resolve(db);
    };
  }));
}
async function read<T>(store: string, key?: string): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readonly"),
      request = key === undefined ? tx.objectStore(store).getAll() : tx.objectStore(store).get(key);
    tx.oncomplete = () => resolve(request.result as T);
    tx.onerror = tx.onabort = () => reject(new Error("本地存档读取失败"));
  });
}
export const listWorlds = () => read<WorldInfo[]>("catalog");
export const getWorld = (id: string) => read<WorldRecord | undefined>("worlds", id);
export const activeWorldId = async () =>
  (await read<{ id: string; worldId: string } | undefined>("meta", "active"))?.worldId;
export async function putWorld(record: WorldRecord, activate = false) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["worlds", "catalog", "meta"], "readwrite");
    tx.objectStore("worlds").put(record);
    tx.objectStore("catalog").put({
      id: record.id,
      name: record.name,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
    if (activate) tx.objectStore("meta").put({ id: "active", worldId: record.id });
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(new Error("保存失败，请检查浏览器存储空间"));
  });
}
export async function activateWorld(id: string) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put({ id: "active", worldId: id });
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(new Error("切换存档失败"));
  });
}
export async function deleteWorldRecord(id: string) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["worlds", "catalog"], "readwrite");
    tx.objectStore("worlds").delete(id);
    tx.objectStore("catalog").delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(new Error("删除存档失败"));
  });
}
