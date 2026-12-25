import { useIndexedFluidArt, useMachinePicture } from "../../factory/machines/useMachinePicture";
import { cancelNativeResourceDrag, setResourceDragImage, stageResourceDrag, writeResourceDrag } from "../../items/resource-drag";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import type { Recipe, ResourceAmount } from "../types";
import { isRecipeResourceGroup, openRecipeBrowser, useRecipeBrowser } from "./browser-state";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { resourceLabel } from "../../items/types";
import { ResourceArt } from "../../items/ResourceArt";
import { McFloatingTip, itemTipLines, type McTipLine } from "../../items/nei/McTip";
import { measureClean, mcTextWidth } from "../../original/clean/text-measure";
import { wheelChangesValues } from "../../original/device-settings";
import { PortHandle } from "../../factory/wires/PortHandle";
import { wasRecentWireDrop, isWiringConnection } from "../../original/connection-drag";
export interface ChipAmount {
  text: string;
  unit?: string;
  energy?: "input" | "output";
}
export interface ChipMenuPicker {
  faces: ResourceAmount[];
  onPick: (face: ResourceAmount) => void;
}
export interface LookupHandlers {
  onBrowseResource: (resource: ResourceAmount, mode: "recipes" | "uses") => void;
  onChipMenu: (event: ReactMouseEvent, resource: ResourceAmount, picker?: ChipMenuPicker) => void;
  onChipDragStart?: (resource: ResourceAmount, event: ReactPointerEvent<HTMLElement>) => void;
  onHoverSlot: (resource: ResourceAmount | undefined, recipe?: Recipe) => void;
}
import { fluidSwatchStyle } from "../../original/clean/fluid-swatch";
const WORDS = 70;
function numberFits(number: string, unit: string) {
  return measureClean(number, 13) + 2 + measureClean(unit, 8) <= WORDS;
}
export function LookupRow({
  side,
  resource,
  amount,
  chance,
  kept = false,
  tip,
  giantOutputSlot,
  picker,
  onCycle,
  handlers,
  keyboardBrowseOnly = false,
  onSlotTransfer,
  onSlotContextMenu,
  handleId,
  anchorIds,
  placeholderIcon,
}: {
  side: "input" | "output";
  resource: ResourceAmount;
  amount: ChipAmount;
  chance?: number;
  /** In the machine and not used up (a mold, a lens): drawn as the card draws a free input. */
  kept?: boolean;
  /** A line of its own in the tooltip. */
  tip?: string;
  giantOutputSlot?: string;
  picker?: ChipMenuPicker;
  onCycle?: (step: 1 | -1) => void;
  handlers: LookupHandlers;
  keyboardBrowseOnly?: boolean;
  onSlotTransfer?: (right: boolean) => void;
  onSlotContextMenu?: (event: ReactMouseEvent) => boolean;
  handleId?: string;
  anchorIds?: string[];
  placeholderIcon?: ReactNode;
}) {
  const { onBrowseResource, onChipMenu, onChipDragStart, onHoverSlot } = handlers;
  // The wheel listener is attached by hand, non-passive: React's synthetic wheel cannot preventDefault, and without it
  // every cycle also turns the page.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const downAt = useRef<{ x: number; y: number } | undefined>(undefined);
  const hoveredRef = useRef(false);
  const { open: browserOpen } = useRecipeBrowser();
  useEffect(() => {
    if (!keyboardBrowseOnly || browserOpen || placeholderIcon) return;
    const onKey = (event: KeyboardEvent) => {
      if (
        isWiringConnection() ||
        !hoveredRef.current ||
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        isEditableKeyboardTarget(event.target) ||
        document.querySelector('[role="dialog"], [role="menu"]')
      )
        return;
      const key = event.key.toLowerCase();
      if (key !== "r" && key !== "u") return;
      event.preventDefault();
      hoveredRef.current = false;
      setHover(undefined);
      openRecipeBrowser(resource, key === "r" ? "recipes" : "uses");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyboardBrowseOnly, browserOpen, resource, placeholderIcon]);
  useEffect(() => {
    const element = rootRef.current;
    if (!element || !onCycle) {
      return;
    }
    const onWheel = (event: WheelEvent) => {
      const delta = event.deltaY || event.deltaX;
      if (!delta || !wheelChangesValues()) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      onCycle(delta > 0 ? 1 : -1);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [onCycle]);

  const menu = (event: ReactMouseEvent) => onChipMenu(event, { ...resource, amount: 1 }, picker);
  const press = useLongPress(menu);
  const [hover, setHover] = useState<{ x: number; y: number }>();
  const name = resourceLabel(resource);
  const hasRecipeChoices = isRecipeResourceGroup(resource);
  const chanceText =
    chance !== undefined && chance < 1 ? `${Math.round(chance * 1000) / 10}%` : undefined;
  const consumeChance = (resource as { consumeChance?: number }).consumeChance;
  const consumeText =
    consumeChance !== undefined && consumeChance < 1
      ? `Used up ${Math.round(consumeChance * 1000) / 10}% of runs, counted in`
      : undefined;
  const unit = amount.unit ?? "";
  const nameSmall = mcTextWidth(name) > 71;
  const nameWraps = measureClean(name, nameSmall ? 6 : 8) > WORDS;
  const numberSmall = kept || !numberFits(amount.text, unit);
  const lines = useMemo<McTipLine[] | undefined>(() => {
    if (!hover) return undefined;
    const reading = kept
      ? undefined
      : amount.unit
        ? `${amount.text}${amount.unit.startsWith("/") ? "" : " "}${amount.unit}`
        : amount.text;
    const extra = [
      ...(reading ? [reading] : []),
      ...(tip ? [tip] : []),
      ...(chanceText ? [`${chanceText} chance, counted in`] : []),
      ...(consumeText ? [consumeText] : []),
    ];
    const out = itemTipLines({ ...resource, name, extra });
    if (hasRecipeChoices) out.splice(1, 0, { text: "左键或 R 查看替代材料的配方，右键或 U 查看用途", tone: "hint" });
    if (picker) out.splice(1, 0, { text: "Scroll to change it", tone: "hint" });
    return out;
  }, [
    amount.text,
    amount.unit,
    chanceText,
    consumeText,
    hover,
    hasRecipeChoices,
    kept,
    name,
    picker,
    resource.id,
    resource.tooltip,
    tip,
  ]);

  return (
    <div
      ref={rootRef}
      role="button"
      draggable={!onSlotTransfer && !handleId}
      onPointerDownCapture={(event) => { if (!onSlotTransfer && !handleId) stageResourceDrag(event, resource); }}
      onDragStart={(event) => {
        if (cancelNativeResourceDrag(event)) return;
        setHover(undefined);
        if (!onSlotTransfer && !handleId) {
          setResourceDragImage(event.dataTransfer, event.currentTarget, resource);
          writeResourceDrag(event.dataTransfer, resource);
        }
      }}
      tabIndex={0}
      className="cc-row nrw-port"
      data-port=""
      data-giant-output={giantOutputSlot}
      data-side={side}
      data-kept={kept ? "" : undefined}
      data-choice={picker ? "" : undefined}
      aria-label={name}
      {...press.handlers}
      onPointerDown={(event) => {
        downAt.current = { x: event.clientX, y: event.clientY };
        setHover(undefined);
        press.handlers.onPointerDown(event);
        onChipDragStart?.(resource, event);
      }}
      onMouseEnter={() => {
        hoveredRef.current = true;
        onHoverSlot(resource);
      }}
      onMouseMove={(event) => {
        onHoverSlot(resource);
        setHover(
          event.buttons === 0 && !isWiringConnection()
            ? { x: event.clientX, y: event.clientY }
            : undefined,
        );
      }}
      onMouseLeave={() => {
        hoveredRef.current = false;
        setHover(undefined);
        onHoverSlot(undefined);
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (
          handleId &&
          (wasRecentWireDrop() ||
            (downAt.current &&
              Math.hypot(event.clientX - downAt.current.x, event.clientY - downAt.current.y) > 5))
        )
          return;
        // The tap that ends a long press is not a second gesture.
        if (press.consumeClick()) {
          return;
        }
        if (onSlotTransfer) {
          onSlotTransfer(false);
          return;
        }
        if (!keyboardBrowseOnly) onBrowseResource({ ...resource, amount: 1 }, "recipes");
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (onSlotTransfer) {
            onSlotTransfer(false);
            return;
          }
          if (!keyboardBrowseOnly) onBrowseResource({ ...resource, amount: 1 }, "recipes");
        }
      }}
      onContextMenu={(event) => {
        if (onSlotContextMenu?.(event)) {
          event.preventDefault();
          event.stopPropagation();
          setHover(undefined);
          return;
        }
        if (onSlotTransfer) {
          event.preventDefault();
          event.stopPropagation();
          onSlotTransfer(true);
          return;
        }
        if (keyboardBrowseOnly) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (event.shiftKey) {
          menu(event);
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        onBrowseResource({ ...resource, amount: 1 }, "uses");
      }}
    >
      {placeholderIcon ?? <RowIcon resource={resource} />}
      <span
        className="cc-num"
        data-unit={unit}
        data-small={numberSmall ? "" : undefined}
        data-energy={amount.energy ? "" : undefined}
      >
        {amount.text}
      </span>
      <span
        className="cc-pname"
        data-small={nameSmall || nameWraps || undefined}
        data-wrap={nameWraps || undefined}
      >
        {name}
      </span>
      {lines && hover ? <McFloatingTip x={hover.x} y={hover.y} lines={lines} /> : null}
      {anchorIds?.map((id) => <PortHandle key={id} id={id} side={side} anchorOnly />)}
      {handleId && <PortHandle id={handleId} side={side} />}
    </div>
  );
}

/** A row's picture, as the card draws it: an item's sprite, a fluid's flat square in its own colour. */
function RowIcon({ resource }: { resource: ResourceAmount }) {
  const fluidArt = useIndexedFluidArt(resource);
  const [failedPath, setFailedPath] = useState<string>();
  const needsIcon = resource.kind === "item" && (!resource.iconPath || resource.iconPath === failedPath);
  const indexed = useMachinePicture(needsIcon ? resource.id : null);
  const display = indexed?.iconPath && needsIcon ? { ...resource, iconPath: indexed.iconPath } : resource;
  if (resource.kind === "fluid")
    return (
      <span
        className="cc-icon cc-swatch"
        role="img"
        aria-label={resourceLabel(resource)}
        style={fluidSwatchStyle(fluidArt)}
      />
    );
  return (
    <span className="cc-icon recipe-resource-art">
      <ResourceArt resource={display} showBeforeFit onIconError={() => setFailedPath(resource.iconPath)} />
    </span>
  );
}
export function useLongPress(onMenu: (event: ReactMouseEvent) => void) {
  const pressTimerRef = useRef<number | undefined>(undefined);
  const pressStartRef = useRef<{ x: number; y: number } | undefined>(undefined);
  const longPressFiredRef = useRef(false);
  const clearPress = useCallback(() => {
    pressStartRef.current = undefined;
    if (pressTimerRef.current !== undefined) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = undefined;
    }
  }, []);
  useEffect(() => clearPress, [clearPress]);
  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType !== "touch") {
      return;
    }
    const at = { clientX: event.clientX, clientY: event.clientY };
    clearPress();
    pressStartRef.current = { x: event.clientX, y: event.clientY };
    longPressFiredRef.current = false;
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = undefined;
      longPressFiredRef.current = true;
      onMenu({
        ...at,
        preventDefault: () => undefined,
        stopPropagation: () => undefined,
      } as ReactMouseEvent);
    }, 450);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    // A finger always jitters; only a real slide cancels the press.
    const start = pressStartRef.current;
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) {
      clearPress();
    }
  };
  return {
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: clearPress,
      onPointerCancel: clearPress,
    },
    consumeClick: () => {
      if (longPressFiredRef.current) {
        longPressFiredRef.current = false;
        return true;
      }
      return false;
    },
  };
}
