import { isEditableKeyboardTarget } from "../original/keyboard";
import "./text-selection.css";

function handleTextSelectAll(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey) ||
      event.key.toLowerCase() !== "a" || isEditableKeyboardTarget(event.target)) return;
  event.preventDefault();
  const target = event.target instanceof Element ? event.target.closest("[data-copyable-text]") : null;
  const selection = window.getSelection();
  if (target) selection?.selectAllChildren(target);
  else selection?.removeAllRanges();
}

function preventNativeSelection(event: Event) {
  // Game drag sources declare draggable explicitly. Images and links can drag by browser default.
  if (event.type === "dragstart" && event.target instanceof HTMLElement &&
      event.target.getAttribute("draggable") === "true") return;
  if (isEditableKeyboardTarget(event.target)) return;
  if (event.target instanceof Element && event.target.closest("[data-copyable-text]")) return;
  event.preventDefault();
}

export function installTextSelectionGuards() {
  window.addEventListener("keydown", handleTextSelectAll, true);
  document.addEventListener("selectstart", preventNativeSelection, true);
  document.addEventListener("dragstart", preventNativeSelection, true);
  return () => {
    window.removeEventListener("keydown", handleTextSelectAll, true);
    document.removeEventListener("selectstart", preventNativeSelection, true);
    document.removeEventListener("dragstart", preventNativeSelection, true);
  };
}
