import { createServer, type Server } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdir, open, readFile, rename } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { localDataHandler } from "../resources/resources-plugin";
import { handleLan, openRoom, roomWork, updateRoom } from "./lan-rooms";
import { wireStillFits } from "../../src/factory/wires/model";
import { createTransportStepper } from "../../src/factory/wires/transport-core";
import { MAIN_BOARD, refreshFactories } from "../../src/factory/packs/pack-core";
import { aeTargetIds } from "../../src/ae/networks/factory-links";
import { applyLanCommand, loadCommandData, shareWorld } from "../../src/lan/host-world";
import { diffWorld } from "../../src/lan/world-delta";
import type { LanReceipt, LanResult } from "../../src/lan/protocol";
import { EMPTY_QUEST_PROGRESS } from "../../src/quests/progress";
import type { QuestChapter } from "../../src/quests/types";
import type { IndexedResource } from "../../src/items/types";
import type { AENode } from "../../src/ae/storage/model";
import { emptyInventory, type Inventory } from "../../src/inventory/model";
import { DATASET, SAVE_FORMAT, normalizeSnapshot, unpackWorld, worldChecksum, type WorldSnapshot } from "../../src/saves/codec";

type ServerSave = {
  version: 1;
  dataset: string;
  code: string;
  snapshot: WorldSnapshot;
  receipts: Record<string, LanReceipt[]>;
  recoveries: AENode[];
};

const directory = resolve(process.env.FZGTNH_WORLD_DIR ?? "world");
const savePath = join(directory, "world.json");
const publicRoot = resolve(process.env.FZGTNH_PUBLIC_ROOT ?? "public");
const chapterRoot = resolve(process.env.FZGTNH_QUEST_ROOT ?? join(publicRoot, "questbook"));
const port = Number(process.env.FZGTNH_PORT ?? "3400");
const host = process.env.FZGTNH_HOST ?? "127.0.0.1";
const runEmpty = process.env.FZGTNH_RUN_EMPTY === "1";

async function listen(server: Server, port: number, host: string) {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => { server.off("error", reject); resolve(); });
  });
}

async function writeSave(save: ServerSave) {
  const temporary = savePath + ".tmp";
  const file = await open(temporary, "w", 0o600);
  try {
    await file.writeFile(JSON.stringify(save));
    await file.sync();
  } finally { await file.close(); }
  await rename(temporary, savePath);
}

