import { LAN_PROTOCOL, type LanState } from "../../src/lan/protocol";
import { applyWorldDelta, type WorldDelta } from "../../src/lan/world-delta";
import { randomBytes } from "node:crypto";
import { networkInterfaces } from "node:os";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { LanReceipt, LanRequest, LanResult, LanWorld } from "../../src/lan/protocol";
import type { Inventory } from "../../src/inventory/model";

type Guest = { pending: LanRequest[]; receipts: LanReceipt[]; inventory?: Inventory; revision: number; last: number };
export type Room = {
  playerLimit: number; epoch: string; token: string; last: number; guests: Map<string, Guest>; world?: LanWorld; revision: number;
  history: { delta: WorldDelta; bytes: number }[]; historyBytes: number; waiters: Set<() => void>;
};
const rooms = new Map<string, Room>();
const secret = () => randomBytes(16).toString("hex");
const loopback = (ip?: string) => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip ?? "");

export function openRoom(code = secret(), playerLimit = 8): Room {
  const room: Room = { playerLimit, epoch: secret(), token: secret(), last: Date.now(), guests: new Map(),
    revision: 0, history: [], historyBytes: 0, waiters: new Set() };
  rooms.set(code, room);
  return room;
}

export function roomWork(room: Room) {
  return {
    commands: [...room.guests.values()].flatMap((guest) => guest.pending.slice(0, 8)),
    guests: [...room.guests].filter(([, guest]) => Date.now() - guest.last < 30_000).map(([id]) => id),
  };
}

export function updateRoom(room: Room, data: { base: number; world?: LanWorld; delta?: WorldDelta; results?: LanResult[] }) {
  room.last = Date.now();
  if (data.world || data.delta) {
    if (data.base === room.revision) {
      if (data.world && !room.world) room.world = data.world;
      else if (data.delta && room.world) {
        const next = applyWorldDelta(room.world, data.delta);
        const bytes = Buffer.byteLength(JSON.stringify(data.delta));
        room.world = next;
        room.history.push({ delta: data.delta, bytes });
        room.historyBytes += bytes;
        while (room.history.length > 96 || room.historyBytes > 8 * 1024 * 1024)
          room.historyBytes -= room.history.shift()!.bytes;
      } else throw new Error("联机世界同步状态无效");
      room.revision++;
    } else if (data.base !== room.revision - 1) {
      throw new Error("联机世界版本已变化，请重新开房");
    }
  }
  for (const result of data.results ?? [] as LanResult[]) {
    const guest = room.guests.get(result.player);
    if (!guest) continue;
    if (result.id && guest.pending[0]?.id === result.id) {
      guest.pending.shift();
      guest.receipts.push({ id: result.id, message: result.message });
      if (guest.receipts.length > 128) guest.receipts.shift();
      if (result.inventory) guest.inventory = result.inventory;
      guest.revision++;
    } else if (!result.id && !guest.inventory && result.inventory) {
      guest.inventory = result.inventory;
      guest.revision++;
    }
  }
  for (const wake of room.waiters) wake();
}

