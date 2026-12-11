import { memo, useEffect } from "react";
import { useStoreApi } from "@xyflow/react";
import { CARD_VISIBILITY_EVENT, CARD_GLANCE_ATTRIBUTE } from "./virtual/OffscreenCard";
import { applyZoomTo, releaseZoomTarget, setZoomTargets, writeBoardZoom } from "./virtual/zoom-var";
import { subscribeDeviceSettings } from "./device-settings";
import {
  NODE_DETAIL_FULL,
  NODE_DETAIL_GLANCE,
  NODE_DETAIL_ATTRIBUTE,
  getNodeDetailLevel,
  setNodeDetailLevel,
  getPublishedNodeDetailLevel,
  nodeDetailAttributeValue,
  subscribeNodeDetailLevel,
  type NodeDetailLevel,
} from "./node-detail";
// No hop-map overlay is connected to this foundation.
function clearHopMap() {}
const BOARD_ZOOM_STEP = 0.2;
/** Smaller changes write the exact zoom once it has rested this long. */
const BOARD_ZOOM_SETTLE_MS = 140;

/**
 * The single owner of the board's zoom-detail level. Renders nothing: it
 * watches the store's transform, publishes the level for edges to subscribe
 * to, and stamps it on the board element. React state here would re-render
 * the whole board on every threshold crossing.
 *
 * A data ATTRIBUTE, not a class: React owns the board's `className` and
 * rebuilds it every render, which would wipe a class added here. React never
 * touches an attribute it was not given.
 */
