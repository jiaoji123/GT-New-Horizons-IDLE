import "./resource-drag.css";
import type { IndexedResource } from "./types";

const resourceType = "application/x-fzgtnh-recipe-resource";
const indexType = "application/x-fzgtnh-resource-index";
const fallbackPrefix = "FZGTNH-RESOURCE:";

export type ResourceDrop = { resource: IndexedResource; fromResourceIndex: boolean };
export const resourceDropEvent = "fzgtnh:resource-drop";
let active: ResourceDrop | undefined;
let pointerOnly = false;

const targets = [
  "[data-resource-drop-slot]", "[data-stencil-role]", "[data-resource-filter-drop]",
  ".smeltery-drawer-empty .cd-body", ".factory-plans-tile", ".recipe-bookmark-grid",
  "[data-bookmark-group]",
].join(",");

export function cancelNativeResourceDrag(event: { preventDefault(): void }) {
  if (!pointerOnly) return false;
  event.preventDefault();
  return true;
}

export function stageResourceDrag(event: {
  button: number; pointerId: number; clientX: number; clientY: number; currentTarget: HTMLElement;
}, resource: IndexedResource, fromResourceIndex = false, extra?: (transfer: DataTransfer) => void) {
  if (event.button !== 0) return;
  const { pointerId, clientX, clientY, currentTarget } = event;
  const payload = { resource, fromResourceIndex };
  active = payload;
  const doc = currentTarget.ownerDocument;
  const host = doc.defaultView;
  const local = !!doc.querySelector("[data-resource-drop-slot]");
  pointerOnly = local;
  const wasDraggable = currentTarget.draggable;
  // Disable the native image drag for the entire gesture while the backpack is open.
  if (local) currentTarget.draggable = false;
  const signal = new AbortController();
  const options = { capture: true, signal: signal.signal };
  let preview: HTMLElement | undefined;
  let moved = false;
  const clear = () => {
    if (active === payload) {
      active = undefined;
      pointerOnly = false;
    }
    if (local) currentTarget.draggable = wasDraggable;
    preview?.remove();
    signal.abort();
  };
  doc.addEventListener("pointerdown", clear, options);
  doc.addEventListener("dragend", clear, options);
  doc.addEventListener("keydown", (key) => { if (key.key === "Escape") clear(); }, options);
  doc.addEventListener("drop", () => queueMicrotask(clear), options);
  host?.addEventListener("blur", clear, options);
  if (local) {
    doc.addEventListener("pointercancel", (cancel) => { if (cancel.pointerId === pointerId) clear(); }, options);
    doc.addEventListener("pointermove", (move) => {
      if (move.pointerId !== pointerId || !(move.buttons & 1)) return;
      if (!moved && Math.hypot(move.clientX - clientX, move.clientY - clientY) < 5) return;
      moved = true;
      if (!preview) preview = makeDragPreview(currentTarget, resource);
      preview.style.transform = `translate(${move.clientX + 10}px, ${move.clientY + 10}px)`;
    }, options);
  }
  doc.addEventListener("pointerup", (up) => {
    if (up.pointerId !== pointerId) return;
    if (active === payload && (moved || Math.hypot(up.clientX - clientX, up.clientY - clientY) >= 5)) {
      const hit = doc.elementFromPoint(up.clientX, up.clientY);
      const slot = hit?.closest("[data-resource-drop-slot]");
      if (slot) slot.dispatchEvent(new CustomEvent<ResourceDrop>(resourceDropEvent, { bubbles: true, detail: payload }));
      else if (local && hit?.closest(targets) && host) {
        const transfer = new host.DataTransfer();
        writeResourceDrag(transfer, resource, fromResourceIndex);
        extra?.(transfer);
        hit.dispatchEvent(new host.DragEvent("drop", {
          bubbles: true, cancelable: true, dataTransfer: transfer, clientX: up.clientX, clientY: up.clientY,
        }));
      }
      if (local) {
        const cancelClick = (click: MouseEvent) => { click.preventDefault(); click.stopImmediatePropagation(); };
        doc.addEventListener("click", cancelClick, { capture: true, once: true });
        host?.setTimeout(() => doc.removeEventListener("click", cancelClick, true), 0);
      }
    }
    clear();
  }, options);
}

function makeDragPreview(source: HTMLElement, resource: IndexedResource) {
  const doc = source.ownerDocument;
  const preview = doc.createElement("div");
  preview.className = "resource-drag-preview";
  preview.setAttribute("aria-hidden", "true");
  const image = source.querySelector("img");
  if (image && image.complete && image.naturalWidth > 0) {
    const icon = doc.createElement("img");
    icon.src = image.currentSrc || image.src;
    icon.draggable = false;
    preview.append(icon);
  } else {
    preview.classList.add("resource-drag-preview-fallback");
    preview.style.backgroundColor = resource.dominantColor ?? "#555";
    if (resource.kind !== "fluid") preview.textContent = "?";
  }
  doc.body.append(preview);
  return preview;
}

export function setResourceDragImage(transfer: DataTransfer, source: HTMLElement, resource: IndexedResource) {
  const preview = makeDragPreview(source, resource);
  transfer.setDragImage(preview, 12, 12);
  source.ownerDocument.defaultView?.setTimeout(() => preview.remove(), 0);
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
