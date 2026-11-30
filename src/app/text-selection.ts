import { isEditableKeyboardTarget } from "../original/keyboard";
import "./text-selection.css";

export function handleTextSelectAll(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey) ||
      event.key.toLowerCase() !== "a" || isEditableKeyboardTarget(event.target)) return;
  event.preventDefault();
  const target = event.target instanceof Element ? event.target.closest("[data-copyable-text]") : null;
  const selection = window.getSelection();
  if (target) selection?.selectAllChildren(target);
  else selection?.removeAllRanges();
}
