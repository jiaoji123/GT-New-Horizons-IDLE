import { exchangeFactoryLinks } from "../factory/links/runtime";
import { submitImportedDevice } from "./community-import";
import { getQuestProgress, replaceQuestProgress } from "../quests/progress";
import { setWiringConnection } from "../original/connection-drag";
import { flushSync } from "react-dom";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { loadBoard } from "../factory/board/persistence";
import { emptyInventory, parseInventory } from "../inventory/model";
import { getInventory, replaceInventory, setInventoryReadOnly } from "../inventory/store";
import { getInventoryPosition, legacyInventoryPosition, setInventoryPosition } from "../inventory/position-store";
import { closeRecipeBrowser } from "../recipes/browser/browser-state";
import { readSaveFile, saveFileBlob } from "./save-file";
import { bumpWorldRevision, getWorldRevision } from "./world-revision";
// A copied world owns new AE addresses while its internal node links remain local to that world.
function renewAEAddresses(snapshot: WorldSnapshot): WorldSnapshot {
  const renewBoard = (board: WorldSnapshot["board"]): WorldSnapshot["board"] => ({
    ...board,
    nodes: board.nodes.map((node) => node.type === "ae"
      ? { ...node, data: { ...node.data, ae: { ...node.data.ae, address: crypto.randomUUID() } } }
      : node),
  });
  return { ...snapshot, board: renewBoard(snapshot.board),
    plans: snapshot.plans?.map((plan) => ({ ...plan, board: renewBoard(plan.board) })) };
}
import {
  SAVE_FORMAT,
  DATASET,
  packWorld,
  unpackWorld,
  worldChecksum,
  type PackedWorld,
  type FactoryPlan,
  type FactoryIcon,
  type WorldSnapshot,
} from "./codec";
import {
  activateWorld,
  activeWorldId,
  deleteWorldRecord,
  getWorld,
  listWorlds,
  putWorld as putBrowserWorld,
  readBackupDirectory,
  storeBackupDirectory,
  readBackup,
  type Checkpoint,
  type WorldRecord,
} from "./database";
let state = {
  ready: false,
  busy: false,
  writing: false,
  manager: false,
  id: "",
  name: "",
  savedAt: 0,
  error: "",
  directoryBackupStatus: "",
  revision: 0,
  // Single-player board data lives in factories; only LAN needs its initial board.
  initial: null as Pick<Partial<WorldSnapshot>, "board" | "lanInventories"> | null,
  factoryId: null as string | null,
  factories: [] as FactoryPlan[],
  openedFactories: {} as Record<string, number>,
};
const listeners = new Set<() => void>();
const publish = (patch: Partial<typeof state>) => {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
};
export type SaveState = Readonly<typeof state>;
const subscribeSaves = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const readSaveState = (): SaveState => state;
export function sameSaveFields<T extends object>(a: T, b: T): boolean {
  const keys = Object.keys(a) as Array<keyof T>;
  return keys.length === Object.keys(b).length && keys.every(key => Object.is(a[key], b[key]));
}
/** A component retains only its selected values; unrelated background stock changes cannot repaint it. */
export function useSaveSelection<T>(select: (snapshot: SaveState) => T, equal: (a: T, b: T) => boolean = Object.is): T {
  const selection = useRef({ select, equal });
  selection.current = { select, equal };
  const cached = useRef<{ value: T } | undefined>(undefined);
  const read = useCallback(() => {
    const next = selection.current.select(state);
    if (!cached.current || !selection.current.equal(cached.current.value, next)) cached.current = { value: next };
    return cached.current.value;
  }, []);
  return useSyncExternalStore(subscribeSaves, read);
}
export function useSaves() { return useSaveSelection(readSaveState); }
export const isWorldPaused = () => state.busy || state.manager || !state.initial;
export const setSaveManager = (manager: boolean) => publish({ manager });
let reader: { id: string; read: () => WorldSnapshot } | undefined;
let active: WorldRecord | undefined;
/** The world revision last written, so the two-second check can skip an unchanged world entirely. */
let savedRevision = -1;
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(action: () => Promise<T>): Promise<T> {
  const result = queue.then(action);
  queue = result.catch(() => {});
  return result;
}
function busy<T>(action: () => Promise<T>) {
  return serial(async () => {
    publish({ busy: true, error: "" });
    try {
      return await action();
    } catch (error) {
      publish({ error: message(error) });
      throw error;
    } finally {
      publish({ busy: false });
    }
  });
}
export const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
export function registerWorldReader(id: string, read: () => WorldSnapshot) {
  const entry = { id, read };
  reader = entry;
  return () => {
    if (reader === entry) reader = undefined;
  };
}
function switchFactory(id: string | null, openedFactories: SaveState["openedFactories"]) {
  if (id === state.factoryId) {
    if (openedFactories !== state.openedFactories) publish({ openedFactories });
    return;
  }
  flushSync(() => {});
  const board = reader?.id === state.id ? reader.read().board : undefined;
  const factories = state.factories.map((plan) =>
    plan.id === state.factoryId && board ? { ...plan, board } : plan,
  );
  reader = undefined;
  closeRecipeBrowser();
  setWiringConnection(false);
  bumpWorldRevision();
  publish({ factories, factoryId: id, openedFactories });
}