async function main() {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("FZGTNH_PORT 无效");
  const datasetRoot = join(publicRoot, "datasets", "gtnh", DATASET);
  for (const path of ["resource-index.json.gz", "recipe-lookup-index.json.gz", "recipes-shards"])
    if (!existsSync(join(datasetRoot, path))) throw new Error(`找不到服务端配方数据 ${join(datasetRoot, path)}`);
  if (!existsSync(join(chapterRoot, "index.json.gz"))) throw new Error(`找不到任务书 ${chapterRoot}`);
  await mkdir(directory, { recursive: true, mode: 0o700 });

  // Data lookup stays private and shares the same recipe normalization as the client.
  const dataServer = createServer((req, res) => localDataHandler(req, res, () => {
    res.writeHead(404).end();
  }));
  await listen(dataServer, 0, "127.0.0.1");
  const address = dataServer.address();
  if (!address || typeof address === "string") throw new Error("本地数据服务未启动");
  const request: typeof fetch = (input, init) => fetch(new URL(String(input), `http://127.0.0.1:${address.port}`), init);
  const loadItem = async (id: string): Promise<IndexedResource> => {
    const response = await request(`/api/resource?kind=item&id=${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error("本地物品信息读取失败");
    return response.json();
  };
  const chapters = new Map<string, Promise<QuestChapter>>();
  const loadChapter = (id: string) => {
    let pending = chapters.get(id);
    if (!pending) {
      pending = readFile(join(chapterRoot, id + ".json.gz"))
        .then((data) => JSON.parse(gunzipSync(data).toString("utf8")) as QuestChapter)
        .catch((error) => { chapters.delete(id); throw error; });
      chapters.set(id, pending);
      if (chapters.size > 8) chapters.delete(chapters.keys().next().value!);
    }
    return pending;
  };

  let saved: ServerSave;
  if (existsSync(savePath)) {
    saved = JSON.parse(await readFile(savePath, "utf8")) as ServerSave;
    if (saved.version !== 1 || saved.dataset !== DATASET || !/^[a-f0-9]{32}$/.test(saved.code))
      throw new Error("服务端存档版本或房间编号无效");
    saved.snapshot = normalizeSnapshot(saved.snapshot);
  } else {
    let snapshot: WorldSnapshot = { board: { version: 1, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } },
      inventory: emptyInventory(), inventoryPosition: null };
    if (process.env.FZGTNH_IMPORT) {
      const file = JSON.parse(await readFile(resolve(process.env.FZGTNH_IMPORT), "utf8"));
      if (file.format !== SAVE_FORMAT || file.version !== 1 || file.dataset !== DATASET ||
        file.checksum !== await worldChecksum(file.data)) throw new Error("导入存档的格式、版本或校验值无效");
      snapshot = await unpackWorld(file.data, request);
    }
    saved = { version: 1, dataset: DATASET, code: randomBytes(16).toString("hex"), snapshot, receipts: {}, recoveries: [] };
    await writeSave(saved);
  }

  const room = openRoom(saved.code, 64);
  const snapshotOf = ({ quests, ...board }: typeof world, inventories: Record<string, Inventory>): WorldSnapshot =>
    ({ ...saved.snapshot, board, quests, lanInventories: inventories });
  for (const [player, receipts] of Object.entries(saved.receipts)) {
    const inventory = saved.snapshot.lanInventories?.[player];
    room.guests.set(player, { pending: [], receipts, inventory, revision: 1, last: 0 });
  }
  let world = { ...saved.snapshot.board, edges: saved.snapshot.board.edges ?? [],
    quests: saved.snapshot.quests ?? EMPTY_QUEST_PROGRESS };
  world = { ...world, nodes: refreshFactories(world.nodes, world.edges, aeTargetIds(world.nodes)) };
  let bags = saved.snapshot.lanInventories ?? {};
  let persisted = world;
  let lastSave = performance.now();
  let published = world;
  let lastPublished = performance.now();
  let lastTick = performance.now();
  const transport = createTransportStepper(request);
  updateRoom(room, { base: 0, world: shareWorld(world) });

  const game = createServer((req, res) => {
    const action = req.url === "/api/lan/state" ? "state" : req.url === "/api/lan/command" ? "command" : null;
    if (action) void handleLan(action, req, res, saved.code);
    else if (req.method === "GET" && req.url === "/healthz") res.writeHead(200).end("ok\n");
    else res.writeHead(404).end();
  });
  await listen(game, port, host);
  console.log(`FZGTNH 独立服务端正在监听 ${host}:${port}`);
  console.log(`房间编号 ${saved.code}`);
  console.log(`无人在线时${runEmpty ? "继续生产" : "暂停生产"}`);

  let stopping = false;
  let timer: ReturnType<typeof setTimeout>;
  let working: Promise<void> = Promise.resolve();
  const cycle = async () => {
    const { commands, guests } = roomWork(room);
    const prepared = await Promise.all(commands.map(async (entry) => {
      try { return { entry, data: await loadCommandData(entry.command, request, loadChapter, loadItem) }; }
      catch (error) { return { entry, error }; }
    }));
    let next = world;
    let nextBags = bags;
    const results: LanResult[] = [];
    const receipts = { ...saved.receipts };
    const recoveries: AENode[] = [];
    const now = performance.now();
    const dt = Math.min(1, (now - lastTick) / 1000);
    lastTick = now;
    if (runEmpty || guests.length) {
      const nodes = transport.step(next, dt, MAIN_BOARD);
      if (nodes !== next.nodes) {
        const changedRecipes = new Set(nodes.flatMap((node, index) => {
          const previous = next.nodes[index];
          return node.type === "machine" && node.data.furnace?.autoRecipe && previous?.type === "machine" &&
            previous.data.machineRecipe?.recipe.id !== node.data.machineRecipe?.recipe.id ? [node.id] : [];
        }));
        let edges = next.edges;
        if (changedRecipes.size) {
          const byId = new Map(nodes.map((node) => [node.id, node]));
          edges = edges.filter((edge) => (!changedRecipes.has(edge.source) && !changedRecipes.has(edge.target)) ||
            wireStillFits(edge, (id) => byId.get(id)));
        }
        next = { ...next, nodes, edges };
      }
    } else transport.pause();
    const beforeCommands = next;
    let refreshPacks = false;
    for (const command of prepared) {
      const { id, player, command: action } = command.entry;
      let message: string | undefined;
      try {
        if (!command.data) throw command.error;
        const inventory = nextBags[player] ?? emptyInventory();
        const result = applyLanCommand(next, inventory, action, command.data, player, "server",
          (_world, cores) => recoveries.push(...cores));
        if (result.inventory !== inventory && !Object.hasOwn(nextBags, player) && Object.keys(nextBags).length >= 64)
          throw new Error("这个存档的联机玩家记录已达上限");
        if (result.inventory !== inventory) nextBags = { ...nextBags, [player]: result.inventory };
        if (result.nodes !== next.nodes || result.edges !== next.edges) {
          const previous = new Map(next.nodes.map((node) => [node.id, node]));
          refreshPacks ||= ["pack", "unpack", "delete-nodes", "ae-link-add", "ae-link-remove"].includes(action.type) ||
            (["wire", "wire-pause", "wire-delete", "wire-delete-many"].includes(action.type) && result.edges !== next.edges) ||
            result.nodes.some((node) => node.board && previous.get(node.id) !== node);
        }
        if (result.nodes !== next.nodes || result.edges !== next.edges || result.quests !== next.quests)
          next = { ...next, nodes: result.nodes, edges: result.edges, quests: result.quests };
      } catch (error) { message = error instanceof Error ? error.message : "操作失败"; }
      results.push({ id, player, message, inventory: nextBags[player] ?? emptyInventory() });
      receipts[player] = [...(receipts[player] ?? []), { id, message }].slice(-128);
    }
    if (refreshPacks && next !== beforeCommands && next.nodes.some((node) => node.type === "pack"))
      next = { ...next, nodes: refreshFactories(next.nodes, next.edges, aeTargetIds(next.nodes)) };
    for (const player of guests) {
      if (room.guests.get(player)?.inventory) continue;
      results.push({ id: "", player, inventory: nextBags[player] ?? emptyInventory() });
    }
    if (prepared.length || (next !== persisted && now - lastSave >= 10_000)) {
      const nextSave: ServerSave = { ...saved, receipts, recoveries: [...saved.recoveries, ...recoveries],
        snapshot: snapshotOf(next, nextBags) };
      await writeSave(nextSave);
      saved = nextSave;
      persisted = next;
      lastSave = now;
    }
    world = next;
    bags = nextBags;
    const publish = prepared.length > 0 || now - lastPublished >= 120;
    const delta = publish && published !== world ? diffWorld(published, world) : undefined;
    updateRoom(room, { base: room.revision, delta, results });
    if (publish) {
      published = world;
      lastPublished = now;
    }
  };
  const poll = () => {
    let delay = 50;
    working = cycle().catch((error) => { delay = 1000; console.error("服务端处理失败", error); })
      .finally(() => { if (!stopping) timer = setTimeout(poll, delay); });
  };
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    game.close();
    game.closeAllConnections();
    await working;
    try {
      if (world !== persisted)
        await writeSave({ ...saved, snapshot: snapshotOf(world, bags) });
    } catch (error) { console.error("关闭时保存失败", error); process.exitCode = 1; }
    dataServer.close();
  };
  process.once("SIGINT", () => { void stop(); });
  process.once("SIGTERM", () => { void stop(); });
  poll();
}

main().catch((error) => { console.error(error); process.exit(1); });
