import { useBatchedNodeInternals } from "../../../original/virtual/batched-node-internals";
import { PATTERN_CHEST_PORT } from "../../wires/model";
import { acceptsPattern } from "../../../recipes/tinkers/pattern-chest";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { ResourceArt } from "../../../items/ResourceArt";
import { resourceLabel } from "../../../items/types";
import { getInventory, setInventory, useInventory } from "../../../inventory/store";
import { sortBackpack, sortStorageSlots, type Inventory, type Stack } from "../../../inventory/model";
import { StorageSortIcon } from "../../../inventory/StorageSortIcon";
import { InlineChest } from "./InlineChest";
import { settleChestHand, transferChestSlot } from "./chest-transfer";
import { LanGuestActions } from "../../../lan/guest-actions";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import { openRecipeBrowser } from "../../../recipes/browser/browser-state";
import { inventoryTipLines } from "../../../inventory/stack-tip";
import { useStackDisplay } from "../../../inventory/useStackDisplay";
import { McFloatingTip } from "../../../items/nei/McTip";
import { getUiScale } from "../../../original/ui-scale";
import { CHEST_PORT, portId } from "../../wires/model";
import { PortHandle } from "../../wires/PortHandle";
import { ResourcePicker } from "../../../recipes/browser/ResourcePicker";
import { chineseResourceName } from "../../../localization/resource-names";
import { defaultChestRouting, type ChestRouting } from "./chest-routing";
import { chestById, chestGridColumns } from "./chests";
import "../../../inventory/inventory.css";
import "./chest-card.css";

import type { MachinePayments } from "../../machines/machine-payments";

export type ChestNode = Node<
  { title: string; chestId: string; paidDevices?: MachinePayments; slots: Array<Stack | null>; routing?: ChestRouting },
  "chest"
>;

const emptySlots = (count: number): Array<Stack | null> => Array(count).fill(null);
type ChestClick = { area: "chest" | "bag"; slot: number; right: boolean; shift: boolean };

