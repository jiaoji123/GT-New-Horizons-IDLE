import { createLanMetrics, LanStatsButton } from "./LanStats";
import { applyWorldDelta } from "./world-delta";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Board } from "../factory/board/Board";
import { clickSlot, clickTrash, moveSlotToTrash, distribute, gather, shiftSlot, sortBackpack, emptyInventory, type Inventory } from "../inventory/model";
import { replaceInventory, setInventoryReadOnly } from "../inventory/store";
import { EMPTY_QUEST_PROGRESS, RemoteQuestProgress } from "../quests/progress";
import { LanGuestActions, type GuestActionSettled, type SendGuestAction } from "./guest-actions";
import { lanCall, LanHttpError, type LanCommand, type LanState, type LanWorld } from "./protocol";
import "./lan.css";

const requestKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  (byte) => byte.toString(16).padStart(2, "0")).join("");

function playerKey() {
  const storage = "fzgtnh-base.lan-player.v1";
  try {
    const saved = localStorage.getItem(storage);
    if (saved && /^[a-f0-9]{32}$/.test(saved)) return saved;
  } catch {}
  const id = requestKey();
  try { localStorage.setItem(storage, id); } catch {}
  return id;
}

function keepQuestIds(previous: string[], next: string[]) {
  return previous.length === next.length && previous.every((id, index) => id === next[index])
    ? previous
    : next;
}

function mergeWorld(previous: LanWorld | undefined, next: LanWorld): LanWorld {
  if (!previous?.quests || !next.quests) return next;
  // Machine snapshots also carry quest data. Keep graph inputs stable when only machines changed.
  return {
    ...next,
    quests: {
      ...next.quests,
      completed: keepQuestIds(previous.quests.completed, next.quests.completed),
      claimed: keepQuestIds(previous.quests.claimed, next.quests.claimed),
    },
  };
}

