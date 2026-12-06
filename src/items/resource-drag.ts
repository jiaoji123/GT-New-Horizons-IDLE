import type { IndexedResource } from "./types";

const resourceType = "application/x-fzgtnh-recipe-resource";
const indexType = "application/x-fzgtnh-resource-index";
const fallbackPrefix = "FZGTNH-RESOURCE:";

export type ResourceDrop = { resource: IndexedResource; fromResourceIndex: boolean };
export const resourceDropEvent = "fzgtnh:resource-drop";
let active: ResourceDrop | undefined;

export function stageResourceDrag(event: {
  button: number; pointerId: number; clientX: number; clientY: number; currentTarget: HTMLElement;
}, resource: IndexedResource, fromResourceIndex = false) {
  if (event.button !== 0) return;
  const { pointerId, clientX, clientY } = event;
  const payload = { resource, fromResourceIndex };
  active = payload;
  const doc = event.currentTarget.ownerDocument;
  const signal = new AbortController();
  const options = { capture: true, signal: signal.signal };
  const clear = () => {
    if (active === payload) active = undefined;
    signal.abort();
  };
  doc.addEventListener("pointerdown", clear, options);
  doc.addEventListener("dragend", clear, options);
  doc.addEventListener("keydown", (key) => { if (key.key === "Escape") clear(); }, options);
  doc.addEventListener("drop", () => queueMicrotask(clear), options);
  doc.defaultView?.addEventListener("blur", clear, options);
  doc.addEventListener("pointerup", (up) => {
    if (up.pointerId !== pointerId) return;
    if (active === payload && Math.hypot(up.clientX - clientX, up.clientY - clientY) >= 5) {
      const slot = doc.elementFromPoint(up.clientX, up.clientY)?.closest("[data-resource-drop-slot]");
      slot?.dispatchEvent(new CustomEvent<ResourceDrop>(resourceDropEvent, { bubbles: true, detail: payload }));
    }
    clear();
  }, options);
}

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
  if (!text.startsWith(fallbackPrefix)) return active;
  const fallback = parse(text.slice(fallbackPrefix.length));
  if (!fallback || typeof fallback !== "object" || !("resource" in fallback) || !valid(fallback.resource)) return active;
  return { resource: fallback.resource, fromResourceIndex: "fromResourceIndex" in fallback && fallback.fromResourceIndex === true };
}