export function ChestWindow({
  id,
  title,
  chestId,
  slots,
  onSlots,
  onTransfer,
  onSort,
  onClose,
}: {
  id: string;
  title: string;
  chestId: string;
  slots: Array<Stack | null>;
  onSlots: (next: Array<Stack | null>) => void;
  onTransfer?: (slots: Array<Stack | null>, inventory: Inventory) => void;
  onSort: () => void;
  onClose: () => void;
}) {
  const guest = useContext(LanGuestActions);
  const chest = chestById(chestId);
  const { inventory } = useInventory();
  const [pendingClicks, setPendingClicks] = useState<ChestClick[]>([]);
  const preview = useMemo(() => pendingClicks.reduce(
    (state, click) => transferChestSlot(state.slots, state.inventory, click.area, click.slot, click.right, click.shift, chest.patternOnly ? acceptsPattern : undefined),
    { slots, inventory },
  ), [slots, inventory, pendingClicks]);
  const [localHeld, setHeld] = useState<Stack | null>(() => getInventory().held);
  const held = guest ? preview.inventory.held : onTransfer ? inventory.held : localHeld;
  const displayResource = useStackDisplay([...preview.slots, ...preview.inventory.slots, held]);
  const [message, setMessage] = useState("");
  const [hover, setHover] = useState<Stack | null>(null);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const quickMove = useRef<{ pointer: number; visited: Set<string> } | undefined>(undefined);
  const skipPointerClick = useRef(false);
  const slotsRef = useRef(slots);
  slotsRef.current = slots;

  useEffect(() => {
    // The chest window owns the cursor while it is open, so a stack already in hand is not hidden behind it.
    if (!guest && !onTransfer && getInventory().held) setInventory({ ...getInventory(), held: null });
  }, [guest, onTransfer]);

  useEffect(() => {
    const move = (event: PointerEvent) => setPointer({ x: event.clientX, y: event.clientY });
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  useEffect(() => {
    const cancel = () => { quickMove.current = undefined; };
    const release = (event: PointerEvent) => {
      if (event.pointerId === quickMove.current?.pointer) cancel();
    };
    const keyup = (event: KeyboardEvent) => { if (event.key === "Shift") cancel(); };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", cancel);
    };
  }, []);

  const click = (area: "chest" | "bag", index: number, right: boolean, shift: boolean) => {
    setMessage("");
    if (guest) {
      const action = { area, slot: index, right, shift };
      setPendingClicks((current) => [...current, action]);
      guest({ type: "chest-slot", id, ...action }, () => {
        setPendingClicks((current) => current.filter((click) => click !== action));
      });
      return;
    }
    const current = getInventory();
    const next = transferChestSlot(slotsRef.current, { ...current, held: onTransfer ? current.held : held }, area, index, right, shift, chest.patternOnly ? acceptsPattern : undefined);
    if (onTransfer) {
      slotsRef.current = next.slots;
      onTransfer(next.slots, next.inventory);
      return;
    }
    if (next.slots !== slotsRef.current) {
      slotsRef.current = next.slots;
      onSlots(next.slots);
    }
    if (next.inventory.slots !== current.slots) setInventory({ ...current, slots: next.inventory.slots });
    setHeld(next.inventory.held);
  };

  const close = () => {
    if (guest) {
      // Queue settlement after any preceding chest clicks, including a pickup that has not yet been acknowledged.
      guest({ type: "chest-close", id });
    } else if (held) {
      const current = getInventory();
      const next = settleChestHand(slotsRef.current, { ...current, held }, chest.patternOnly ? acceptsPattern : undefined);
      if (onTransfer) {
        onTransfer(next.slots, next.inventory);
      } else {
        if (next.slots !== slotsRef.current) onSlots(next.slots);
        if (next.inventory.slots !== current.slots) setInventory({ ...current, slots: next.inventory.slots });
        setHeld(next.inventory.held);
      }
      if (next.inventory.held) {
        setMessage("背包和箱子都满了，请先放下手中的物品");
        return;
      }
    }
    onClose();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (held || !hover || event.ctrlKey || event.altKey || event.metaKey) return;
      const key = event.key.toLowerCase();
      if (key !== "r" && key !== "u") return;
      event.preventDefault();
      onClose();
      openRecipeBrowser(hover.resource, key === "r" ? "recipes" : "uses");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [held, hover, onClose]);

  const grid = (side: "chest" | "bag", items: Array<Stack | null>) =>
    items.map((stack, index) => (
      <button
        key={`${side}-${index}`}
        type="button"
        className="inventory-slot chest-slot"
        aria-label={
          stack
            ? `${resourceLabel(stack.resource)} ${stack.count}个`
            : `第 ${index + 1} 格，空`
        }
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          skipPointerClick.current = false;
          if (!event.shiftKey || held) return;
          event.preventDefault();
          skipPointerClick.current = true;
          quickMove.current = { pointer: event.pointerId, visited: new Set([side + ":" + index]) };
          if (stack) click(side, index, false, true);
        }}
        onPointerEnter={(event) => {
          setHover(stack);
          const drag = quickMove.current;
          const slot = side + ":" + index;
          if (!drag || drag.pointer !== event.pointerId || held ||
              !event.shiftKey || !(event.buttons & 1) || drag.visited.has(slot)) return;
          drag.visited.add(slot);
          if (stack) click(side, index, false, true);
        }}
        onPointerLeave={() => setHover(null)}
        onClick={(event) => {
          if (event.detail > 0 && skipPointerClick.current) {
            skipPointerClick.current = false;
            return;
          }
          if (event.detail > 0) setPointer({ x: event.clientX, y: event.clientY });
          click(side, index, false, event.shiftKey);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          setPointer({ x: event.clientX, y: event.clientY });
          click(side, index, true, event.shiftKey);
        }}
      >
        {stack && (
          <>
            <ResourceArt resource={displayResource(stack.resource)} iconPixelSize={34} />
            <span className="inventory-count">{stack.count}</span>
          </>
        )}
      </button>
    ));

  const columns = chestGridColumns(chest.slots);

  return createPortal(
    <div
      className="chest-overlay ui-zoom nokey"
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) close();
      }}
    >
      <section className="chest-window" role="dialog" aria-label={title}>
        <header className="chest-header">
          <span>{title}</span>
          <span className="chest-capacity">{chest.slots} 格</span>
          <button type="button" className="chest-close chest-sort" onClick={onSort} title="整理箱子" aria-label="整理箱子">
            <StorageSortIcon />
          </button>
          <button type="button" className="chest-close" onClick={close} title="关闭">
            ×
          </button>
        </header>
        <div className="chest-section">
          <div className="chest-grid" style={{ gridTemplateColumns: `repeat(${columns}, 36px)` }}>
            {grid("chest", preview.slots)}
          </div>
        </div>
        <div className="chest-section chest-bag">
          <div className="chest-label">
            <span>背包</span>
            <button type="button" className="chest-close chest-sort" title="整理背包" aria-label="整理背包"
              onClick={() => {
                if (guest) guest({ type: "bag-sort" });
                else setInventory(sortBackpack);
              }}>
              <StorageSortIcon />
            </button>
          </div>
          <div className="chest-grid" style={{ gridTemplateColumns: "repeat(9, 36px)" }}>
            {grid("bag", preview.inventory.slots)}
          </div>
        </div>
        {message && <div className="chest-message">{message}</div>}
      </section>
      {held && (
        <div
          className="chest-held"
          style={{ left: pointer.x / getUiScale() + 8, top: pointer.y / getUiScale() + 8 }}
        >
          <ResourceArt resource={displayResource(held.resource)} />
          <span className="inventory-count">{held.count}</span>
        </div>
      )}
      {hover && !held && (
        <McFloatingTip
          x={pointer.x}
          y={pointer.y}
          zIndex={20002}
          lines={inventoryTipLines(hover, displayResource(hover.resource))}
        />
      )}
    </div>,
    document.body,
  );
}

