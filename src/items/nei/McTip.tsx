"use client";

import "./nei.css";

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getUiScale } from "@/lib/ui-scale";
import { modDisplayName } from "../../localization/mod-names";
import { constructionParts } from "../../factory/machines/construction/construction";

import fluidMods from "../../localization/generated/fluid-mods.json";

const fluidModById: Readonly<Record<string, string | undefined>> = fluidMods;

/**
 * Minecraft's tooltip text: the name first in white, then grey lines, the mod's name last in blue italics, the
 * way the game and NEI write an item's tooltip.
 */
export interface McTipLine {
  text: string;
  inlineIcon?: { src: string; prefix: string };
  tone?: "name" | "grey" | "mod" | "hint" | "error";
  shift?: "held" | "released";
}

const colors = [
  "#000000", "#0000aa", "#00aa00", "#00aaaa", "#aa0000", "#aa00aa", "#ffaa00", "#aaaaaa",
  "#555555", "#5555ff", "#55ff55", "#55ffff", "#ff5555", "#ff55ff", "#ffff55", "#ffffff",
];

function formattedText(text: string) {
  // GregTech supplies this subscript zero in its private-use font page.
  text = text.replaceAll("\uE01A", "₀");
  if (!text.includes("§")) return text;
  let color: string | undefined;
  let formats = new Set<string>();
  return text.split(/§([0-9a-fklmnor])/i).map((part, index) => {
    if (index % 2) {
      const code = part.toLowerCase();
      const colorIndex = "0123456789abcdef".indexOf(code);
      if (colorIndex >= 0 || code === "r") {
        color = colors[colorIndex];
        formats = new Set();
      } else {
        formats.add(code);
      }
      return null;
    }
    if (!part) return null;
    return <span key={index} style={{
      color,
      fontWeight: formats.has("l") ? "bold" : undefined,
      fontStyle: formats.has("o") ? "italic" : undefined,
      textDecoration: [formats.has("m") ? "line-through" : "", formats.has("n") ? "underline" : ""].join(" ").trim() || undefined,
      filter: formats.has("k") ? "blur(2px)" : undefined,
    }}>{part}</span>;
  });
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
          {formattedText(line.text)}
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
  const [shiftHeld, setShiftHeld] = useState(false);
  const hasShiftLines = lines.some((line) => line.shift);
  useEffect(() => {
    const view = targetDocument.defaultView;
    if (!view || !hasShiftLines) return;
    const update = (event: KeyboardEvent | MouseEvent) => setShiftHeld(event.shiftKey);
    const clear = () => setShiftHeld(false);
    view.addEventListener("keydown", update, true);
    view.addEventListener("keyup", update, true);
    view.addEventListener("pointermove", update, true);
    view.addEventListener("blur", clear);
    return () => {
      view.removeEventListener("keydown", update, true);
      view.removeEventListener("keyup", update, true);
      view.removeEventListener("pointermove", update, true);
      view.removeEventListener("blur", clear);
    };
  }, [targetDocument, hasShiftLines]);
  const visibleLines = useMemo(() => lines.filter((line) => !line.shift ||
    line.shift === (shiftHeld ? "held" : "released")), [lines, shiftHeld]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    setSize((current) => (current.w === w && current.h === h ? current : { w, h }));
  }, [visibleLines]);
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
      <McTipLines lines={visibleLines} />
    </div>,
    targetDocument.body,
  );
}

/**
 * An item's or fluid's tooltip, as the game and NEI write it: the name in white, the grey lines under it, and the
 * mod's name last in blue italics (from the id's prefix; a bare fluid id names no mod).
 */
const cleanroomTooltipValues: Readonly<Record<string, string>> = { voltagetier_lv: "LV", lv_amperage: "2", voltagetier_hv: "HV" };

export function itemTipLines(item: {
  name: string;
  id: string;
  kind?: string;
  tooltip?: readonly string[];
  nbt?: string;
  nbtTooltips?: Readonly<Record<string, readonly string[]>>;
  shiftTooltip?: readonly string[];
  extra?: readonly string[];
}): McTipLine[] {
  const lines: McTipLine[] = [{ text: item.name, tone: "name" }];
  for (const line of matchingNbtTooltip(item.nbt, item.nbtTooltips) ?? item.tooltip ?? []) {
    const text = item.id.toLowerCase() === "gregtech:gt.blockmachines@996"
      ? line.replace(/ *(?:§c)?\[VAR\s*#\s*UNKNOWN VAR:\s*unit\]/gi, " L")
      : item.id.toLowerCase() === "gregtech:gt.blockmachines@1172"
        ? line.replace(/(?:§c)?\[VAR\s*#\s*UNKNOWN VAR:\s*(voltageTier_LV|lv_amperage|voltageTier_HV)\]/gi,
          (_, key: string) => cleanroomTooltipValues[key.toLowerCase()] ?? key)
        : line;
    if (text.trim() && text !== item.name) lines.push({ text });
  }
  for (const line of item.extra ?? []) lines.push({ text: line });
  const parts = constructionParts(item.id);
  const hasMaterials = parts?.some((part) => part.count > 0);
  if (hasMaterials || item.shiftTooltip?.length) {
    lines.push({ text: hasMaterials ? "按住 Shift 查看搭建材料" : "按住 Shift 查看详细信息", tone: "hint", shift: "released" });
  }
  for (const line of item.shiftTooltip ?? []) lines.push({ text: line, shift: "held" });
  if (parts && hasMaterials) {
    lines.push({ text: "§e默认结构所需材料（另需控制器）", shift: "held" });
    for (const part of parts) {
      if (part.count > 0) lines.push({ text: `§f${part.count} × §7${part.label}`, shift: "held" });
    }
  }
  const mod = resourceModName(item);
  if (mod) lines.push({ text: mod, tone: "mod" });
  return lines;
}

export function resourceModName(item: { id: string; kind?: string }) {
  const colon = item.id.indexOf(":");
  const mod = colon > 0 ? item.id.slice(0, colon)
    : item.kind === "fluid" && Object.hasOwn(fluidModById, item.id) ? fluidModById[item.id] : undefined;
  return mod ? modDisplayName(mod) : "";
}

function sortedJson(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(sortedJson).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return "{" + Object.keys(object).sort().map((key) => JSON.stringify(key) + ":" + sortedJson(object[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}

function matchingNbtTooltip(nbt?: string, variants?: Readonly<Record<string, readonly string[]>>) {
  if (!nbt || !variants) return undefined;
  if (Object.hasOwn(variants, nbt)) return variants[nbt];
  try {
    return variants[sortedJson(JSON.parse(nbt))];
  } catch {
    return undefined;
  }
}