export function openFactory(id: string | null) {
  if (state.busy || id === state.factoryId || !state.factories.length) return;
  if (id !== null && !state.factories.some((plan) => plan.id === id)) return;
  switchFactory(id, id ? { ...state.openedFactories, [id]: Date.now() } : state.openedFactories);
}

export function closeFactoryTabs(id: string, others = false) {
  if (state.busy || !Object.hasOwn(state.openedFactories, id)) return;
  const openedFactories = Object.fromEntries(Object.entries(state.openedFactories).filter(([key]) =>
    others ? key === id : key !== id,
  ));
  const active = state.factoryId;
  if (!active || Object.hasOwn(openedFactories, active)) {
    publish({ openedFactories });
    return;
  }
  const latest = state.factories.reduce<string | null>((last, plan) => {
    const openedAt = openedFactories[plan.id];
    return openedAt !== undefined && (last === null || openedAt > openedFactories[last]) ? plan.id : last;
  }, null);
  if (latest) openedFactories[latest] = Date.now();
  switchFactory(latest, openedFactories);
}

export function createFactory(name: string) {
  if (state.busy || !state.factories.length) return;
  const id = crypto.randomUUID();
  const board: FactoryPlan["board"] = { version: 1, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } };
  bumpWorldRevision();
  publish({ factories: [...state.factories, { id, name: nameOf(name), board }], factoryId: id,
    openedFactories: { ...state.openedFactories, [id]: Date.now() } });
}
export function editFactory(id: string, update: (board: FactoryPlan["board"]) => FactoryPlan["board"]) {
  if (isWorldPaused() || id === state.factoryId) return;
  const plan = state.factories.find((entry) => entry.id === id);
  if (!plan) return;
  const board = update(plan.board);
  if (board === plan.board) return;
  bumpWorldRevision();
  publish({ factories: state.factories.map((entry) => entry === plan ? { ...plan, board } : entry) });
}
export function transferBetweenFactories() {
  if (isWorldPaused()) return;
  const factories = exchangeFactoryLinks(state.factories);
  if (factories === state.factories) return;
  bumpWorldRevision();
  publish({ factories });
}
// Commit all background factories together so a simulation step renders the save UI once.
export function updateBackgroundFactories(update: (plan: FactoryPlan) => FactoryPlan["board"]) {
  if (isWorldPaused()) return;
  let changed = false;
  const factories = state.factories.map((plan) => {
    if (plan.id === state.factoryId) return plan;
    const board = update(plan);
    if (board === plan.board) return plan;
    changed = true;
    return { ...plan, board };
  });
  if (changed) {
    bumpWorldRevision();
    publish({ factories });
  }
}
const nameOf = (name: string) => {
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new Error("请输入存档名称");
  return clean;
};
export function freshWorld(): WorldSnapshot {
  return {
    board: {
      version: 1,
      nodes: [
        {
          id: crypto.randomUUID(),
          type: "machine",
          position: { x: 240, y: 180 },
          data: { title: "熔炉", machineItemId: "minecraft:furnace" },
        },
      ],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
    },
    inventory: emptyInventory(),
    inventoryPosition: null,
  };
}
async function makeRecord(name: string, data: PackedWorld): Promise<WorldRecord> {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    version: 1,
    dataset: DATASET,
    name: nameOf(name),
    createdAt: now,
    updatedAt: now,
    savedAt: now,
    data,
    checksum: await worldChecksum(data),
    backups: [],
  };
}
async function decode(checkpoint: Checkpoint) {
  if (!checkpoint || checkpoint.checksum !== (await worldChecksum(checkpoint.data)))
    throw new Error("存档校验失败，请恢复备份");
  return unpackWorld(checkpoint.data);
}
async function openRecord(record: WorldRecord, snapshot?: WorldSnapshot) {
  if (record.version !== 1 || record.dataset !== DATASET) throw new Error("存档版本或数据集不兼容");
  const initial = snapshot ?? (await decode(record));
  await activateWorld(record.id);
  reader = undefined;
  active = record;
  closeRecipeBrowser();
  setWiringConnection(false);
  replaceInventory(initial.inventory);
  replaceQuestProgress(initial.quests);
  setInventoryPosition(initial.inventoryPosition);
  publish({
    ready: true,
    id: record.id,
    name: record.name,
    savedAt: record.savedAt,
    initial: initial.lanInventories === undefined ? {} : { board: initial.board, lanInventories: initial.lanInventories },
    factoryId: null,
    openedFactories: {},
    factories: initial.lanInventories === undefined
      ? [{ ...(initial.primaryFactory ?? { id: "main", name: "主工厂" }), board: initial.board }, ...(initial.plans ?? [])] : [],
    revision: state.revision + 1,
    error: "",
    manager: false,
  });
  // Loading a world replaces the board and the backpack; whatever revision that produced is already on disk.
  savedRevision = getWorldRevision();
}
async function saveUnlocked(forceBackup: boolean, importedFactories?: FactoryPlan[], importedInventory?: ReturnType<typeof getInventory>, skipDirectoryBackup = false) {
  if (!active || (!state.factories.length && reader?.id !== active.id)) return active;
  // Nothing in the world changed since the last write: no packing, no hashing, no transaction.
  if (!forceBackup && getWorldRevision() === savedRevision) return active;
  // Commit queued slot/board edits before reading the hand and machines together.
  flushSync(() => {});
  const revision = getWorldRevision();
  // Read the complete committed world in one synchronous pass, then write one IndexedDB transaction.
  const current = reader?.id === active.id ? reader.read() : undefined;
  const factories = (importedFactories ?? state.factories).map((plan) =>
    plan.id === state.factoryId && current ? { ...plan, board: current.board } : plan,
  );
  const [primary, ...plans] = factories;
  const snapshot = primary ? {
    board: primary.board,
    primaryFactory: { id: primary.id, name: primary.name, icon: primary.icon },
    plans,
    inventory: importedInventory ?? getInventory(),
    inventoryPosition: getInventoryPosition(),
    quests: getQuestProgress(),
  } : current;
  if (!snapshot) return active;
  const data = packWorld(snapshot),
    checksum = await worldChecksum(data);
  if (checksum === active.checksum) {
    savedRevision = revision;
    if (forceBackup) {
      const record = { ...active, savedAt: Date.now(), updatedAt: Date.now() };
      active = await putWorld(record, false, skipDirectoryBackup);
      publish({ savedAt: record.savedAt, error: "" });
    }
    return active;
  }
  publish({ writing: true });
  try {
    const now = Date.now(),
      backupDue = forceBackup || now - (active.backups[0]?.savedAt ?? active.createdAt) >= 60000;
    const backups = backupDue
      ? [
          { savedAt: active.savedAt, data: active.data, checksum: active.checksum },
          ...active.backups,
        ].slice(0, 3)
      : active.backups;
    const record = { ...active, data, checksum, backups, savedAt: now, updatedAt: now };
    active = await putWorld(record, false, skipDirectoryBackup);
    savedRevision = revision;
    publish({ savedAt: now, error: "" });
    return active;
  } finally {
    publish({ writing: false });
  }
}
export function saveCurrent(manual = true) {
  return serial(async () => {
    try {
      return await saveUnlocked(manual);
    } catch (error) {
      publish({ error: message(error) });
      throw error;
    }
  });
}

