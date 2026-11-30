/// <reference types="vite/client" />
import { createRoot } from "react-dom/client";
import { SaveGameApp } from "./app/SaveGameApp";
import { LanGuest } from "./lan/LanGuest";
import { PerformanceMonitorRoot } from "./performance/PerformanceMonitor";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { handleTextSelectAll } from "./app/text-selection";

window.addEventListener("keydown", handleTextSelectAll, true);
import.meta.hot?.dispose(() => window.removeEventListener("keydown", handleTextSelectAll, true));
import { restoreUiScale } from "./original/ui-scale";
// React's development measurements enter Chrome's User Timing timeline on every render.
if (import.meta.env.DEV) {
  performance.clearMeasures();
  const measureCleanup = window.setInterval(() => performance.clearMeasures(), 1000);
  import.meta.hot?.dispose(() => window.clearInterval(measureCleanup));
}
// Game shortcuts can make a mouse-focused control match the browser's focus-visible heuristic.
const documentRoot = document.documentElement;
const pointerFocus = () => documentRoot.setAttribute("data-game-pointer", "");
const keyboardFocus = (event: KeyboardEvent) => {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  const navigation = (event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End") &&
    event.target instanceof Element && event.target.closest('[role="tablist"], [role="menu"], [role="separator"]');
  if (event.key === "Tab" || navigation) documentRoot.removeAttribute("data-game-pointer");
};
pointerFocus();
window.addEventListener("pointerdown", pointerFocus, true);
window.addEventListener("keydown", keyboardFocus, true);
import.meta.hot?.dispose(() => {
  window.removeEventListener("pointerdown", pointerFocus, true);
  window.removeEventListener("keydown", keyboardFocus, true);
});
restoreUiScale();
const join = new URLSearchParams(location.hash.slice(1));
const code = join.get("join");
createRoot(document.getElementById("root")!).render(
  <PerformanceMonitorRoot>
    {code !== null ? <LanGuest code={code} host={join.get("host") ?? undefined} /> : <SaveGameApp />}
  </PerformanceMonitorRoot>,
);