export const NodeDetailController = memo(function NodeDetailController({
  boardRef,
}: {
  boardRef: React.RefObject<HTMLDivElement | null>;
}) {
  const flowStore = useStoreApi();

  useEffect(() => {
    // The React Flow wrapper clips the camera viewport.
    const pane = boardRef.current?.querySelector(".react-flow");
    const nodes = pane?.querySelector(".react-flow__nodes");
    let cleanupVisibility: (() => void) | undefined;
    let refreshGlance = () => {};
    if (pane && nodes && typeof IntersectionObserver !== "undefined") {
      const wrappers = new Set<HTMLElement>();
      const near = new Set<HTMLElement>();
      const queued = new Map<HTMLElement, number>();
      let frame = 0;
      let releaseTimer: number | undefined;
      const batch = () => {
        frame = 0;
        const now = performance.now();
        // Restore near cards before releasing distant ones. Limit mounts/unmounts per paint.
        let remaining = 12;
        for (const target of queued.keys()) {
          if (remaining <= 0) break;
          if (!near.has(target)) continue;
          queued.delete(target);
          if (!target.isConnected) continue;
          const glance = getPublishedNodeDetailLevel() === NODE_DETAIL_GLANCE;
          const changed = target.hasAttribute("data-offscreen-card") || target.hasAttribute(CARD_GLANCE_ATTRIBUTE) !== glance;
          if (changed) {
            target.removeAttribute("data-offscreen-card");
            target.toggleAttribute(CARD_GLANCE_ATTRIBUTE, glance);
            target.dispatchEvent(new Event(CARD_VISIBILITY_EVENT));
            remaining--;
          }
          applyZoomTo(target);
        }
        for (const [target, at] of queued) {
          if (remaining <= 0) break;
          if (near.has(target) || at > now) continue;
          queued.delete(target);
          if (!target.isConnected) continue;
          if (!target.hasAttribute("data-offscreen-card")) {
            target.setAttribute("data-offscreen-card", "");
            target.dispatchEvent(new Event(CARD_VISIBILITY_EVENT));
            remaining--;
          }
          releaseZoomTarget(target);
        }
        if (queued.size) {
          let due = Infinity;
          for (const [target, at] of queued) due = Math.min(due, near.has(target) ? now : at);
          if (due <= now) frame = requestAnimationFrame(batch);
          else releaseTimer = window.setTimeout(() => { releaseTimer = undefined; if (!frame) frame = requestAnimationFrame(batch); }, due - now);
        }
      };
      const queue = (target: HTMLElement, delay = 0) => {
        queued.set(target, performance.now() + delay);
        window.clearTimeout(releaseTimer);
        releaseTimer = undefined;
        if (!frame) frame = requestAnimationFrame(batch);
      };
      const observer = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!(target instanceof HTMLElement) || !wrappers.has(target)) continue;
          const visible = isIntersecting || target.contains(document.activeElement);
          if (visible) near.add(target);
          else near.delete(target);
          queue(target, visible ? 0 : 250);
        }
      }, { root: pane, rootMargin: "160px" });
      const observe = (element: Node) => {
        if (element instanceof HTMLElement && element.matches(".react-flow__node")) {
          wrappers.add(element);
          near.add(element); // Until IntersectionObserver publishes its initial measurement.
          observer.observe(element);
          if (getPublishedNodeDetailLevel() === NODE_DETAIL_GLANCE) queue(element);
        }
      };
      nodes.childNodes.forEach(observe);
      const changes = new MutationObserver((records) => {
        for (const record of records) {
          record.removedNodes.forEach((element) => {
            if (element instanceof HTMLElement) {
              observer.unobserve(element); wrappers.delete(element); near.delete(element); queued.delete(element);
              releaseZoomTarget(element);
            }
          });
          record.addedNodes.forEach(observe);
        }
      });
      changes.observe(nodes, { childList: true });
      setZoomTargets(() => near);
      refreshGlance = () => { for (const target of near) queue(target); };
      cleanupVisibility = () => {
        observer.disconnect(); changes.disconnect(); cancelAnimationFrame(frame); window.clearTimeout(releaseTimer);
        setZoomTargets(undefined);
        for (const target of wrappers) {
          target.removeAttribute("data-offscreen-card");
          target.removeAttribute(CARD_GLANCE_ATTRIBUTE);
          target.dispatchEvent(new Event(CARD_VISIBILITY_EVENT));
        }
      };
    }

    let level: NodeDetailLevel = NODE_DETAIL_FULL;
    let publishedZoom = 0;
    let settleTimer: number | undefined;

    // The live zoom, as a custom property on the board: the identity glance's
    // hover popup and the card's screen-size rings divide by it. It is
    // INHERITED, so every write restyles every element under the board (6-8 us
    // each, over a second a frame at 1000 cards). So it moves in coarse steps
    // while the zoom is moving (a ring a few percent too thick for a moment is
    // invisible) and lands exactly once the zoom has rested.
    const publishZoom = (zoom: number) => {
      if (!Number.isFinite(zoom) || zoom <= 0) {
        return;
      }
      const rounded = Math.round(zoom * 500) / 500;
      window.clearTimeout(settleTimer);
      if (rounded === publishedZoom) {
        return;
      }
      const write = () => {
        publishedZoom = rounded;
        writeBoardZoom(boardRef.current, rounded);
      };
      if (publishedZoom === 0 || Math.abs(Math.log(rounded / publishedZoom)) >= BOARD_ZOOM_STEP) {
        write();
      } else {
        settleTimer = window.setTimeout(write, BOARD_ZOOM_SETTLE_MS);
      }
    };

    // The attribute carries the EFFECTIVE level (a forced glance wins over
    // the zoom-derived one), re-applied whenever either changes. Idempotent:
    // the subscription below also fires for flips this code publishes.
    let appliedValue: string | undefined;
    const applyAttribute = () => {
      const board = boardRef.current;
      if (!board) {
        return;
      }
      const effective = getPublishedNodeDetailLevel();
      // The hop map only exists at the glance step; full detail clears it.
      if (effective === NODE_DETAIL_FULL) {
        clearHopMap();
      }
      const value = nodeDetailAttributeValue(effective);
      if (value === appliedValue) {
        return;
      }
      appliedValue = value;
      refreshGlance();
      if (value) {
        board.setAttribute(NODE_DETAIL_ATTRIBUTE, value);
      } else {
        board.removeAttribute(NODE_DETAIL_ATTRIBUTE);
      }
    };

    const relevel = (zoom: number) => {
      const next = getNodeDetailLevel(zoom, level);
      if (next !== level) {
        level = next;
        setNodeDetailLevel(next);
      }
      applyAttribute();
    };
    const apply = (zoom: number) => {
      publishZoom(zoom);
      relevel(zoom);
    };

    setNodeDetailLevel(level);
    apply(flowStore.getState().transform[2]);
    const unsubscribeZoom = flowStore.subscribe((state, previous) => {
      if (state.transform[2] !== previous.transform[2]) apply(state.transform[2]);
    });
    // Fires on the forced-glance toggle too, which changes the effective
    // level with no zoom event anywhere near it.
    const unsubscribeLevel = subscribeNodeDetailLevel(applyAttribute);
    // The "Zoomed-out view" setting moves the threshold under a board that is not moving.
    const unsubscribeSettings = subscribeDeviceSettings(() =>
      relevel(flowStore.getState().transform[2]),
    );
    return () => {
      window.clearTimeout(settleTimer);
      cleanupVisibility?.();
      unsubscribeZoom();
      unsubscribeLevel();
      unsubscribeSettings();
    };
  }, [boardRef, flowStore]);

  return null;
});