let autosavePending = false;
let autosaveRequested = false;
export function requestAutosave() {
  if (autosavePending) {
    autosaveRequested = true;
    return;
  }
  autosavePending = true;
  void saveCurrent(false).catch(() => {}).finally(() => {
    autosavePending = false;
    const again = autosaveRequested;
    autosaveRequested = false;
    if (again && active && getWorldRevision() !== savedRevision) requestAutosave();
  });
}
let boot: Promise<void> | undefined;
export function initializeSaves() {
  return (boot ??= busy(async () => {
    const list = await listWorlds(),
      id = await activeWorldId();
    if (!list.length) {
      const legacy = loadBoard();
      if (localStorage.getItem("fzgtnh-base.board.v1") && !legacy)
        throw new Error("旧画布存档无效，已保留原始数据，请导入备份或新建存档");
      let inventory = emptyInventory();
      const legacyInventory = localStorage.getItem("fzgtnh-base.inventory.v1");
      if (legacyInventory) {
        try {
          const parsed = parseInventory(JSON.parse(legacyInventory));
          if (!parsed) throw new Error();
          inventory = parsed;
        } catch {
          throw new Error("旧背包存档无效，已保留原始数据，请导入备份或新建存档");
        }
      }
      const fresh = freshWorld();
      const initial = {
        ...fresh,
        board: legacy ?? fresh.board,
        inventory,
        inventoryPosition: legacyInventoryPosition(),
      };
      const record = await makeRecord(
        legacy || legacyInventory ? "原有进度" : "我的工厂",
        packWorld(initial),
      );
      await putWorld(record, true);
      await openRecord(record, initial);
    } else {
      const record = await getWorld(id || list.sort((a, b) => b.updatedAt - a.updatedAt)[0].id);
      if (!record) throw new Error("找不到当前存档，请从存档管理选择其他存档");
      try {
        await openRecord(record);
      } catch (original) {
        for (const checkpoint of record.backups || []) {
          try {
            const backup = await readBackup(record.id, checkpoint);
            if (!backup) continue;
            const initial = await decode(backup),
              recovered = await makeRecord(`${record.name}（自动恢复）`, backup.data);
            await putWorld(recovered, true);
            await openRecord(recovered, initial);
            publish({ error: "原存档无法读取，已从备份创建恢复副本" });
            return;
          } catch {}
        }
        throw original;
      }
    }
  }).catch((error) => {
    publish({ ready: true, error: message(error) });
  }));
}
export const loadWorld = (id: string) =>
  busy(async () => {
    await saveUnlocked(true);
    const record = await getWorld(id);
    if (!record) throw new Error("存档不存在");
    await openRecord(record);
  });
