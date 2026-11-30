import { createContext, useContext, useSyncExternalStore } from "react";
import { bumpWorldRevision } from "../saves/world-revision";

export type QuestProgress = {
  completed: string[];
  claimed: string[];
  guestClaims?: Record<string, string[]>;
  kills?: Record<string, number>;
  crafted: Record<string, number>;
  confirmed?: Record<string, number[]>;
};

const empty = (): QuestProgress => ({ completed: [], claimed: [], crafted: {} });
export const RemoteQuestProgress = createContext<QuestProgress | null>(null);
export const EMPTY_QUEST_PROGRESS = empty();
let progress = empty();
const listeners = new Set<() => void>();
const craftedItemId = /^[\w:./@-]{1,128}$/;
export function questUnlocked(parents: readonly string[], logic: unknown, completed: ReadonlySet<string>) {
  if (!parents.length) return true;
  if (logic === "OR") return parents.some((id) => completed.has(id));
  if (logic === "XOR") return parents.filter((id) => completed.has(id)).length === 1;
  return parents.every((id) => completed.has(id));
}
export const getQuestProgress = () => progress;
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function useQuestProgress() {
  const remote = useContext(RemoteQuestProgress);
  const local = useSyncExternalStore(subscribe, getQuestProgress);
  return remote ?? local;
}
export function replaceQuestProgress(next?: QuestProgress) {
  progress = next ?? empty();
  for (const listener of listeners) listener();
}
export function updateQuestProgress(next: QuestProgress) {
  replaceQuestProgress(next);
  bumpWorldRevision();
}
export function addQuestCraft(progress: QuestProgress, id: string, count: number): QuestProgress {
  if (!craftedItemId.test(id) || !Number.isSafeInteger(count) || count <= 0) return progress;
  const previous = Object.hasOwn(progress.crafted, id) ? progress.crafted[id] : 0;
  return {
    ...progress,
    crafted: { ...progress.crafted, [id]: Math.min(1_000_000_000, previous + count) },
  };
}

export function recordQuestCraft(id: string, count: number) {
  const next = addQuestCraft(progress, id, count);
  if (next !== progress) updateQuestProgress(next);
}

const LOOT_DUNGEON_QUEST = "AAAAAAAAAAAAAAAAAAALOw";
export function recordLootDungeonDiscovery() {
  if (!progress.completed.includes(LOOT_DUNGEON_QUEST))
    updateQuestProgress({ ...progress, completed: [...progress.completed, LOOT_DUNGEON_QUEST] });
}

export function recordQuestKill(id: string) {
  const kills = progress.kills ?? {};
  updateQuestProgress({ ...progress, kills: { ...kills, [id]: Math.min(1_000_000_000, (kills[id] ?? 0) + 1) } });
}

const questId = /^[A-Za-z0-9_-]{22}$/;
export function parseQuestProgress(value: unknown): QuestProgress | undefined {
  if (value === undefined) return;
  const data = value as Partial<QuestProgress> | null;
  const validIds = (ids: unknown): ids is string[] => Array.isArray(ids) && ids.length <= 10_000 &&
    new Set(ids).size === ids.length && ids.every((id) => typeof id === "string" && questId.test(id));
  if (!data || !validIds(data.completed) || !validIds(data.claimed) ||
      data.claimed.some((id) => !data.completed!.includes(id)) ||
      !data.crafted || typeof data.crafted !== "object" || Array.isArray(data.crafted) ||
      Object.entries(data.crafted).some(([id, count]) => !craftedItemId.test(id) ||
        !Number.isSafeInteger(count) || count < 0 || count > 1_000_000_000))
    throw new Error("任务进度无效");
  const kills = data.kills;
  if (kills !== undefined && (!kills || typeof kills !== "object" || Array.isArray(kills) ||
    Object.entries(kills).some(([id, count]) => !craftedItemId.test(id) ||
      !Number.isSafeInteger(count) || count < 0 || count > 1_000_000_000)))
    throw new Error("击杀记录无效");
  const confirmed = data.confirmed;
  if (confirmed !== undefined && (!confirmed || typeof confirmed !== "object" || Array.isArray(confirmed) ||
    Object.keys(confirmed).length > 10_000 ||
    Object.entries(confirmed).some(([id, indices]) => !questId.test(id) || !Array.isArray(indices) ||
      indices.length > 100 || new Set(indices).size !== indices.length ||
      indices.some((index) => !Number.isSafeInteger(index) || index < 0 || index >= 100))))
    throw new Error("任务确认记录无效");
  const guestClaims = data.guestClaims;
  const completed = new Set(data.completed);
  if (guestClaims !== undefined && (!guestClaims || typeof guestClaims !== "object" ||
    Array.isArray(guestClaims) || Object.keys(guestClaims).length > 64 ||
    Object.entries(guestClaims).some(([player, ids]) => !/^[a-f0-9]{32}$/.test(player) ||
      !validIds(ids) || ids.some((id) => !completed.has(id)))))
    throw new Error("联机任务领奖记录无效");
  return { ...(kills ? { kills } : {}), completed: data.completed, claimed: data.claimed, crafted: data.crafted,
    ...(guestClaims && Object.keys(guestClaims).length ? { guestClaims } : {}),
    ...(confirmed && Object.keys(confirmed).length ? { confirmed } : {}) };
}
