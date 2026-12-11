"use client";

import "./nei.css";

import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getUiScale } from "@/lib/ui-scale";
import { modDisplayName } from "../../localization/mod-names";

/**
 * Minecraft's tooltip text: the name first in white, then grey lines, the mod's name last in blue italics, the
 * way the game and NEI write an item's tooltip.
 */
export interface McTipLine {
  text: string;
  inlineIcon?: { src: string; prefix: string };
  tone?: "name" | "grey" | "mod" | "hint" | "error";
}

export function McTipLines({ lines }: { lines: readonly McTipLine[] }) {
  return (
    <>
      {lines.map((line, index) => (
        <div key={index} className="mc-tip-line" data-tone={line.tone && line.tone !== "grey" ? line.tone : undefined}>
          {line.inlineIcon && <>
            {line.inlineIcon.prefix}{" "}
            <img className="mc-tip-inline-icon" src={line.inlineIcon.src} alt="" draggable={false} />
            {" "}
          </>}
          {line.text}
        </div>
      ))}
    </>
  );
}

/**
 * A Minecraft tooltip at the pointer, shown at once as the game shows an item's: 12 px right of and above the
 * pointer, kept on screen. `x` and `y` are real (unzoomed) pixels; the panel is a body portal wearing `.ui-zoom`.
 */
export const McTipLayer = createContext<number | undefined>(undefined);

export function McFloatingTip({ lines, x, y, targetDocument = document, zIndex }: { lines: readonly McTipLine[]; x: number; y: number; targetDocument?: Document; zIndex?: number }) {
  const layer = useContext(McTipLayer);
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 200, h: 40 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    setSize((current) => (current.w === w && current.h === h ? current : { w, h }));
  }, [lines]);
  if (typeof document === "undefined") return null;
  const scale = getUiScale();
  const viewport = targetDocument.defaultView ?? window;
  const vw = viewport.innerWidth / scale;
  const vh = viewport.innerHeight / scale;
  // The game puts the box right of the pointer and flips it left when it would run off the screen.
  let left = x / scale + 12;
  if (left + size.w > vw - 4) left = x / scale - 16 - size.w;
  const top = Math.max(4, Math.min(y / scale - 12, vh - size.h - 4));
  return createPortal(
    <div
      ref={ref}
      className="mc-tip ui-zoom pointer-events-none fixed z-[9999] w-max max-w-[420px]"
      data-minecraft-tooltip="true"
      style={{ left: Math.max(4, left), top, zIndex: zIndex ?? layer }}
    >
      <McTipLines lines={lines} />
    </div>,
    targetDocument.body,
  );
}

/**
 * An item's or fluid's tooltip, as the game and NEI write it: the name in white, the grey lines under it, and the
 * mod's name last in blue italics (from the id's prefix; a bare fluid id names no mod).
 */
export function itemTipLines(item: {
  name: string;
  id: string;
  tooltip?: readonly string[];
  extra?: readonly string[];
}): McTipLine[] {
  const lines: McTipLine[] = [{ text: item.name, tone: "name" }];
  for (const line of item.tooltip ?? []) {
    if (line.trim() && line !== item.name) lines.push({ text: line });
  }
  for (const line of item.extra ?? []) lines.push({ text: line });
  const colon = item.id.indexOf(":");
  if (colon > 0) lines.push({ text: modDisplayName(item.id.slice(0, colon)), tone: "mod" });
  return lines;
}