export const createWorld = (name: string) =>
  busy(async () => {
    const clean = nameOf(name);
    await saveUnlocked(true);
    const initial = freshWorld(),
      record = await makeRecord(clean, packWorld(initial));
    await putWorld(record, true);
    await openRecord(record, initial);
  });
export const renameWorld = (id: string, name: string) =>
  busy(async () => {
    const record = await getWorld(id);
    if (!record) throw new Error("存档不存在");
    const updated = { ...record, name: nameOf(name) };
    const written = await putWorld(updated);
    if (active?.id === id) {
      active = written;
      publish({ name: updated.name });
    }
  });
export const copyWorld = (id: string) =>
  busy(async () => {
    if (active?.id === id) await saveUnlocked(true);
    const record = await getWorld(id);
    if (!record) throw new Error("存档不存在");
    const initial = renewAEAddresses(await decode(record));
    const copy = await makeRecord(`${record.name}（副本）`, packWorld(initial));
    await putWorld(copy);
  });
export const openLanWorldCopy = () =>
  busy(async () => {
    const record = await saveUnlocked(true);
    if (!record) throw new Error("请先打开一个存档");
    const snapshot = await decode(record);
    if (snapshot.lanInventories !== undefined) return record.id;
    const factory = snapshot.plans?.find((plan) => plan.id === state.factoryId);
    const initial = { ...renewAEAddresses({ ...snapshot, board: factory?.board ?? snapshot.board, plans: undefined, primaryFactory: undefined }), lanInventories: {} };
    const copy = await makeRecord(`${record.name}（联机）`, packWorld(initial));
    await putWorld(copy, true);
    await openRecord(copy, initial);
    return copy.id;
  });