export const CanvasChestView = createContext({
  expanded: false,
  overrides: new Map<string, boolean>(),
  toggle: (_id: string) => {},
});

export function ChestCard({ id, data, selected }: NodeProps<ChestNode>) {
  const { updateNodeData } = useReactFlow<ChestNode>();
  const guest = useContext(LanGuestActions);
  const [picker, setPicker] = useState<"input" | "output" | null>(null);
  const routing = data.routing ?? defaultChestRouting;
  const configure = (next: ChestRouting) => {
    const routing = { ...next, lastOutput: undefined };
    if (guest) guest({ type: "chest-routing", id, routing });
    else updateNodeData(id, { routing });
  };
  const [open, setOpen] = useState(false);
  const chestView = useContext(CanvasChestView);
  const inline = chestView.overrides.get(id) ?? chestView.expanded;
  const [panel, setPanel] = useState(false);
  const updateInternals = useBatchedNodeInternals();
  useLayoutEffect(() => {
    updateInternals(id);
  }, [id, inline, panel, routing.mode, routing.input, routing.output, updateInternals]);
  const chest = chestById(data.chestId);
  const slots = useMemo(
    () => data.slots?.length === chest.slots ? data.slots : emptySlots(chest.slots),
    [data.slots, chest.slots],
  );
  const sort = () => {
    if (guest) guest({ type: "chest-sort", id });
    else {
      const sorted = sortStorageSlots(slots);
      if (sorted !== slots) updateNodeData(id, { slots: sorted });
    }
  };
  return (
    <>
      <div
        className="cc-card base-empty-card chest-card"
        data-node-glance-root=""
        data-chest-inline={inline ? "" : undefined}
        data-selected={selected ? "" : undefined}
        onDoubleClick={(event) => {
          event.stopPropagation();
          if ((event.target as HTMLElement).closest("button, .cc-settings, .chest-inline-grid")) return;
          setOpen(true);
        }}
      >
        <div className="cc-head card-drag">
          <button
            type="button"
            className="cc-key nodrag"
            data-glyph="menu"
            aria-label="卡片操作"
            aria-haspopup="menu"
            onClick={(event) => openCardActions(id, event.currentTarget)}
          />
          {!chest.patternOnly && <button
            type="button"
            className="cc-key nodrag"
            data-glyph="gear"
            aria-label="箱子信息"
            aria-expanded={panel}
            onClick={(event) => {
              event.stopPropagation();
              setPanel((value) => !value);
            }}
          />}
          <button type="button" className="cc-key nodrag" data-glyph="chest-inline"
            aria-pressed={inline} aria-label="在画布展开箱子" title={inline ? "收起箱子格子" : "在画布展开箱子"}
            onClick={() => chestView.toggle(id)} />
          <button type="button" className="cc-key nodrag storage-sort-key"
            aria-label="整理箱子" title="整理箱子" onClick={sort}><StorageSortIcon /></button>
          <CardTitle id={id}>{data.title}</CardTitle>
        </div>
        {panel && (
          <div className="cc-settings nodrag nopan nowheel">
            <div>容量：{chest.slots} 格</div>
            <div>双击卡片打开箱子和背包</div>
            <label>输出模式 <select value={routing.mode} onChange={(event) =>
              configure({ ...routing, mode: event.target.value as ChestRouting["mode"],
                output: event.target.value === "specified" ? routing.output.slice(0, 1) : routing.output })}>
              <option value="specified">指定物品</option>
              <option value="round-robin">轮询</option>
              <option value="ordered">按顺序</option>
            </select></label>
            {(["input", "output"] as const).map((side) => (
              <div className="chest-routing-list" key={side}>
                <div>{side === "input" ? "输入白名单" : "输出白名单"}
                  <button type="button" onClick={() => setPicker(side)}>＋</button>
                </div>
                {routing[side].length === 0 && <div>{side === "output" && routing.mode === "specified"
                  ? "请选择一种物品" : "允许所有物品"}</div>}
                {routing[side].map((item, index) => (
                  <div key={item}>
                    <span>{chineseResourceName({ id: item, kind: "item" }) ?? item}</span>
                    {side === "output" && routing.mode !== "specified" && <button type="button"
                      title="上移" disabled={!index} onClick={() => {
                        const output = routing.output.slice();
                        [output[index - 1], output[index]] = [output[index], output[index - 1]];
                        configure({ ...routing, output });
                      }}>↑</button>}
                    <button type="button" title="移除" onClick={() =>
                      configure({ ...routing, [side]: routing[side].filter((id) => id !== item) })}>×</button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        <div className={inline ? "cc-pic chest-inline-content" : "cc-pic chest-picture"}>
          {!chest.patternOnly && <PortHandle side="input" id={portId("input", CHEST_PORT)} />}
          <PortHandle side="output" id={chest.patternOnly ? PATTERN_CHEST_PORT : portId("output", CHEST_PORT)} />
          {inline
            ? <InlineChest id={id} slots={slots} accepts={chest.patternOnly ? acceptsPattern : undefined} onSlots={(next) => updateNodeData(id, { slots: next })} />
            : <>
                <img className="cc-art" src={chest.art} alt="" draggable={false} />
                <div className="cc-count base-machine-count" data-run="×1" aria-label="箱子数量1" />
                <div className="chest-card-capacity">{chest.slots} 格</div>
              </>}
        </div>
        <div
          className="cc-glance"
          data-node-detail="glance"
          data-count="×1"
          data-name={data.title}
          aria-hidden
          style={{ backgroundImage: `url(${JSON.stringify(chest.art)})` }}
        />
      </div>
      {picker && createPortal(
        <div className="chest-overlay chest-routing-picker ui-zoom" onClick={(event) => event.stopPropagation()}>
          <ResourcePicker role={picker === "input" ? "takes" : "makes"} onClose={() => setPicker(null)}
            onPick={(resource) => {
              if (resource.kind !== "item" || routing[picker].includes(resource.id) || routing[picker].length >= 128) return;
              configure({ ...routing, [picker]: picker === "output" && routing.mode === "specified"
                ? [resource.id] : [...routing[picker], resource.id] });
            }} />
        </div>, document.body)}
      {open && (
        <ChestWindow
          id={id}
          title={data.title}
          chestId={data.chestId}
          slots={slots}
          onSlots={(next) => updateNodeData(id, { slots: next })}
          onSort={sort}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
