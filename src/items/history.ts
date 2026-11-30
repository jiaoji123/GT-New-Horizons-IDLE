import { slotKey, type IndexedResource } from "./types";
const KEY = "fzgtnh-base.resources.recent.v1";
export function loadHistory(): IndexedResource[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list)
      ? list
          .filter(
            (r) =>
              r &&
              typeof r.id === "string" &&
              typeof r.kind === "string" &&
              typeof r.recipeCount === "number",
          )
          .slice(0, 24)
      : [];
  } catch {
    return [];
  }
}
export function remember(history: IndexedResource[], resource: IndexedResource) {
  const key = slotKey(resource);
  const previous = history.find((r) => slotKey(r) === key && r.nbt === resource.nbt);
  const entry = previous ? {
    ...resource,
    iconPath: resource.iconPath || previous.iconPath,
    displayName: resource.displayName || previous.displayName,
    translatedName: resource.translatedName || previous.translatedName,
  } : resource;
  const next = [entry, ...history.filter((r) => slotKey(r) !== key)].slice(0, 24);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* Viewing stays usable when browser storage is unavailable. */
  }
  return next;
}