export const restoreBackup = (id: string, checksum: string) =>
  busy(async () => {
    const source = await getWorld(id),
      ref = source?.backups.find((item) => item.checksum === checksum);
    const checkpoint = source && ref ? await readBackup(id, ref) : undefined;
    if (!source || !checkpoint) throw new Error("备份不存在");
    const initial = renewAEAddresses(await decode(checkpoint));
    await saveUnlocked(true);
    const recovered = await makeRecord(`${source.name}（恢复）`, packWorld(initial));
    await putWorld(recovered, true);
    await openRecord(recovered, initial);
  });
export const removeWorld = (id: string) =>
  busy(async () => {
    if (active?.id === id) {
      const other = (await listWorlds())
        .filter((world) => world.id !== id)
        .sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (other) {
        const record = await getWorld(other.id);
        if (!record) throw new Error("其他存档无法读取");
        await openRecord(record);
      } else {
        const initial = freshWorld(),
          record = await makeRecord("新存档", packWorld(initial));
        await putWorld(record, true);
        await openRecord(record, initial);
      }
    }
    await deleteWorldRecord(id);
  });
export const exportWorld = (id: string) =>
  busy(async () => {
    const record = active?.id === id ? await saveUnlocked(true) : await getWorld(id);
    if (!record) throw new Error("存档不存在");
    if (record.checksum !== (await worldChecksum(record.data)))
      throw new Error("存档校验失败，请先恢复备份");
    await downloadSave(record);
  });

type ExportRecord = Pick<WorldRecord, "name" | "savedAt" | "data"> & { checksum?: string };

async function saveBlob(record: ExportRecord) {
  const { name, savedAt } = record;
  const data = record.data;
  const file = {
    format: SAVE_FORMAT,
    version: 1,
    dataset: DATASET,
    name,
    savedAt,
    data,
    checksum: record.checksum ?? await worldChecksum(data),
  };
  return saveFileBlob(file);
}

let backupDirectory: ReturnType<typeof readBackupDirectory> | undefined;
const backupSettingsKey = "fzgtnh.directory-backup-settings";
const nextDirectoryBackup = new Map<string, number>();

export function readDirectoryBackupSettings() {
  try {
    const { minutes, copies } = JSON.parse(localStorage.getItem(backupSettingsKey) ?? "{}");
    if (Number.isSafeInteger(minutes) && minutes > 0 && Number.isSafeInteger(copies) && copies > 0)
      return { minutes: Number(minutes), copies: Number(copies) };
  } catch { /* Use defaults when saved settings are invalid. */ }
  return { minutes: 30, copies: 5 };
}