export function LanGuest({ code, host }: { code: string; host?: string }) {
  const [player] = useState(playerKey);
  const [metrics] = useState(createLanMetrics);
  const [world, setWorld] = useState<LanWorld>();
  const [error, setError] = useState("");
  const [pendingCount, setPendingCount] = useState(0);
  const enqueue = useRef<SendGuestAction>();
  const keys = useMemo(() => ({ code, player }), [code, player]);

  useEffect(() => {
    setInventoryReadOnly(true);
    let inventory = emptyInventory();
    replaceInventory(inventory);
    const controller = new AbortController();
    let timer = 0;
    let retry = 0;
    let epoch: string | undefined;
    let seen: number | undefined;
    let seenBag: number | undefined;
    let confirmedWorld: LanWorld | undefined;
    let sending = false;
    let pending: { id: string; command: LanCommand; posted: boolean; queuedAt: number; onSettled?: GuestActionSettled }[] = [];

    const updateBag = () => {
      let display = inventory;
      // Only predict consecutive backpack actions. A machine or DEBUG operation may change the hand first.
      for (const { command } of pending) {
        if (command.type === "bag") {
          display = command.mode === "shift" ? shiftSlot(display, command.slot)
            : command.mode === "gather" ? gather(display.held ? display : clickSlot(display, command.slot, false))
              : clickSlot(display, command.slot, command.right);
        } else if (command.type === "bag-distribute") {
          display = distribute(display, command.slots, command.right);
        } else if (command.type === "bag-sort") {
          display = sortBackpack(display);
        } else if (command.type === "bag-trash-slot") {
          display = moveSlotToTrash(display, command.slot, command.toolbox);
        } else if (command.type === "bag-trash") {
          if (!command.heldOnly || display.held) display = clickTrash(display, command.right);
        } else break;
      }
      replaceInventory(display);
      setPendingCount(pending.length);
    };

    const poll = async () => {
      let delay = 0;
      try {
        const answer = await lanCall<LanState>("state", { ...keys, epoch, seen, seenBag, wait: true }, controller.signal, host, metrics.transfer);
        if (controller.signal.aborted) return;
        if (answer.world && !Array.isArray(answer.world.nodes))
          throw new Error("房主版本较旧，请更新后重新开房");
        let snapshot = answer.world;
        if (answer.deltas?.length) {
          if (!confirmedWorld) {
            seen = undefined;
            throw new Error("联机快照缺失");
          }
          try {
            snapshot = answer.deltas.reduce(applyWorldDelta, confirmedWorld);
          } catch (error) {
            seen = undefined;
            throw error;
          }
        }
        const restarted = epoch !== undefined && epoch !== answer.epoch;
        epoch = answer.epoch;
        metrics.connection(true);
        if (snapshot) confirmedWorld = snapshot;
        seen = answer.revision;
        seenBag = answer.bagRevision;
        const receipts = new Map(answer.receipts?.map((receipt) => [receipt.id, receipt]));
        const completed = pending.filter(({ id }) => receipts.has(id));
        const apply = () => {
          if (snapshot) setWorld((previous) => mergeWorld(previous, snapshot));
          if (answer.inventory) inventory = answer.inventory;
          if (completed.length) {
            pending = pending.filter(({ id }) => !receipts.has(id));
            const messages = [];
            for (const { id, queuedAt, onSettled } of completed) {
              metrics.acknowledge(performance.now() - queuedAt);
              const message = receipts.get(id)?.message;
              onSettled?.(!message, inventory);
              if (message) messages.push(message);
            }
            if (messages.length) setError(messages.join(" · "));
          }
          if (restarted) for (const entry of pending) entry.posted = false;
          if (answer.inventory || completed.length) updateBag();
        };
        // Retire previews in the same render as the confirmed board and backpack.
        if (completed.length) flushSync(apply);
        else apply();
        if (restarted && pending.length) sendPending();
      } catch (cause) {
        delay = 750;
        if (!controller.signal.aborted) {
          metrics.connection(false);
          setError(cause instanceof Error ? cause.message : "与房主的连接中断");
        }
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(poll, delay);
      }
    };

    const send = async () => {
      if (sending || controller.signal.aborted) return;
      sending = true;
      try {
        for (const entry of pending.filter(({ posted }) => !posted)) {
          try {
            await lanCall("command", { ...keys, id: entry.id, command: entry.command }, controller.signal, host, metrics.transfer);
            entry.posted = true;
          } catch (cause) {
            if (controller.signal.aborted) return;
            if (!(cause instanceof LanHttpError) || cause.status >= 500) {
              retry = window.setTimeout(() => {
                retry = 0;
                void send();
              }, 200);
              return;
            }
            pending = pending.filter(({ id }) => id !== entry.id);
            entry.onSettled?.(false);
            updateBag();
            setError(cause.message);
          }
        }
      } finally {
        sending = false;
        if (!retry && !controller.signal.aborted && pending.some(({ posted }) => !posted))
          void send();
      }
    };
    const sendPending = () => {
      window.clearTimeout(retry);
      retry = 0;
      void send();
    };
    enqueue.current = (command, onSettled) => {
      if (pending.length >= 32) {
        setError("操作队列已满，请等房主处理");
        onSettled?.(false);
        return;
      }
      pending.push({ id: requestKey(), command, posted: false, queuedAt: performance.now(), onSettled });
      setError("");
      updateBag();
      sendPending();
    };
    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.clearTimeout(retry);
      enqueue.current = undefined;
      setInventoryReadOnly(false);
    };
  }, [keys, host, metrics]);

  const run = useCallback<SendGuestAction>((command, onSettled) => {
    if (enqueue.current) enqueue.current(command, onSettled);
    else onSettled?.(false);
  }, []);
  const control = <><span role="status">{pendingCount ? `联机客机 · 同步中 ${pendingCount}` : "联机客机"}</span><LanStatsButton metrics={metrics} host={host} pending={pendingCount} /><a href="/">离开房间</a>
    {error && createPortal(<div className="craft-notice lan-feedback" role="alert">{error}</div>, document.body)}</>;
  return world ? (
    <LanGuestActions.Provider value={run}>
      <RemoteQuestProgress.Provider value={world.quests ?? EMPTY_QUEST_PROGRESS}>
        <Board initial={world} remoteWorld={world} saveId="lan-guest" lanControl={control} />
      </RemoteQuestProgress.Provider>
    </LanGuestActions.Provider>
  ) : <main className="save-loading"><p>{error || "等待房主…"}</p><a href="/">离开房间</a></main>;
}
