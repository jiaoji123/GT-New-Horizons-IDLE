import { PixelIcon } from "../items/chrome/pixel-icons";
import { readResourceDrag, resourceDropEvent, type ResourceDrop } from "../items/resource-drag";
import { inventoryTipLines } from "./stack-tip";
import { memo, useCallback, useContext, useEffect, useRef, useState, type DragEvent } from "react";
import { LanGuestActions } from "../lan/guest-actions";
import { createPortal } from "react-dom";
import { Briefcase } from "lucide-react";
import { useStackDisplay } from "./useStackDisplay";
import { ResourceArt } from "../items/ResourceArt";
import { resourceLabel, type IndexedResource } from "../items/types";
import { McFloatingTip } from "../items/nei/McTip";
import { openRecipeBrowser, openWorkbenchRecipeBrowser, useRecipeBrowser } from "../recipes/browser/browser-state";
import { isEditableKeyboardTarget } from "../original/keyboard";
import { getUiScale } from "../original/ui-scale";
import { clickSlot, clickToolboxSlot, clickTrash, moveSlotToTrash, sameItem, distribute, gather, shiftSlot, sortBackpack, HOTBAR_START, returnHeldToBackpack, selectHotbarSlot, type Stack } from "./model";
import { fitsToolbox, TOOLBOX_SIZE } from "./toolbox";
import { StorageSortIcon } from "./StorageSortIcon";
import { useInventoryPosition } from "./useInventoryPosition";
import { getInventory, useInventoryBagView, setInventory } from "./store";
import { isDebugMode } from "../factory/board/debug-mode";
import { debugCropSeed } from "../factory/agriculture/breeding/core";
import { OreFinderDialog } from "../exploration/OreFinderDialog";
import { chestForItem } from "../factory/containers/chests/chests";
import { tankUpgrade } from "../factory/containers/fluids/tank-upgrades";
import { rcTankMaterial } from "../factory/machines/rc-tank/model";
import "./inventory.css";
type Gesture = { indices: number[]; right: boolean; distribute: boolean };
type InventoryPanelProps = {
  targetDocument?: Document;
  craftingStation?: { id: string; title: string };
  onEquip?: (index: number, slot: string) => boolean;
  onWarehouseShift?: (index: number) => void;
};

const TOOLBOX_HOVER_START = 37;
const emptyToolbox: (Stack | null)[] = Array(TOOLBOX_SIZE).fill(null);
const tankItems = new Set([
  "automagy:blockthirstytank", "buildcraft|factory:tankblock", "enderstorage:enderchest@4096", "openblocks:tank",
  "tconstruct:lavatank", "tconstruct:lavatanknether", "gregtech:gt.blockmachines@32014",
  ...[817, 818, 819, 820].map((meta) => `gregtech:gt.blockmachines@${meta}`),
]);

function BackpackItemArt({ resource }: { resource: IndexedResource }) {
  const id = resource.id.toLowerCase().replace(/@0$/, "");
  const compact = resource.kind === "item" && (chestForItem(id) || tankUpgrade(resource) || rcTankMaterial(id) || tankItems.has(id));
  return <ResourceArt resource={resource} iconPixelSize={compact ? 28 : undefined} />;
}

let hotbarVisible = true;
let hotbarSelection: number | null = null;