export const getBackupDirectory = () => (backupDirectory ??= readBackupDirectory());

type BackupDirectory = FileSystemDirectoryHandle & {
  entries(): AsyncIterable<[string, FileSystemHandle]>;
};
const backupOwnerFile = ".fzgtnh-save-id";
const backupMigrationFile = ".fzgtnh-migrated";

async function readBackupEntry<T>(entry: Promise<T>) {
  try {
    return await entry;
  } catch (error) {
    if (error instanceof DOMException && ["NotFoundError", "TypeMismatchError"].includes(error.name)) return undefined;
    throw error;
  }
}

async function backupOwner(directory: FileSystemDirectoryHandle) {
  const file = await readBackupEntry(directory.getFileHandle(backupOwnerFile));
  return file && (await file.getFile()).text();
}

async function namedBackupDirectory(parent: BackupDirectory, record: WorldRecord, title: string) {
  // Windows reserves these names even when a file extension is present.
  const clean = title.replace(/[ .]+$/, "") || "存档";
  const base = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(clean) ? `_${clean}` : clean;
  for (let suffix = 1; ; suffix++) {
    const name = suffix === 1 ? base : `${base} (${suffix})`;
    const entry = await readBackupEntry(parent.getDirectoryHandle(name));
    if (entry) {
      if (await backupOwner(entry) === record.id) return entry as BackupDirectory;
      continue;
    }
    if (await readBackupEntry(parent.getFileHandle(name))) continue;
    const directory = await parent.getDirectoryHandle(name, { create: true }) as BackupDirectory;
    const owner = await directory.getFileHandle(backupOwnerFile, { create: true });
    const writer = await owner.createWritable();
    await new Blob([record.id]).stream().pipeTo(writer);
    return directory;
  }
}

async function copyOlderBackupFolders(root: BackupDirectory, worldDirectory: BackupDirectory, id: string) {
  if (await readBackupEntry(worldDirectory.getFileHandle(backupMigrationFile))) return;
  const previous: BackupDirectory[] = [];
  for await (const [name, handle] of root.entries()) {
    if (handle.kind !== "directory" || name === worldDirectory.name) continue;
    const folder = handle as BackupDirectory;
    if (name === `FZGTNH-${id}` || await backupOwner(folder) === id) previous.push(folder);
  }
  await worldDirectory.getFileHandle(backupMigrationFile, { create: true });
}

