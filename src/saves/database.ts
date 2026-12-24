import type { PackedWorld, WorldSnapshot } from "./codec";
import { startPerformance, finishPerformance } from "../performance/metrics";
export type Checkpoint = { savedAt: number; data: PackedWorld; checksum: string };
export type BackupInfo = Pick<Checkpoint, "savedAt" | "checksum">;
// Legacy records have inline data until the next successful write.
export type BackupRef = BackupInfo & { data?: PackedWorld };
export type WorldRecord = Checkpoint & {
  id: string;
  version: 1;
  dataset: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  backups: BackupRef[];
};
export type WorldInfo = Pick<WorldRecord, "id" | "name" | "createdAt" | "updatedAt">;
let pending: Promise<IDBDatabase> | undefined;
function database() {
  return (pending ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("fzgtnh-base.saves", 2);
    request.onupgradeneeded = () => {
      for (const name of ["worlds", "catalog", "meta", "backups"])
        if (!request.result.objectStoreNames.contains(name))
          request.result.createObjectStore(name, { keyPath: "id" });
      const backups = request.transaction!.objectStore("backups");
      if (!backups.indexNames.contains("worldId")) backups.createIndex("worldId", "worldId");
    };
    request.onerror = () => {
      pending = undefined;
      reject(new Error("无法打开本地存档数据库"));
    };
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      pending = undefined;
      reject(new Error("请关闭其他游戏页面后重试"));
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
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
const DIRECTORY_BACKUP_ID = "directory-backup";
export async function readBackupDirectory() {
  return (await read<{ directory: FileSystemDirectoryHandle } | undefined>("meta", DIRECTORY_BACKUP_ID))?.directory;
}
export async function storeBackupDirectory(directory: FileSystemDirectoryHandle) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put({ id: DIRECTORY_BACKUP_ID, directory });
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(new Error("无法保存备份目录设置"));
  });
}
type RecoveryDraft = { name: string; savedAt: number; snapshot: WorldSnapshot };
const recoveryKey = (id: string) => "recovery:" + id;
export const readRecoveryDraft = (id: string) => read<RecoveryDraft | undefined>("meta", recoveryKey(id));

export async function writeRecoveryDraft(id: string, draft: RecoveryDraft) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put({ id: recoveryKey(id), ...draft });
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(new Error("无法写入恢复副本"));
  });
}
type CatalogEntry = WorldInfo & { backups?: BackupInfo[] };
const backupInfo = ({ savedAt, checksum }: BackupRef): BackupInfo => ({ savedAt, checksum });
const backupKey = (worldId: string, ref: BackupInfo) => JSON.stringify([worldId, ref.savedAt, ref.checksum]);
type BackupRow = Checkpoint & { id: string; worldId: string };
export async function listBackupInfo(id: string): Promise<BackupInfo[]> {
  const catalog = await read<CatalogEntry | undefined>("catalog", id);
  if (catalog?.backups) return catalog.backups;
  // Old local records are still readable without eager database migration.
  return (await getWorld(id))?.backups?.map(backupInfo) ?? [];
}
export async function readBackup(worldId: string, ref: BackupRef): Promise<Checkpoint | undefined> {
  if (ref.data) return { ...backupInfo(ref), data: ref.data };
  const row = await read<BackupRow | undefined>("backups", backupKey(worldId, ref));
  return row && { savedAt: row.savedAt, checksum: row.checksum, data: row.data };
}
export const activeWorldId = async () =>
  (await read<{ id: string; worldId: string } | undefined>("meta", "active"))?.worldId;
// Store only a lightweight reference list on the current record. A save writes
// the new main snapshot and, only when due, the newly rotated backup. All
// metadata, payload insertion and pruning are in the same transaction.
export async function putWorld(record: WorldRecord, activate = false): Promise<WorldRecord> {
  const db = await database();
  const refs = record.backups.map(backupInfo);
  const compact = { ...record, backups: refs };
  return new Promise<WorldRecord>((resolve, reject) => {
    const tx = db.transaction(["worlds", "catalog", "meta", "backups"], "readwrite");
    const catalog = tx.objectStore("catalog"), backups = tx.objectStore("backups");
    const lookup = catalog.get(record.id);
    lookup.onsuccess = () => {
      const started = startPerformance();
      try {
        const previous = lookup.result as CatalogEntry | undefined;
        const keep = new Set(refs.map(ref => backupKey(record.id, ref)));
        for (const ref of previous?.backups ?? []) {
          const key = backupKey(record.id, ref);
          if (!keep.has(key)) backups.delete(key);
        }
        for (const checkpoint of record.backups) {
          if (!checkpoint.data) continue;
          backups.put({ ...checkpoint, data: checkpoint.data, id: backupKey(record.id, checkpoint), worldId: record.id } satisfies BackupRow);
        }
        tx.objectStore("worlds").put(compact);
        catalog.put({
          id: record.id, name: record.name, createdAt: record.createdAt,
          updatedAt: record.updatedAt, backups: refs,
        } satisfies CatalogEntry);
        if (activate) tx.objectStore("meta").put({ id: "active", worldId: record.id });
      } catch { tx.abort(); }
      finally { finishPerformance("save", started); }
    };
    tx.oncomplete = () => resolve(compact);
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
    const tx = db.transaction(["worlds", "catalog", "backups", "meta"], "readwrite");
    tx.objectStore("worlds").delete(id);
    tx.objectStore("meta").delete(recoveryKey(id));
    tx.objectStore("catalog").delete(id);
    const backups = tx.objectStore("backups"), request = backups.index("worldId").openKeyCursor(IDBKeyRange.only(id));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      backups.delete(cursor.primaryKey);
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(new Error("删除存档失败"));
  });
}
