import { useCallback, useEffect, useState } from "react";
import { isEditableKeyboardTarget } from "../original/keyboard";

export function useResourcePaneVisibility() {
  const [resourcesOpen, setResourcesOpen] = useState(() => {
    try {
      return localStorage.getItem("fzgtnh-base.items-open") !== "false";
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("fzgtnh-base.items-open", String(resourcesOpen));
    } catch {}
  }, [resourcesOpen]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        document.querySelector("[data-mod-settings]") ||
        event.code !== "KeyN" ||
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isEditableKeyboardTarget(event.target)
      )
        return;
      event.preventDefault();
      setResourcesOpen((open) => !open);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Stable identity, so the (memoised) items column is not redrawn on every board render.
  const toggleResources = useCallback(() => setResourcesOpen((open) => !open), []);
  return { resourcesOpen, toggleResources };
}
