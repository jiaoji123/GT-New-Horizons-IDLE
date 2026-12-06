import type { IndexedResource } from "./types";

const resourceType = "application/x-fzgtnh-recipe-resource";
const indexType = "application/x-fzgtnh-resource-index";
const fallbackPrefix = "FZGTNH-RESOURCE:";

export function writeResourceDrag(transfer: DataTransfer, resource: IndexedResource, fromResourceIndex = false) {
  transfer.effectAllowed = "copy";
  transfer.setData(resourceType, JSON.stringify(resource));
  if (fromResourceIndex) transfer.setData(indexType, "1");
  transfer.setData("text/plain", fallbackPrefix + JSON.stringify({ resource, fromResourceIndex }));
}

export function readResourceDrag(transfer: DataTransfer) {
  const parse = (raw: string): unknown => {
    if (!raw) return;
    try { return JSON.parse(raw); } catch { return; }
  };
  const valid = (value: unknown): value is IndexedResource =>
    !!value && typeof value === "object" && "id" in value && typeof value.id === "string" && !!value.id &&
    "kind" in value && (value.kind === "item" || value.kind === "fluid" || value.kind === "power");
  const custom = parse(transfer.getData(resourceType));
  if (valid(custom)) return { resource: custom, fromResourceIndex: transfer.getData(indexType) === "1" };
  const text = transfer.getData("text/plain");
  if (!text.startsWith(fallbackPrefix)) return;
  const fallback = parse(text.slice(fallbackPrefix.length));
  if (!fallback || typeof fallback !== "object" || !("resource" in fallback) || !valid(fallback.resource)) return;
  return { resource: fallback.resource, fromResourceIndex: "fromResourceIndex" in fallback && fallback.fromResourceIndex === true };
}