async function writeDirectoryBackup(directory: FileSystemDirectoryHandle, record: WorldRecord, immediate = false) {
  const now = Date.now();
  if (!immediate && now < (nextDirectoryBackup.get(record.id) ?? 0)) return;
  const { minutes, copies } = readDirectoryBackupSettings();
  const interval = minutes * 60_000;
  const title = record.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 80);
  const root = directory as BackupDirectory;
  const worldDirectory = await namedBackupDirectory(root, record, title);
  await copyOlderBackupFolders(root, worldDirectory, record.id);
  const backups: { name: string; time: number }[] = [];
  for (const folder of previous) {
    for await (const [name, handle] of folder.entries()) {
      if (handle.kind !== "file" || !name.endsWith(".fzgtnh.json.gz")) continue;
      if (await readBackupEntry(worldDirectory.getFileHandle(name))) continue;
      const backup = await (handle as FileSystemFileHandle).getFile();
      const target = await worldDirectory.getFileHandle(name, { create: true });
      try {
        await backup.stream().pipeTo(await target.createWritable());
      } catch (error) {
        await worldDirectory.removeEntry(name).catch(() => {});
        throw error;
      }
    }
  }
  for await (const [name, handle] of worldDirectory.entries()) {
    if (handle.kind !== "file") continue;
    const stamp = / (\d{4}-\d{2}-\d{2}) (\d{2})-(\d{2})-(\d{2})(?: \((\d+)\))?\.fzgtnh\.json\.gz$/.exec(name);
    if (!stamp) continue;
    const time = Date.parse(`${stamp[1]}T${stamp[2]}:${stamp[3]}:${stamp[4]}`) + Number(stamp[5] ?? 0);
    if (Number.isFinite(time)) backups.push({ name, time });
  }
  backups.sort((a, b) => b.time - a.time);
  const latest = backups[0]?.time ?? 0;
  if (!immediate && now < latest + interval) {
    nextDirectoryBackup.set(record.id, latest + interval);
    return;
  }
  const savedAt = new Date(record.savedAt);
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${savedAt.getFullYear()}-${pad(savedAt.getMonth() + 1)}-${pad(savedAt.getDate())}`;
  const clock = `${pad(savedAt.getHours())}-${pad(savedAt.getMinutes())}-${pad(savedAt.getSeconds())}`;
  const base = `${title} ${day} ${clock}`;
  const usedNames = new Set(backups.map(({ name }) => name.toLowerCase()));
  let name = `${base}.fzgtnh.json.gz`;
  for (let suffix = 1; usedNames.has(name.toLowerCase()); suffix++) name = `${base} (${suffix}).fzgtnh.json.gz`;
  const stream = (await saveBlob(record)).stream().pipeThrough(new CompressionStream("gzip"));
  const file = await worldDirectory.getFileHandle(name, { create: true });
  try {
    await stream.pipeTo(await file.createWritable());
  } catch (error) {
    await worldDirectory.removeEntry(name).catch(() => {});
    throw error;
  }
  for (const old of backups.slice(copies - 1)) await worldDirectory.removeEntry(old.name);
  nextDirectoryBackup.set(record.id, now + interval);
  return true;
}

async function putWorld(record: WorldRecord, activate = false, skipDirectoryBackup = false) {
  const saved = await putBrowserWorld(record, activate);
  if (skipDirectoryBackup || active?.id !== saved.id) return saved;
  try {
    const directory = await getBackupDirectory();
    if (directory && await writeDirectoryBackup(directory, saved)) {
      const status = "已完成一次备份";
      if (state.directoryBackupStatus !== status) publish({ directoryBackupStatus: status });
    }
  } catch (error) {
    const status = `目录备份失败 · ${message(error)}`;
    if (state.directoryBackupStatus !== status) publish({ directoryBackupStatus: status });
  }
  return saved;
}

export async function chooseBackupDirectory() {
  const picker = (window as Window & {
    showDirectoryPicker?: (options: { id: string; mode: "readwrite" }) => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;
  if (!picker) throw new Error("当前浏览器无法选择备份目录，请用 Edge 或 Chrome 打开本地游戏");
  try {
    return await picker.call(window, { id: "fzgtnh-save-backup", mode: "readwrite" });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    throw error;
  }
}

export function setDirectoryBackupSettings(directory: FileSystemDirectoryHandle, minutes: number, copies: number) {
  return busy(async () => {
    if (!Number.isSafeInteger(minutes) || minutes < 1 || !Number.isSafeInteger(copies) || copies < 1)
      throw new Error("备份间隔和保留份数都必须是大于 0 的整数");
    const record = await saveUnlocked(true, undefined, undefined, true);
    if (!record) throw new Error("请先打开要备份的存档");
    await storeBackupDirectory(directory);
    backupDirectory = Promise.resolve(directory);
    localStorage.setItem(backupSettingsKey, JSON.stringify({ minutes, copies }));
    nextDirectoryBackup.clear();
    await writeDirectoryBackup(directory, record, true);
    publish({ directoryBackupStatus: "已完成一次备份" });
  });
}

async function downloadSave(record: ExportRecord) {
  const { name } = record;
  const url = URL.createObjectURL(await saveBlob(record));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")}.fzgtnh.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const exportFactory = (id: string) =>
  busy(async () => {
    const factory = state.factories.find((plan) => plan.id === id);
    if (!active || state.factoryId || !factory) throw new Error("请在方案页选择要导出的工厂");
    const record = await saveUnlocked(true);
    if (!record) throw new Error("无法保存当前存档");
    const { board, ...primaryFactory } = factory;
    const data = packWorld({ board, primaryFactory, inventory: emptyInventory(), inventoryPosition: null });
    await downloadSave({ name: factory.name, savedAt: record.savedAt, data });
  });

async function readImport(file: File) {
    const text = await readSaveFile(file);
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("无法读取存档文件");
    }
    if (parsed?.format !== SAVE_FORMAT || parsed.version !== 1)
      throw new Error("不支持此存档格式或版本");
    if (parsed.dataset !== DATASET) throw new Error("存档使用的数据集与本地版本不一致");
    return {
      name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name : "存档",
      initial: renewAEAddresses(await decode(parsed)),
    };
}
export const importCommunityFactory = (plan: FactoryPlan) =>
  busy(async () => {
    if (!active || !state.factories.length || state.factoryId) throw new Error("请在方案页导入社区方案");
    if (state.factories.some((factory) => factory.id === plan.id)) return;
    let bag = getInventory();
    const nodes = plan.board.nodes.map((node) => {
      if (node.type !== "machine") return node;
      const supplied = submitImportedDevice(node, bag);
      bag = supplied.bag;
      return supplied.node;
    });
    const factories = [...state.factories, { ...plan, board: { ...plan.board, nodes } }];
    setInventoryReadOnly(true);
    try {
      await saveUnlocked(true, factories, bag);
      replaceInventory(bag);
    } finally {
      setInventoryReadOnly(false);
    }
    publish({ factories });
  });
export const setFactoryIcon = (id: string, icon: FactoryIcon) =>
  busy(async () => {
    if (state.factoryId || !state.factories.some((plan) => plan.id === id)) throw new Error("工厂不存在");
    const factories = state.factories.map((plan) => plan.id === id ? { ...plan, icon } : plan);
    await saveUnlocked(true, factories);
    publish({ factories });
  });
export const changeFactory = (id: string, name: string | null) =>
  busy(async () => {
    if (!state.factories.some((plan) => plan.id === id)) throw new Error("工厂不存在");
    if (name === null && state.factories.length === 1) throw new Error("总存档至少需要一个工厂");
    const factories = name === null ? state.factories.filter((plan) => plan.id !== id)
      : state.factories.map((plan) => plan.id === id ? { ...plan, name: nameOf(name) } : plan);
    await saveUnlocked(true, factories);
    if (name !== null) {
      publish({ factories });
      return;
    }
    const openedFactories = { ...state.openedFactories };
    delete openedFactories[id];
    if (state.factoryId === id) {
      reader = undefined;
      closeRecipeBrowser();
      setWiringConnection(false);
      publish({ factories, openedFactories, factoryId: null });
    } else publish({ factories, openedFactories });
  });
export const importFactory = (file: File) =>
  busy(async () => {
    if (!active || !state.factories.length || state.factoryId) throw new Error("请在方案页导入工厂");
    const { name, initial } = await readImport(file);
    const imported = [{ name: initial.primaryFactory?.name ?? name, icon: initial.primaryFactory?.icon, board: initial.board }, ...(initial.plans ?? [])].map((plan) => ({
      id: crypto.randomUUID(),
      name: nameOf(plan.name),
      icon: plan.icon,
      board: plan.board,
    }));
    const factories = [...state.factories, ...imported];
    await saveUnlocked(true, factories);
    publish({ factories });
  });
export const importWorld = (file: File) =>
  busy(async () => {
    const { name, initial } = await readImport(file);
    await saveUnlocked(true);
    const record = await makeRecord(
      `${name}（导入）`,
      packWorld(initial),
    );
    await putWorld(record, true);
    await openRecord(record, initial);
  });
