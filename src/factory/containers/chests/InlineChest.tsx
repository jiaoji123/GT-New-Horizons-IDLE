import { formatStoredLitres } from "../../../items/fluid-amount";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { LanGuestActions } from "../../../lan/guest-actions";
import type { Stack } from "../../../inventory/model";
import { getInventory, setInventory } from "../../../inventory/store";
import { formatCompact } from "../../../original/format-compact";
import { useStackDisplay } from "../../../inventory/useStackDisplay";
import { inventoryTipLines } from "../../../inventory/stack-tip";
import { isEditableKeyboardTarget } from "../../../original/keyboard";
import { isWiringConnection } from "../../../original/connection-drag";
import { openRecipeBrowser, useRecipeBrowser } from "../../../recipes/browser/browser-state";
import { ResourceArt } from "../../../items/ResourceArt";
import { BackpackItemArt } from "../../../inventory/BackpackItemArt";
import { McFloatingTip } from "../../../items/nei/McTip";
import { resourceLabel, type IndexedResource } from "../../../items/types";
import { gestureChestSlots, transferChestSlot } from "./chest-transfer";
import { chestGridColumns } from "./chests";

function InlineChestTip({ stack, resource, point }: { stack: Stack; resource: IndexedResource; point: { x: number; y: number } }) {
  const [pointer, setPointer] = useState(point);
  useEffect(() => {
    const move = (event: PointerEvent) => setPointer({ x: event.clientX, y: event.clientY });
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);
  return !getInventory().held && <McFloatingTip x={pointer.x} y={pointer.y} lines={inventoryTipLines(stack, resource)} />;
}

type InlineChestProps = { id: string; slots: Array<Stack | null>; accepts?: (stack: Stack) => boolean; maxColumns?: number; compactCounts?: boolean; slotOverlay?: (index: number) => ReactNode } & (
  { onSlots: (slots: Array<Stack | null>) => void; onTake?: never; onInteract?: never } |
  { onTake: (index: number) => void; onSlots?: never; onInteract?: never } |
  { onInteract: (indices: number[], shift: boolean, collect: boolean) => void; onSlots?: never; onTake?: never }
);

export function InlineChest({ id, slots, onSlots, onTake, accepts, onInteract, maxColumns, compactCounts, slotOverlay }: InlineChestProps) {
  const guest = useContext(LanGuestActions);
  const browser = useRecipeBrowser();
  const displayResource = useStackDisplay(slots);
  const [hover, setHover] = useState<{ index: number; x: number; y: number }>();
  const gesture = useRef<{ indices: number[]; right: boolean; pointer: number } | undefined>(undefined);
  const lastPickup = useRef<{ index: number; time: number } | undefined>(undefined);
  const stack = hover && slots[hover.index];
  const apply = (indices: number[], right: boolean, shift = false, collect = false) => {
    if (onInteract) { onInteract(indices, shift, collect); return; }
    const discrete = indices.length === 1 && !collect;
    if (guest) {
      if (discrete) guest({ type: "chest-slot", id, area: "chest", slot: indices[0], right, shift });
      else guest({ type: "chest-gesture", id, slots: indices, right, collect });
      return;
    }
    const current = getInventory();
    const next = discrete ? transferChestSlot(slots, current, "chest", indices[0], right, shift, accepts) :
      gestureChestSlots(slots, current, indices, right, collect, accepts);
    if (next.slots !== slots) onSlots?.(next.slots);
    if (next.inventory.held !== current.held || next.inventory.slots !== current.slots) {
      window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
      setInventory(next.inventory);
    }
  };

  useEffect(() => {
    const release = (event: PointerEvent) => {
      const current = gesture.current;
      if (!current || event.pointerId !== current.pointer) return;
      gesture.current = undefined;
      apply(current.indices, current.right);
    };
    const cancel = () => { gesture.current = undefined; lastPickup.current = undefined; };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
    };
  });
  useEffect(() => {
    if (!stack || browser.open) return;
    const lookup = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((key !== "r" && key !== "u") || event.defaultPrevented || event.repeat || event.isComposing ||
        event.ctrlKey || event.metaKey || event.altKey || isEditableKeyboardTarget(event.target) ||
        isWiringConnection() || document.querySelector('[role="dialog"], [role="menu"]')) return;
      event.preventDefault();
      setHover(undefined);
      openRecipeBrowser(stack.resource, key === "r" ? "recipes" : "uses");
    };
    window.addEventListener("keydown", lookup);
    return () => window.removeEventListener("keydown", lookup);
  }, [browser.open, stack]);

  return <div className="chest-grid chest-inline-grid nodrag nopan"
    style={{ gridTemplateColumns: "repeat(" + Math.min(chestGridColumns(slots.length), maxColumns ?? Infinity) + ", 36px)" }}
    onDoubleClick={(event) => event.stopPropagation()} onContextMenu={onTake ? undefined : (event) => {
      event.preventDefault();
      event.stopPropagation();
    }}>
    {slots.map((item, index) => {
      const countLabel = item && (compactCounts
        ? formatCompact(item.count, true).replace(/k$/, "K")
        : item.resource.kind === "fluid" ? `${formatStoredLitres(item.count)} L` : String(item.count));
      return <button key={index} type="button" className="inventory-slot chest-slot"
        aria-label={item ? resourceLabel(displayResource(item.resource)) + " ×" + item.count : "空格 " + (index + 1)}
        onPointerDown={(event) => {
          if (!event.isPrimary || (event.button !== 0 &&
              (event.button !== 2 || (onTake && item?.resource.kind !== "fluid")))) return;
          event.preventDefault();
          event.stopPropagation();
          if (onTake) {
            if (item?.resource.kind === "fluid" || (event.button === 0 && !getInventory().held)) {
              setHover(undefined);
              onTake(index);
            }
            return;
          }
          const right = event.button === 2, now = performance.now();
          const previous = lastPickup.current;
          lastPickup.current = undefined;
          if (event.shiftKey) apply([index], right, true);
          else if (!right && previous?.index === index && now - previous.time < 350) apply([index], false, false, true);
          else if (getInventory().held) gesture.current = { indices: [index], right, pointer: event.pointerId };
          else {
            if (!right && item) lastPickup.current = { index, time: now };
            apply([index], right);
          }
        }}
        onPointerEnter={(event) => {
          setHover({ index, x: event.clientX, y: event.clientY });
          const current = gesture.current;
          if (current?.pointer === event.pointerId && !current.indices.includes(index)) current.indices.push(index);
        }}
        onContextMenu={onTake && item?.resource.kind === "fluid" ? (event) => {
          event.preventDefault();
          event.stopPropagation();
        } : undefined}
        onPointerLeave={() => setHover(undefined)}
        onClick={(event) => {
          event.stopPropagation();
          if (!event.detail) {
            if (onTake) {
              if (!getInventory().held || item?.resource.kind === "fluid") { setHover(undefined); onTake(index); }
            } else apply([index], false, event.shiftKey);
          }
        }}>
        {item && <><BackpackItemArt resource={displayResource(item.resource)} iconPixelSize={34} />
          <span className="inventory-count" style={compactCounts && countLabel
            ? { fontSize: `min(14px, calc(14px / var(--board-zoom, 1)), ${46 / countLabel.length}px)` }
            : undefined}>{countLabel}</span></>}
        {slotOverlay?.(index)}
      </button>;
    })}
    {stack && hover && !browser.open && <InlineChestTip key={hover.index} point={hover} stack={stack} resource={displayResource(stack.resource)} />}
  </div>;
}