export async function handleLan(action: string, req: IncomingMessage, res: ServerResponse, defaultCode?: string) {
  const send = (status: number, data: object) => {
    if (res.destroyed) return;
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(data));
  };
  if (req.method !== "POST" || (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`))
    return send(403, { error: "联机请求来源无效" });
  try {
    // A whole-board selection can contain up to 2,000 node IDs.
    const requestLimit = action === "host" ? 4 * 1024 * 1024 : action === "command" ? 128 * 1024 : 8192;
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      const bytes = Buffer.from(chunk);
      size += bytes.length;
      if (size > requestLimit) return send(413, { error: "联机数据过大" });
      chunks.push(bytes);
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (action !== "close" && data.protocol !== LAN_PROTOCOL)
      return send(409, { error: "联机版本不一致，请更新主机和客机" });
    const now = Date.now();
    for (const [code, room] of rooms) if (now - room.last > 60_000) {
      rooms.delete(code);
      for (const wake of room.waiters) wake();
    }
    if (action === "create") {
      if (!loopback(req.socket.remoteAddress)) return send(403, { error: "请从房主电脑的本地地址开房" });
      if (rooms.size >= 4) return send(409, { error: "本机房间数量已达上限" });
      const code = secret();
      const { token } = openRoom(code);
      const addresses = Object.values(networkInterfaces()).flat()
        .filter((entry) => entry?.family === "IPv4" && !entry.internal)
        .map((entry) => entry!.address);
      return send(200, { code, token, addresses });
    }
    const code = data.code === "" && (action === "state" || action === "command") ? defaultCode : data.code;
    const room = rooms.get(code);
    if (!room) return send(404, { error: "房间不存在或房主已离开" });
    if (action === "host" || action === "close") {
      if (room.token !== data.token || !loopback(req.socket.remoteAddress))
        return send(403, { error: "房主凭据无效" });
      if (action === "close") {
        rooms.delete(data.code);
        for (const wake of room.waiters) wake();
        return send(200, {});
      }
      room.last = now;
      updateRoom(room, data);
      return send(200, {
        revision: room.revision,
        ...roomWork(room),
      });
    }
    if (typeof data.player !== "string" || !/^[a-f0-9]{32}$/.test(data.player))
      return send(400, { error: "玩家身份无效" });
    let guest = room.guests.get(data.player);
    if (!guest) {
      if (room.guests.size >= room.playerLimit) return send(409, { error: "房间玩家数量已达上限" });
      guest = { last: now, pending: [], receipts: [], revision: 0 };
      room.guests.set(data.player, guest);
    }
    guest.last = now;
    if (action === "command") {
      const { id, command } = data;
      if (typeof id !== "string" || !/^[a-f0-9]{32}$/.test(id) || !command || typeof command.type !== "string")
        return send(400, { error: "操作无效" });
      if (guest.pending.some((entry) => entry.id === id) || guest.receipts.some((entry) => entry.id === id))
        return send(200, { id });
      if (guest.pending.length >= 32) return send(409, { error: "房间操作队列已满" });
      guest.pending.push({ id, player: data.player, command });
      return send(200, { id });
    }
    if (action === "state") {
      const privateQuests = (quests: NonNullable<LanWorld["quests"]>) => {
        const { guestClaims, claimed: _hostClaims, ...shared } = quests;
        return { ...shared, claimed: guestClaims?.[data.player] ?? [] };
      };
      const sameSession = data.epoch === room.epoch;
      const state = (): LanState => {
        const result: LanState = { epoch: room.epoch, revision: room.revision, bagRevision: guest.revision };
        if (room.world && (!sameSession || data.seen !== room.revision)) {
          const missing = sameSession && Number.isSafeInteger(data.seen) && data.seen > 0 ? room.revision - data.seen : -1;
          if (missing > 0 && missing <= room.history.length) {
            result.deltas = room.history.slice(-missing).map(({ delta }) =>
              delta.quests ? { ...delta, quests: privateQuests(delta.quests) } : delta);
          } else {
            const { quests, ...world } = room.world;
            result.world = quests ? { ...world, quests: privateQuests(quests) } : world;
          }
        }
        if (!sameSession || data.seenBag !== guest.revision) {
          result.inventory = guest.inventory;
          const unseen = sameSession && Number.isSafeInteger(data.seenBag) ? guest.revision - data.seenBag : 0;
          result.receipts = unseen > 0 ? guest.receipts.slice(-unseen) : guest.receipts;
        }
        return result;
      };
      if (!sameSession || data.seen !== room.revision || data.seenBag !== guest.revision || data.wait !== true)
        return send(200, state());
      if (room.waiters.size >= room.playerLimit * 2) return send(429, { error: "房间同步连接过多" });
      const finish = () => {
        clearTimeout(timeout);
        room.waiters.delete(wake);
        res.off("close", finish);
      };
      const reply = () => {
        finish();
        guest.last = Date.now();
        if (rooms.get(code) !== room) send(404, { error: "房间不存在或房主已离开" });
        else send(200, state());
      };
      const wake = () => {
        if (rooms.get(code) !== room || data.seen !== room.revision || data.seenBag !== guest.revision) reply();
      };
      const timeout = setTimeout(reply, 20_000);
      room.waiters.add(wake);
      res.once("close", finish);
      return;
    }
    return send(404, { error: "联机操作不存在" });
  } catch {
    if (!res.headersSent) send(400, { error: "联机数据无效" });
  }
}