function InventoryPanelInner({ targetDocument = document, onEquip, onWarehouseShift, craftingStation }: InventoryPanelProps) {
  const targetWindow = targetDocument.defaultView ?? window;
  const embedded = targetDocument !== document;
  const guest = useContext(LanGuestActions);
  const [open, setOpen] = useState(false);
  const [toolboxOpen, setToolboxOpen] = useState(false);
  const [showHotbar, setShowHotbar] = useState(hotbarVisible);
  const [selectedHotbar, setSelectedHotbar] = useState(hotbarSelection);
  const placement = useInventoryPosition(open, targetDocument);
  const { inventory, saveError } = useInventoryBagView();
  const [hover, setHover] = useState<number | null>(null);
  const hovered = hover === null ? null : hover >= TOOLBOX_HOVER_START ? inventory.toolbox?.[hover - TOOLBOX_HOVER_START]
    : hover === 36 ? inventory.trash : inventory.slots[hover];
  const displayResource = useStackDisplay([
    ...(open ? [...inventory.slots, inventory.trash] : !embedded && showHotbar ? inventory.slots.slice(HOTBAR_START) : []),
    ...(open && toolboxOpen ? inventory.toolbox ?? [] : []),
    inventory.held,
  ], hovered?.resource.id);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const pointerFrame=useRef<number|undefined>(undefined);
  const nextPointer=useRef(pointer);
  const schedulePointer=useCallback((point:{x:number;y:number})=>{
    nextPointer.current=point;
    if(pointerFrame.current!==undefined)return;
    pointerFrame.current=targetWindow.requestAnimationFrame(()=>{
      pointerFrame.current=undefined;
      const next=nextPointer.current;
      setPointer(previous=>previous.x===next.x&&previous.y===next.y?previous:next);
    });
  },[targetWindow]);
  useEffect(()=>()=>{if(pointerFrame.current!==undefined)targetWindow.cancelAnimationFrame(pointerFrame.current);pointerFrame.current=undefined;},[targetWindow]);
  useEffect(() => {
    const update = (event: Event) => {
      const point = (event as CustomEvent<{ x: number; y: number }>).detail;
      if ((getInventory().held || hoverRef.current!==null) && Number.isFinite(point?.x) && Number.isFinite(point?.y)) schedulePointer(point);
    };
    targetWindow.addEventListener("fzgtnh-base:inventory-pointer", update);
    return () => targetWindow.removeEventListener("fzgtnh-base:inventory-pointer", update);
  }, [targetWindow,schedulePointer]);
  const [message, setMessage] = useState("");
  const [ghost, setGhost] = useState<{ stack: Stack; x: number; y: number } | null>(null);
  const hotbarPending = useRef(false);
  const gesture = useRef<Gesture | null>(null);
  const quickMove = useRef<{ pointer: number; visited: Set<number> } | null>(null);
  const pendingDrag = useRef<{
    index: number;
    stack: Stack;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const browser = useRecipeBrowser();
  const hoverRef = useRef(hover);
  hoverRef.current = hover;
  useEffect(() => {
    const ignoreKey = (event: KeyboardEvent, allowRepeat = false) =>
      event.defaultPrevented || (!allowRepeat && event.repeat) || event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
      (embedded ? (event.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]") :
        isEditableKeyboardTarget(event.target)) ||
      targetDocument.querySelector('[data-mod-settings], [role="menu"], .tinkers-assembly-overlay:not([data-browser-open])');

    const onHotbarKey = (event: KeyboardEvent) => {
      if (targetDocument.querySelector(".ore-finder-dialog[open]")) return;
      if (event.key === "Escape" && !event.defaultPrevented && !event.isComposing && getInventory().held) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.repeat || hotbarPending.current) return;
        const preferred = hotbarSelection === null ? null : HOTBAR_START + hotbarSelection;
        const complete = (accepted: boolean) => {
          hotbarPending.current = false;
          if (!accepted) {
            setMessage("背包空间不足，手持物品仍保留。");
            return;
          }
          hotbarSelection = null;
          setSelectedHotbar(null);
        };
        if (guest) {
          hotbarPending.current = true;
          guest({ type: "bag-return-held", preferred }, complete);
        } else {
          const next = returnHeldToBackpack(getInventory(), preferred);
          if (next) setInventory(next);
          complete(!!next);
        }
        return;
      }
      if (embedded || ignoreKey(event)) return;
      if (event.code === "KeyZ") {
        event.preventDefault();
        hotbarVisible = !hotbarVisible;
        setShowHotbar(hotbarVisible);
        return;
      }
      if (!hotbarVisible || !/^[1-9]$/.test(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (hotbarPending.current) return;
      const index = Number(event.key) - 1;
      const slot = HOTBAR_START + index;
      const previous = hotbarSelection === null ? null : HOTBAR_START + hotbarSelection;
      const applySelection = () => {
        hotbarSelection = slot === previous ? null : index;
        setSelectedHotbar(hotbarSelection);
      };
      if (guest) {
        hotbarPending.current = true;
        guest({ type: "bag-hotbar", slot, previous }, (accepted) => {
          hotbarPending.current = false;
          if (accepted) applySelection();
        });
        return;
      }
      const next = selectHotbarSlot(getInventory(), slot, previous);
      if (!next) return;
      setInventory(next);
      applySelection();
    };

    const onBackpackKey = (event: KeyboardEvent) => {
      if (event.code !== "KeyE" || ignoreKey(event)) return;
      event.preventDefault();
      gesture.current = null;
      setHover(null);
      setOpen((value) => !value);
    };

    // Backpack hover shortcuts must run before the focused exploration page handles keys.
    const onSlotKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const index = hoverRef.current;
      if ((key !== "r" && key !== "u" && key !== "delete") || embedded || !open || index === null ||
        !placement.panelRef.current?.matches(":hover") || ignoreKey(event, key === "delete")) return;
      if (key === "delete") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (index === 36 || event.shiftKey || event.repeat) return;
        const toolbox = index >= TOOLBOX_HOVER_START;
        const slot = toolbox ? index - TOOLBOX_HOVER_START : index;
        if (guest) guest({ type: "bag-trash-slot", slot, toolbox });
        else setInventory(value => moveSlotToTrash(value, slot, toolbox));
        return;
      }
      const stack = index >= TOOLBOX_HOVER_START ? inventory.toolbox?.[index - TOOLBOX_HOVER_START]
        : index === 36 ? inventory.trash : inventory.slots[index];
      if (!stack) return;
      event.preventDefault();
      event.stopPropagation();
      setHover(null);
      openRecipeBrowser(stack.resource, key === "r" ? "recipes" : "uses");
    };
    const toggle = () => setOpen((value) => !value);
    targetWindow.addEventListener("fzgtnh-base:toggle-backpack", toggle);
    targetWindow.addEventListener("keydown", onSlotKey, true);
    targetWindow.addEventListener("keydown", onHotbarKey, true);
    targetWindow.addEventListener("keydown", onBackpackKey);
    return () => {
      targetWindow.removeEventListener("keydown", onSlotKey, true);
      targetWindow.removeEventListener("keydown", onHotbarKey, true);
      targetWindow.removeEventListener("keydown", onBackpackKey);
      targetWindow.removeEventListener("fzgtnh-base:toggle-backpack", toggle);
    };
  }, [open, inventory, placement.panelRef, targetWindow, targetDocument, embedded, guest]);
  useEffect(() => {
    if (!open) quickMove.current = null;
    if (!open && !inventory.held) return;
    const finish = (event: PointerEvent) => {
      if (quickMove.current?.pointer === event.pointerId) quickMove.current = null;
      const pending = pendingDrag.current;
      pendingDrag.current = null;
      if (pending) {
        setGhost(null);
        if (pending.moved) {
          const hit = targetDocument.elementFromPoint(event.clientX, event.clientY);
          const equipment = hit?.closest<HTMLElement>("[data-fzgtnh-equipment]")?.dataset.fzgtnhEquipment;
          if (equipment && onEquip) {
            onEquip(pending.index, equipment);
            return;
          }
          const target = targetDocument
            .elementFromPoint(event.clientX, event.clientY)
            ?.closest<HTMLElement>("[data-stencil-role]");
          if (target?.dataset.stencilRole)
            window.dispatchEvent(
              new CustomEvent("fzgtnh-base:stencil-clause", {
                detail: { resource: pending.stack.resource, role: target.dataset.stencilRole },
              }),
            );
          return;
        }
        if (guest) guest({ type: "bag", slot: pending.index, right: false });
        else setInventory((value) => clickSlot(value, pending.index, false));
        return;
      }
      const current = gesture.current;
      gesture.current = null;
      if (!current?.distribute) return;
      if (guest) {
        if (current.indices.length > 1) guest({ type: "bag-distribute", slots: current.indices, right: current.right });
        else guest({ type: "bag", slot: current.indices[0], right: current.right });
        return;
      }
      setInventory((value) =>
        current.indices.length > 1
          ? distribute(value, current.indices, current.right)
          : clickSlot(value, current.indices[0], current.right),
      );
    };
    const move = (event: PointerEvent) => {
      if (placement.dragInProgress.current) return;
      if (getInventory().held || hoverRef.current!==null) schedulePointer({ x: event.clientX, y: event.clientY });
      const pending = pendingDrag.current;
      if (!pending) return;
      if (!pending.moved) {
        const distance = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
        if (distance < 5) return;
        pending.moved = true;
      }
      setGhost({ stack: pending.stack, x: event.clientX, y: event.clientY });
    };
    const releaseShift = (event: KeyboardEvent) => {
      if (event.key === "Shift") quickMove.current = null;
    };
    const cancel = () => {
      quickMove.current = null;
      gesture.current = null;
      pendingDrag.current = null;
      setGhost(null);
      setHover(null);
    };
    targetWindow.addEventListener("fzgtnh-base:inventory-external-transfer", cancel);
    targetWindow.addEventListener("pointerup", finish);
    targetWindow.addEventListener("keyup", releaseShift);
    targetWindow.addEventListener("pointermove", move);
    targetWindow.addEventListener("pointercancel", cancel);
    targetWindow.addEventListener("blur", cancel);
    return () => {
      targetWindow.removeEventListener("fzgtnh-base:inventory-external-transfer", cancel);
      targetWindow.removeEventListener("pointerup", finish);
      targetWindow.removeEventListener("keyup", releaseShift);
      targetWindow.removeEventListener("pointermove", move);
      targetWindow.removeEventListener("pointercancel", cancel);
      targetWindow.removeEventListener("blur", cancel);
    };
  }, [open, !!inventory.held, browser.open, guest, targetWindow, targetDocument, onEquip, schedulePointer]);
  const applyResourceDrop = (payload: ResourceDrop | undefined, index: number) => {
    setHover(null);
    if (!payload) {
      setMessage("拖拽未携带物品，请从单个物品图标拖入");
      return;
    }
    const { resource, fromResourceIndex } = payload;
    if (resource.kind !== "item") {
      setMessage("背包只能存放物品");
      return;
    }
    if (guest) {
      guest({ type: "debug", id: resource.id, slot: index, fromResourceIndex });
      return;
    }
    const obtained = fromResourceIndex && isDebugMode() ? debugCropSeed(resource) : resource;
    const bag = getInventory();
    const stack = { resource: obtained, count: 64 };
    if (index === 36) {
      setInventory({ ...bag, trash: stack });
      setMessage("垃圾槽：新放入的物品替换旧物品，可取回当前物品");
      return;
    }
    const old = bag.slots[index];
    if (old && !sameItem(old, stack)) {
      setMessage(bag.slots.some((slot) => !slot) ? "该格已有其他物品，请拖到空格" : "背包已满，请先腾出格子");
      return;
    }
    if (old && old.count >= 64) {
      setMessage("该格物品已满");
      return;
    }
    const slots = bag.slots.slice();
    slots[index] = stack;
    setInventory({ ...bag, slots });
    setMessage("已将该格补满至 64 个");
  };
  const applyResourceDropRef = useRef(applyResourceDrop);
  applyResourceDropRef.current = applyResourceDrop;
  useEffect(() => {
    if (!open) return;
    const handleDrop = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const slot = event.target.closest("[data-resource-drop-slot]");
      const index = slot?.getAttribute("data-resource-drop-slot");
      if (index !== null && index !== undefined) {
        applyResourceDropRef.current((event as CustomEvent<ResourceDrop>).detail, Number(index));
      }
    };
    targetDocument.addEventListener(resourceDropEvent, handleDrop);
    return () => targetDocument.removeEventListener(resourceDropEvent, handleDrop);
  }, [open, targetDocument]);
  const debugDrop = (event: DragEvent, index: number) => {
    event.preventDefault();
    event.stopPropagation();
    applyResourceDrop(readResourceDrag(event.dataTransfer), index);
  };
  const shiftBackpackSlot = (index: number) => {
    if (guest) guest({ type: "bag", slot: index, right: false, mode: "shift" });
    else setInventory((value) => shiftSlot(value, index));
  };
  function interactWithToolboxSlot(index: number, right: boolean) {
    const held = getInventory().held;
    if (held && !fitsToolbox(held.resource)) {
      setMessage("工具箱只可存放工具");
      return;
    }
    setMessage("");
    if (guest) guest({ type: "toolbox-slot", slot: index, right });
    else setInventory(value => clickToolboxSlot(value, index, right));
  }
  return createPortal(
    <>
      {!embedded && <OreFinderDialog inventory={inventory} guest={guest} />}
      {!embedded && showHotbar && (
        <div className="inventory-hotbar ui-zoom nodrag nopan" role="group" aria-label="快捷栏" title="Z 隐藏快捷栏">
          {inventory.slots.slice(HOTBAR_START).map((stack, index) => {
            const slot = HOTBAR_START + index;
            const shownStack = selectedHotbar === index && inventory.held ? inventory.held : stack;
            const item = shownStack && displayResource(shownStack.resource);
            const activate = (right: boolean) => {
              if (guest) guest({ type: "bag", slot, right });
              else setInventory((value) => clickSlot(value, slot, right));
            };
            return <button key={slot} type="button" className="inventory-slot"
              data-selected={selectedHotbar === index ? "" : undefined}
              aria-pressed={selectedHotbar === index}
              aria-label={`快捷栏第${index + 1}格${item ? `：${resourceLabel(item)}` : "：空"}`}
              title={item ? resourceLabel(item) : undefined}
              onClick={() => activate(false)}
              onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); activate(true); }}>
              {item && <><BackpackItemArt resource={item} /><span className="inventory-count">{shownStack?.count}</span></>}
            </button>;
          })}
        </div>
      )}
      {open && (
        <section
          className="inventory-panel ui-zoom nodrag nopan nowheel nokey"
          data-over-browser={browser.open ? "" : undefined}
          ref={placement.panelRef}
          style={placement.style}
          aria-label="背包"
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <header {...placement.dragHandlers}>
            <span>背包</span>
            <div className="inventory-window-actions">
              {craftingStation && <button type="button" title={`打开合成站 · ${craftingStation.title}`}
                aria-label={`打开合成站 · ${craftingStation.title}`} onClick={() => openWorkbenchRecipeBrowser(craftingStation.id)}>
                <PixelIcon name="craftingTable" style={{ width: 16, height: 16 }} />
              </button>}
              <button type="button" title={toolboxOpen ? "收起工具箱" : "打开工具箱"}
                aria-label={toolboxOpen ? "收起工具箱" : "打开工具箱"} aria-expanded={toolboxOpen}
                onClick={() => { setHover(null); setToolboxOpen(value => !value); }}>
                <Briefcase size={16} aria-hidden="true" />
              </button>
              <button type="button" title="整理背包" aria-label="整理背包" onClick={() => {
                if (guest) guest({ type: "bag-sort" });
                else setInventory(sortBackpack);
              }}><StorageSortIcon /></button>
              <button onClick={placement.reset} title="复位到默认位置" aria-label="复位背包位置">
                ↺
              </button>
              <button
                onClick={() => {
                  gesture.current = null;
                  setOpen(false);
                  setHover(null);
                }}
                title="隐藏背包（E）"
              >
                ×
              </button>
            </div>
          </header>
          {toolboxOpen && <section className="inventory-toolbox" aria-label="工具箱">
            <div className="inventory-toolbox-title">工具箱</div>
            <div className="inventory-grid" role="group" aria-label="27格工具箱">
              {(inventory.toolbox ?? emptyToolbox).map((stack, index) => (
                <button key={index} type="button" className="inventory-slot"
                  aria-label={`工具箱第${index + 1}格${stack ? " " + resourceLabel(displayResource(stack.resource)) : " 空"}`}
                  onPointerEnter={() => setHover(TOOLBOX_HOVER_START + index)}
                  onPointerLeave={() => setHover(null)}
                  onPointerDown={(event) => {
                    if (event.button !== 0 && event.button !== 2) return;
                    event.preventDefault();
                    event.stopPropagation();
                    nextPointer.current = { x: event.clientX, y: event.clientY };
                    setPointer(nextPointer.current);
                    interactWithToolboxSlot(index, event.button === 2);
                  }}
                  onClick={event => { if (event.detail === 0) interactWithToolboxSlot(index, false); }}>
                  {stack && <>
                    <BackpackItemArt resource={displayResource(stack.resource)} />
                    <span className="inventory-count">{stack.count}</span>
                  </>}
                </button>
              ))}
            </div>
          </section>}
          <div className="inventory-grid" role="group" aria-label="36格背包">
            {inventory.slots.map((stack, index) => (
              <button
                key={index}
                className="inventory-slot"
                data-hotbar={index >= HOTBAR_START ? "" : undefined}
                draggable={!!stack && !browser.open}
                onDragStart={(event) => {
                  if (quickMove.current) { event.preventDefault(); return; }
                  if (!stack || browser.open) return;
                  event.dataTransfer.setData("application/x-fzgtnh-inventory-slot", String(index));
                  event.dataTransfer.setData(
                    "application/x-fzgtnh-recipe-resource",
                    JSON.stringify(stack.resource),
                  );
                  event.dataTransfer.setData("text/plain", resourceLabel(displayResource(stack.resource)));
                  event.dataTransfer.effectAllowed = "copy";
                }}
                aria-label={`第${index + 1}格${stack ? ` ${resourceLabel(displayResource(stack.resource))} ${stack.count}个` : " 空"}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "copy";
                }}
                data-resource-drop-slot={index}
                onDrop={(event) => debugDrop(event, index)}
                onPointerDown={(event) => {
                  if (event.button !== 0 && event.button !== 2) return;
                  event.preventDefault();
                  event.stopPropagation();
                  nextPointer.current={x:event.clientX,y:event.clientY};
                  setPointer(nextPointer.current);
                  if (event.shiftKey) {
                    if (onWarehouseShift && targetDocument.querySelector("[data-fzgtnh-warehouse]")) {
                      onWarehouseShift(index);
                      return;
                    }
                    if (event.button === 0 && event.isPrimary && !inventory.held && !browser.open && !embedded &&
                      !targetDocument.querySelector(".chest-window")) {
                      quickMove.current = { pointer: event.pointerId, visited: new Set([index]) };
                    }
                    shiftBackpackSlot(index);
                    return;
                  }
                  // In the recipe browser a press can become a drag to a takes/makes column. Wait for movement;
                  // a release without movement still behaves like the normal click.
                  if ((browser.open || embedded) && stack && !inventory.held && event.button === 0) {
                    pendingDrag.current = {
                      index,
                      stack,
                      startX: event.clientX,
                      startY: event.clientY,
                      moved: false,
                    };
                    return;
                  }
                  if (guest && !inventory.held) {
                    guest({ type: "bag", slot: index, right: event.button === 2 });
                    return;
                  }
                  gesture.current = {
                    indices: [index],
                    right: event.button === 2,
                    distribute: !!inventory.held,
                  };
                  if (!inventory.held)
                    setInventory((value) => clickSlot(value, index, event.button === 2));
                }}
                onPointerEnter={(event) => {
                  setHover(index);
                  const drag = quickMove.current;
                  if (drag && drag.pointer === event.pointerId && event.shiftKey && (event.buttons & 1) &&
                    !inventory.held && !browser.open && !embedded && !drag.visited.has(index)) {
                    drag.visited.add(index);
                    if (stack) shiftBackpackSlot(index);
                    return;
                  }
                  const current = gesture.current;
                  if (current?.distribute && !current.indices.includes(index))
                    current.indices.push(index);
                }}
                onPointerLeave={() => setHover(null)}
                onDoubleClick={(event) => {
                  if (event.shiftKey) return;
                  gesture.current = null;
                  if (guest) {
                    guest({ type: "bag", slot: index, right: false, mode: "gather" });
                    return;
                  }
                  setInventory((value) =>
                    gather(value.held ? value : clickSlot(value, index, false)),
                  );
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    if (guest) {
                      guest({ type: "bag", slot: index, right: false, mode: event.shiftKey ? "shift" : undefined });
                      return;
                    }
                    setInventory((value) =>
                      event.shiftKey ? shiftSlot(value, index) : clickSlot(value, index, false),
                    );
                  }
                }}
              >
                {stack && (
                  <>
                    <BackpackItemArt resource={displayResource(stack.resource)} />
                    <span className="inventory-count">{stack.count}</span>
                  </>
                )}
              </button>
            ))}
          </div>
          <div className="inventory-footer">
            <p role="status">
              {saveError
                ? "背包保存失败，请检查浏览器存储空间"
                : message || "E 收起 · R 配方 · U 用途 · Shift 快速移动"}
            </p>
            <button
              className="inventory-slot inventory-trash"
              aria-label="垃圾槽"
              title="垃圾槽：再次放入会删除旧物品；空手点击可取回"
              onPointerEnter={() => setHover(36)}
              onPointerLeave={() => setHover(null)}
              onPointerDown={(event) => {
                if (event.button !== 0 && event.button !== 2) return;
                event.preventDefault();
                event.stopPropagation();
                gesture.current = null;
                if (guest) guest({ type: "bag-trash", right: event.button === 2 });
                else setInventory((value) => clickTrash(value, event.button === 2));
              }}
              onPointerUp={(event) => {
                if (!gesture.current) return;
                const right = gesture.current.right;
                gesture.current = null;
                event.stopPropagation();
                if (guest) guest({ type: "bag-trash", right, heldOnly: true });
                else setInventory((value) => (value.held ? clickTrash(value, right) : value));
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                if (guest) guest({ type: "bag-trash", right: false });
                else setInventory((value) => clickTrash(value, false));
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "copy";
              }}
              data-resource-drop-slot={36}
              onDrop={(event) => debugDrop(event, 36)}
            >
              {inventory.trash ? (
                <>
                  <BackpackItemArt resource={displayResource(inventory.trash.resource)} />
                  <span className="inventory-count">{inventory.trash.count}</span>
                </>
              ) : (
                <span className="inventory-trash-icon" aria-hidden>
                  ⌫
                </span>
              )}
            </button>
          </div>
        </section>
      )}
      {open && hovered && !inventory.held && !ghost && (
        <McFloatingTip
          targetDocument={targetDocument}
          x={pointer.x}
          y={pointer.y}
          lines={inventoryTipLines(hovered, displayResource(hovered.resource))}
        />
      )}
      {inventory.held &&
        createPortal(
          <div
            className="inventory-held ui-zoom"
            style={{ left: pointer.x / getUiScale() + 8, top: pointer.y / getUiScale() + 8 }}
          >
            <ResourceArt resource={displayResource(inventory.held.resource)} />
            <span className="inventory-count">{inventory.held.count}</span>
          </div>,
          targetDocument.body,
        )}
      {ghost && (
        <div
          className="inventory-drag-ghost ui-zoom"
          style={{ left: ghost.x / getUiScale() + 8, top: ghost.y / getUiScale() + 8 }}
        >
          <ResourceArt resource={displayResource(ghost.stack.resource)} />
          <span className="inventory-count">{ghost.stack.count}</span>
        </div>
      )}
    </>,
    targetDocument.body,
  );
}

// The backpack tracks its own store; a card moving on the board must not redraw it.
export const InventoryPanel = memo(InventoryPanelInner);
