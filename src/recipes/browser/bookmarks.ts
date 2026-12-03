import { useSyncExternalStore } from "react";
import type { IndexedResource } from "../../items/types";
import type { Recipe, ResourceAmount } from "../types";

const storageKey = "fzgtnh-base.recipe-bookmarks.v1";
export type Bookmark = {
  key: string; group: string; resource: IndexedResource; amount?: number;
  recipe?: Pick<Recipe, "id" | "name"> & { map: string; quantities?: { inputs: ResourceAmount[]; outputs: ResourceAmount[] } };
};
type Group = { id: string; name: string };
export const defaultBookmarkWidth = 298;
type Bookmarks = { visible: boolean; active: string; defaultGroup: string; width: number; groups: Group[]; entries: Bookmark[] };
const initial: Bookmarks = { visible: true, active: "default", defaultGroup: "default", width: defaultBookmarkWidth,
  groups: [{ id: "default", name: "默认" }], entries: [] };

function load(): Bookmarks {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Bookmarks | null;
    if (!saved || !Array.isArray(saved.groups) || !Array.isArray(saved.entries)) return initial;
    const groups = saved.groups.filter((group) => typeof group?.id === "string" && typeof group.name === "string");
    if (!groups.length) return initial;
    const ids = new Set(groups.map((group) => group.id));
    const defaultGroup = ids.has(saved.defaultGroup) ? saved.defaultGroup : groups[0].id;
    return { groups, defaultGroup, visible: saved.visible !== false, active: defaultGroup,
      width: Number.isFinite(saved.width) ? Math.max(94, Math.min(540, saved.width)) : defaultBookmarkWidth,
      entries: saved.entries.filter((entry) => typeof entry?.key === "string" && ids.has(entry.group) &&
        typeof entry.resource?.id === "string" && typeof entry.resource.kind === "string" &&
        (!entry.recipe || (typeof entry.recipe.id === "string" && typeof entry.recipe.map === "string"))) };
  } catch { return initial; }
}

let current = load();
const listeners = new Set<() => void>();
function update(patch: Partial<Bookmarks>) {
  current = { ...current, ...patch };
  try { localStorage.setItem(storageKey, JSON.stringify(current)); } catch {}
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const useBookmarks = () => useSyncExternalStore(subscribe, () => current);
export const toggleBookmarkPane = () => update({ visible: !current.visible });
export const selectBookmarkGroup = (active: string) => update({ active });
export const activateDefaultBookmarkGroup = () => {
  if (current.active !== current.defaultGroup) selectBookmarkGroup(current.defaultGroup);
};
export const setDefaultBookmarkGroup = (defaultGroup: string) => update({ defaultGroup, active: defaultGroup });
export const setBookmarkWidth = (width: number) => update({ width });

export function renameBookmarkGroup(id: string, name: string) {
  const title = name.trim();
  if (title) update({ groups: current.groups.map((group) => group.id === id ? { ...group, name: title } : group) });
}

export function clearBookmarkGroup(id: string) {
  update({ entries: current.entries.filter((entry) => entry.group !== id) });
}

export function deleteBookmarkGroup(id: string) {
  const groups = current.groups.filter((group) => group.id !== id);
  if (!groups.length) return;
  const defaultGroup = current.defaultGroup === id ? groups[0].id : current.defaultGroup;
  update({ groups, defaultGroup, active: current.active === id ? defaultGroup : current.active,
    entries: current.entries.filter((entry) => entry.group !== id) });
}

const bookmarkKey = (group: string, resource: IndexedResource, recipeId?: string) => JSON.stringify(recipeId
  ? [group, "recipe", recipeId] : [group, resource.kind, resource.id, resource.nbt ?? ""]);

export function addBookmarkGroup(name: string) {
  const title = name.trim();
  if (!title) return;
  const active = crypto.randomUUID();
  update({ groups: [...current.groups, { id: active, name: title }], active });
}

export function setBookmark(resource: IndexedResource, recipe?: Recipe, amount?: number, toggle = true) {
  const group = current.active;
  const key = bookmarkKey(group, resource, recipe?.id);
  if (current.entries.some((entry) => entry.key === key)) {
    if (toggle) deleteBookmark(key);
    return;
  }
  update({ entries: [...current.entries, { key, group, resource, amount,
    recipe: recipe && { id: recipe.id, name: recipe.name, map: recipe.source?.recipeMap ?? recipe.machineType,
      quantities: amount === undefined ? undefined : { inputs: recipe.inputs, outputs: recipe.outputs } } }], visible: true });
}

export function deleteBookmark(key: string) {
  update({ entries: current.entries.filter((entry) => entry.key !== key) });
}

export function moveBookmark(key: string, group: string, before?: string) {
  const entry = current.entries.find((item) => item.key === key);
  if (!entry || key === before || !current.groups.some((item) => item.id === group)) return;
  const nextKey = bookmarkKey(group, entry.resource, entry.recipe?.id);
  if (nextKey !== key && current.entries.some((item) => item.key === nextKey)) return;
  const entries = current.entries.filter((item) => item.key !== key);
  const index = entries.findIndex((item) => item.key === before && item.group === group);
  entries.splice(index < 0 ? entries.length : index, 0, { ...entry, key: nextKey, group });
  update({ entries });
}
