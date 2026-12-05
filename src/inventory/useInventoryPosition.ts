import { getInventoryPosition, setInventoryPosition } from "./position-store";
import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { useUiScale } from "../original/ui-scale";
type Point = { x: number; y: number };
type PositionOptions = {
  read: () => Point | null;
  write: (position: Point | null) => void;
  anchor?: string;
};
const backpackPosition: PositionOptions = { read: getInventoryPosition, write: setInventoryPosition };
// Store screen pixels; CSS positioning crosses into scaled portal coordinates only at render.
export function useInventoryPosition(open: boolean, targetDocument = document, options = backpackPosition) {
  const targetWindow = targetDocument.defaultView ?? window;
  const scale = useUiScale();
  const panelRef = useRef<HTMLElement>(null);
  const custom = useRef<Point | null>(null);
  const frame = useRef<number | null>(null);
  const [position, setPosition] = useState<Point | null>(null);
  const drag = useRef<{
    pointerId: number;
    start: Point;
    origin: Point;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);
  const clamp = (point: Point, width: number, height: number): Point => ({
    x: Math.max(4, Math.min(point.x, targetWindow.innerWidth - width - 4)),
    y: Math.max(4, Math.min(point.y, targetWindow.innerHeight - height - 4)),
  });
  const align = () => {
    const panel = panelRef.current;
    if (!panel || drag.current) return;
    const box = panel.getBoundingClientRect();
    const searchBox = targetDocument.querySelector(".nei-dock .nei-search")?.getBoundingClientRect();
    // Exploration hides the search dock, whose element still returns a zero-sized rectangle.
    const search = searchBox && searchBox.width > 0 && searchBox.height > 0 ? searchBox : undefined;
    const initial = {
      x: (search ? search.left + search.width / 2 : targetWindow.innerWidth / 2) - box.width / 2,
      y: (search?.top ?? targetWindow.innerHeight - 40 * scale) - box.height - 8 * scale,
    };
    const anchor = options.anchor && targetDocument.querySelector(options.anchor)?.getBoundingClientRect();
    const fallback = anchor ? { x: anchor.left + 3 * scale, y: anchor.bottom + 4 * scale } : initial;
    setPosition(clamp(custom.current ?? fallback, box.width, box.height));
  };
  useLayoutEffect(() => {
    if (!open) return;
    custom.current = options.read();
    align();
    const observer = new ResizeObserver(align);
    if (panelRef.current) observer.observe(panelRef.current);
    const dock = targetDocument.querySelector(".nei-dock");
    if (dock) observer.observe(dock);
    const anchor = options.anchor && targetDocument.querySelector(options.anchor);
    if (anchor) observer.observe(anchor);
    targetWindow.addEventListener("resize", align);
    return () => {
      observer.disconnect();
      targetWindow.removeEventListener("resize", align);
      if (frame.current !== null) targetWindow.cancelAnimationFrame(frame.current);
      frame.current = null;
      if (drag.current?.moved) options.write(custom.current);
      drag.current = null;
    };
  }, [open, scale, targetDocument, targetWindow, options]);
  useLayoutEffect(() => {
    if (!drag.current && panelRef.current) panelRef.current.style.transform = "";
  }, [position]);
  const finish = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (frame.current !== null) targetWindow.cancelAnimationFrame(frame.current);
    frame.current = null;
    if (current.moved && custom.current) {
      options.write(custom.current);
      setPosition(custom.current);
    }
  };
  return {
    panelRef,
    dragInProgress: drag,
    style: {
      left: (position?.x ?? 0) / scale,
      top: (position?.y ?? 0) / scale,
      visibility: position ? ("visible" as const) : ("hidden" as const),
      maxWidth: `calc(100vw / ${scale} - 16px)`,
      maxHeight: `calc(100vh / ${scale} - 16px)`,
    },
    reset: () => {
      drag.current = null;
      custom.current = null;
      options.write(null);
      align();
    },
    dragHandlers: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
        const box = panelRef.current?.getBoundingClientRect();
        if (!box) return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          pointerId: event.pointerId,
          start: { x: event.clientX, y: event.clientY },
          origin: { x: box.left, y: box.top },
          width: box.width,
          height: box.height,
          moved: false,
        };
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const current = drag.current;
        if (!current || current.pointerId !== event.pointerId) return;
        custom.current = clamp(
          {
            x: current.origin.x + event.clientX - current.start.x,
            y: current.origin.y + event.clientY - current.start.y,
          },
          current.width,
          current.height,
        );
        current.moved = true;
        if (frame.current !== null) return;
        frame.current = targetWindow.requestAnimationFrame(() => {
          frame.current = null;
          const next = custom.current;
          const panel = panelRef.current;
          if (!next || !panel) return;
          panel.style.transform = `translate3d(${(next.x - current.origin.x) / scale}px, ${(next.y - current.origin.y) / scale}px, 0)`;
        });
      },
      onPointerUp: finish,
      onPointerCancel: finish,
      onLostPointerCapture: finish,
    },
  };
}
