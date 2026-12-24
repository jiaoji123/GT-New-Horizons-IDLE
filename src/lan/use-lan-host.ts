import { diffWorld } from "./world-delta";
import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { emptyInventory, type Inventory } from "../inventory/model";
import { aeTargetIds } from "../ae/networks/factory-links";
import { MAIN_BOARD, refreshFactories } from "../factory/packs/pack-core";
import { getQuestProgress, updateQuestProgress } from "../quests/progress";
import { bumpWorldRevision } from "../saves/world-revision";
import { applyLanCommand, loadCommandData, shareWorld } from "./host-world";
import { lanCall, type HostRoom, type LanRequest, type LanResult, type LanWorld } from "./protocol";
import type { BoardNode } from "../factory/board/node-types";
import type { Wire } from "../factory/wires/model";

export function useLanHost(
  saveId: string, room: HostRoom | undefined, initial: Record<string, Inventory> | undefined,
  read: () => Omit<LanWorld, "version" | "edges"> & { edges: Wire[] },
  writeNodes: (nodes: BoardNode[]) => void, writeEdges: (edges: Wire[]) => void,
) {
  const bags = useRef(initial ?? {});
  useEffect(() => {
    if (!room) return;
    let active = true;
    let timer = 0;
    let results: LanResult[] = [];
    let sent: (ReturnType<typeof read> & { quests: ReturnType<typeof getQuestProgress> }) | undefined;
    let sentAt = 0;
    let revision = 0;
    let outbound: { board: NonNullable<typeof sent>; payload: object; published: boolean } | undefined;
    const initialized = new Set<string>();
    const bagOf = (player: string) => bags.current[player] ?? emptyInventory();
    const poll = async () => {
      let delay = 80;
      try {
        if (!outbound) {
          const board = { ...read(), quests: getQuestProgress() };
          const changed = !sent || sent.nodes !== board.nodes || sent.edges !== board.edges ||
            sent.background !== board.background || sent.stationWiresHidden !== board.stationWiresHidden || sent.hiddenWireKinds !== board.hiddenWireKinds || sent.quests !== board.quests;
          const publish = changed && (!sent || results.length > 0 || performance.now() - sentAt >= 120);
          const delta = publish && sent ? diffWorld({ ...sent, version: 1 }, { ...board, version: 1 }) : undefined;
          const world = publish && !sent ? shareWorld(board) : undefined;
          outbound = { board, published: publish, payload: { ...room, base: revision, world, delta, results } };
        }
        const answer = await lanCall<{ commands: LanRequest[]; guests: string[]; revision: number }>("host", outbound.payload);
        if (!active) return;
        revision = answer.revision;
        if (outbound.published) {
          sent = outbound.board;
          sentAt = performance.now();
        }
        outbound = undefined;
        results = [];
        const prepared = await Promise.all(answer.commands.map(async (request) => {
          try { return { request, data: await loadCommandData(request.command) }; }
          catch (error) { return { request, error }; }
        }));
        if (!active) return;
        if (prepared.length) flushSync(() => {});
        const current = { ...read(), quests: getQuestProgress() };
        let nextBoard: Pick<typeof current, "nodes" | "edges" | "quests"> = current;
        let inventories = bags.current;
        let refreshPacks = false;
        const lastByPlayer = new Map<string, LanResult>();
        for (const entry of prepared) {
          const { id, player, command } = entry.request;
          const inventory = inventories[player] ?? emptyInventory();
          let message: string | undefined;
          try {
            if (!entry.data) throw entry.error;
            const next = applyLanCommand(nextBoard, inventory, command, entry.data, player, saveId);
            if (next.inventory !== inventory && !Object.hasOwn(inventories, player) && Object.keys(inventories).length >= 64)
              throw new Error("这个存档的联机玩家记录已达上限");
            // Recalculate the closed factory's summary when a guest changes its internal layout.
            if (!refreshPacks && (command.type === "place" || command.type === "recipe" ||
              command.type === "structure-stack" || command.type === "construction" || command.type === "spatial-construction" || command.type === "rc-tank-build" || command.type === "structure" || command.type === "machine-stack" || command.type === "machine-withdraw" ||
              command.type === "special-place" || command.type === "special-action" ||
              command.type === "boiler-fuel" || command.type === "ae-machine-mode")) {
              const previous = new Set(nextBoard.nodes);
              refreshPacks = next.nodes.some((node) => node.board && node.board !== MAIN_BOARD && !previous.has(node));
            }
            if (command.type === "delete-nodes" || command.type === "pack" || command.type === "unpack" ||
              command.type === "ae-link-add" || command.type === "ae-link-remove" ||
              ((command.type === "wire" || command.type === "wire-pause" || command.type === "wire-hide" ||
                command.type === "wire-delete" || command.type === "wire-delete-many") && next.edges !== nextBoard.edges))
              refreshPacks ||= next.nodes.some((node) => node.type === "pack");
            nextBoard = next;
            if (next.inventory !== inventory) inventories = { ...inventories, [player]: next.inventory };
          } catch (error) {
            message = error instanceof Error ? error.message : "操作失败";
          }
          const result = { id, player, message };
          lastByPlayer.set(player, result);
          results.push(result);
        }
        if (refreshPacks) nextBoard = {
          ...nextBoard, nodes: refreshFactories(nextBoard.nodes, nextBoard.edges, aeTargetIds(nextBoard.nodes)),
        };
        if (nextBoard.nodes !== current.nodes || nextBoard.edges !== current.edges) flushSync(() => {
          if (nextBoard.nodes !== current.nodes) writeNodes(nextBoard.nodes);
          if (nextBoard.edges !== current.edges) writeEdges(nextBoard.edges);
        });
        if (nextBoard.quests !== current.quests) updateQuestProgress(nextBoard.quests);
        if (inventories !== bags.current) {
          bags.current = inventories;
          bumpWorldRevision();
        }
        for (const [player, result] of lastByPlayer) {
          result.inventory = bagOf(player);
          initialized.add(player);
        }
        for (const player of answer.guests) {
          if (initialized.has(player)) continue;
          initialized.add(player);
          results.push({ id: "", player, inventory: bagOf(player) });
        }
        if (results.length) delay = 0;
      } catch {
        // Keep unacknowledged results for the next request.
        delay = 300;
      } finally {
        if (active) timer = window.setTimeout(poll, delay);
      }
    };
    const close = () => navigator.sendBeacon("/api/lan/close", new Blob([JSON.stringify(room)], { type: "application/json" }));
    window.addEventListener("pagehide", close);
    void poll();
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", close);
      close();
    };
  }, [saveId, room, read, writeNodes, writeEdges]);
  return bags;
}
