import { openRecipeBrowser, useRecipeBrowser } from "../../recipes/browser/browser-state";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { CardTitle } from "../board/CardTitle";
import { openCardActions } from "../board/BoardContextMenu";
import { WorldNodeAccess, WorldNodes } from "../board/world-nodes";
import { LocateBoardNode } from "../board/locate-node";
import type { BoardNode } from "../board/node-types";
import type { MachineNode } from "../machines/MachineCard";
import { useMachinePicture } from "../machines/useMachinePicture";
import { getInventory, setInventory } from "../../inventory/store";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Box, Droplet, Grid2X2, Layers, Settings, SquareStack } from "lucide-react";
import { McFloatingTip, resourceModName } from "../../items/nei/McTip";
import { inventoryTipLines } from "../../inventory/stack-tip";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import type { Stack } from "../../inventory/model";
import { BackpackItemArt } from "../../inventory/BackpackItemArt";
import { getUiScale } from "../../original/ui-scale";
import { formatCompact } from "../../original/format-compact";
import { ResourceArt } from "../../items/ResourceArt";
import { resourceLabel } from "../../items/types";
import { changeManagedTankUpgrade, managedDrawer, managedResourceKey, managedTankSlotLocked, managedTankSlots, managerLinks, isDrawerManager, transferManagedStock, type ManagedDrawer } from "./drawer-manager";
import { PortHandle } from "./PortHandle";
import { portId, CHEST_PORT } from "./model";
import { LanGuestActions } from "../../lan/guest-actions";
import { tankCapacity } from "../containers/fluids/tank-upgrades";
import { bufferCapacity, changeDrawerUpgrade, drawerUpgradeLocked } from "./buffer-upgrades";
import "./drawer-upgrade.css";
import "./drawer-manager.css";

export function DrawerManagerCard({ id, data, selected }: NodeProps<MachineNode>) {
  const [open, setOpen] = useState(false);
  const picture = useMachinePicture(data.machineItemId);
  return <div className="cc-card base-empty-card" data-node-glance-root="" data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag"><button type="button" className="cc-key nodrag" data-glyph="menu"
      aria-label="卡片操作" onClick={(event) => openCardActions(id, event.currentTarget)} />
      <CardTitle id={id}>{data.title}</CardTitle></div>
    <div className="cc-pic" onDoubleClick={(event) => { event.stopPropagation(); setOpen(true); }}>
      {picture && <span className="cc-machine base-machine-art"><ResourceArt resource={picture} iconPixelSize={109} /></span>}
      <PortHandle side="output" id={portId("output", CHEST_PORT)} />
    </div>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} data-count="×1" aria-hidden
      style={picture?.iconPath ? { backgroundImage: "url(" + JSON.stringify(picture.iconPath) + ")" } : undefined} />
    {open && <DrawerManagerWindow managerId={id} close={() => setOpen(false)} />}
  </div>;
}

function DrawerEntry({ drawer, action, onHover }: {
  drawer: ManagedDrawer; action?: ReactNode;
  onHover: (hover?: { stack: Stack; x: number; y: number }) => void;
}) {
  const { getNode, updateNodeData } = useReactFlow<BoardNode>();
  const guest = useContext(LanGuestActions);
  const world = useContext(WorldNodeAccess);
  const read = () => world?.read().find((node) => node.id === drawer.id) ?? getNode(drawer.id);
  const { resource, count } = drawer.data;
  const capacity = drawer.type === "buffer" ? bufferCapacity(drawer.data) : tankCapacity(drawer.data.upgrade?.resource, drawer.data.debugUnlimited);
  const tankSlot = (index: number, shift: boolean) => {
    const current = read();
    if (current?.type !== "tank") return;
    if (guest) { guest({ type: "drawer-manager-tank-upgrade", id: current.id, index, shift }); return; }
    const result = changeManagedTankUpgrade(current, getInventory(), index, shift);
    if (result) {
      if (world) world.update(current.id, () => result.node);
      else updateNodeData(current.id, result.node.data);
      setInventory(result.inventory);
    }
  };
  const upgrade = (index: number, shift: boolean) => {
    const current = read();
    if (current?.type !== "buffer") return;
    const occupied = !!current.data.drawerUpgrades?.[index];
    const bag = getInventory();
    if ((occupied && !shift && bag.held) || (!occupied && !bag.held)) return;
    const remove = occupied ? index : undefined;
    const install = occupied ? undefined : index;
    if (guest) { guest({ type: "buffer-upgrade", id: current.id, remove, install, shift }); return; }
    const result = changeDrawerUpgrade(current.data, bag, shift, remove, install);
    if (result && typeof result !== "string") {
      if (world) world.update(current.id, (node) => node.type === "buffer" ? { ...node, data: { ...node.data, ...result.patch } } : node);
      else updateNodeData(current.id, result.patch);
      setInventory(result.inventory);
    }
  };
  const upgrades = drawer.type === "buffer" ? drawer.data.drawerUpgrades ?? [] : managedTankSlots(drawer.data);
  return <div className="drawer-manager-row">
    <div className="drawer-manager-art" onPointerMove={(event) => onHover({
      stack: { resource, count }, x: event.clientX, y: event.clientY,
    })} onPointerLeave={() => onHover()}>
      <BackpackItemArt resource={resource} iconPixelSize={34} />
    </div>
    <span className="drawer-manager-name">{resourceLabel(resource)}</span>
    <span className="drawer-manager-capacity">{count.toLocaleString()} / {Number.isFinite(capacity) ? capacity.toLocaleString() : "∞"}
      {drawer.type === "tank" ? " L" : ""}</span>
    <div className="drawer-upgrade-grid">
      {Array.from({ length: 5 }, (_, index) => {
        const item = upgrades[index];
        const locked = drawer.type === "buffer" ? drawerUpgradeLocked(drawer.data, index) : managedTankSlotLocked(drawer.data, index);
        const label = item ? resourceLabel(item) : "空升级槽";
        return <button type="button" className="drawer-upgrade-slot" key={index} disabled={locked}
          data-locked={locked || undefined} title={locked ? label + " · 拆下后库存超限" : label} aria-label={label}
          onClick={(event) => drawer.type === "buffer" ? upgrade(index, event.shiftKey) : tankSlot(index, event.shiftKey)}>
          {item ? <ResourceArt resource={item} iconPixelSize={30} /> : <span aria-hidden>⇧</span>}
        </button>;
      })}
    </div>
    {action}
  </div>;
}

function DrawerStockTip({ stack, x, y }: { stack: Stack; x: number; y: number }) {
  const resource = stack.resource;
  const display = useStackDisplay([stack], resource.id);
  const fluid = useMachinePicture(resource.kind === "fluid" ? resource.id : null, "fluid");
  return <McFloatingTip x={x} y={y} lines={inventoryTipLines(stack, fluid ? { ...resource, ...fluid } : display(resource))} />;
}

function stockGroups(drawers: ManagedDrawer[], merge: boolean) {
  const groups = new Map<string, ManagedDrawer[]>();
  for (const drawer of drawers) {
    const key = merge ? managedResourceKey(drawer.data.resource) : drawer.id;
    const group = groups.get(key) ?? [];
    group.push(drawer);
    groups.set(key, group);
  }
  return groups;
}

const sortLabels = { name: "名称", count: "数量", mod: "模组" };
type StockSort = keyof typeof sortLabels;
const typeLabels = { all: "全部", item: "仅物品", fluid: "仅流体" };
type StockType = keyof typeof typeLabels;
const nextType: Record<StockType, StockType> = { all: "item", item: "fluid", fluid: "all" };

function DrawerTool({ label, active, onClick, children }: {
  label: string; active?: boolean; onClick: () => void; children: ReactNode;
}) {
  const [hover, setHover] = useState<{ x: number; y: number }>();
  return <>
    <button type="button" className="drawer-manager-tool" aria-label={label} aria-pressed={active} onClick={onClick}
      onPointerMove={(event) => setHover({ x: event.clientX, y: event.clientY })}
      onPointerLeave={() => setHover(undefined)}>{children}</button>
    {hover && <McFloatingTip {...hover} lines={[{ text: label, tone: "name" }]} />}
  </>;
}

export function DrawerManagerWindow({ managerId, drawerId, close, onLocate }: {
  managerId?: string; drawerId?: string; close: () => void; onLocate?: (id: string) => void;
}) {
  const nodes = useContext(WorldNodes);
  const { getNode, updateNodeData } = useReactFlow<BoardNode>();
  const guest = useContext(LanGuestActions);
  const world = useContext(WorldNodeAccess);
  const locateOnBoard = useContext(LocateBoardNode);
  const locate = onLocate ?? locateOnBoard;
  const [manage, setManage] = useState(false);
  const [merge, setMerge] = useState(true);
  const [sort, setSort] = useState<StockSort>("name");
  const [ascending, setAscending] = useState(true);
  const [sortOpen, setSortOpen] = useState(false);
  const [kind, setKind] = useState<StockType>("all");
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | undefined>(undefined);
  const [linked, setLinked] = useState(true);
  const [query, setQuery] = useState("");
  const { open: browserOpen } = useRecipeBrowser();
  const [hover, setHover] = useState<{ stack: Stack; x: number; y: number }>();
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || browserOpen) return;
      event.stopImmediatePropagation();
      close();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [close, browserOpen]);
  useEffect(() => {
    const lookup = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (browserOpen || !hover || event.defaultPrevented || event.isComposing || event.repeat ||
        event.ctrlKey || event.metaKey || event.altKey || isEditableKeyboardTarget(event.target) ||
        (key !== "r" && key !== "u")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setHover(undefined);
      openRecipeBrowser(hover.stack.resource, key === "r" ? "recipes" : "uses");
    };
    window.addEventListener("keydown", lookup, true);
    return () => window.removeEventListener("keydown", lookup, true);
  }, [browserOpen, hover]);
  const manager = nodes.find((node) => node.id === managerId && isDrawerManager(node));
  const drawer = nodes.find((node) => node.id === drawerId && managedDrawer(node));
  const toggle = (id: string, target: string) => {
    if (guest) { guest({ type: "drawer-manager-toggle", id, drawer: target }); return; }
    const current = world?.read().find((node) => node.id === id) ?? getNode(id);
    if (!current || !isDrawerManager(current)) return;
    const previous = current.data.drawerExclusions ?? [];
    const drawerExclusions = previous.includes(target) ? previous.filter((entry) => entry !== target) : [...previous, target];
    if (world) world.update(id, (node) => node.type === "machine" ? { ...node, data: { ...node.data, drawerExclusions } } : node);
    else updateNodeData(id, { drawerExclusions });
  };
  if (!(manager && isDrawerManager(manager)) && !(drawer && managedDrawer(drawer))) return null;
  const owner = manager && isDrawerManager(manager) ? manager : undefined;
  const text = query.trim().toLowerCase();
  const entries = owner ? nodes.filter(managedDrawer).filter((entry) =>
    entry.board === owner.board && managerLinks(owner, entry) === (!manage || linked) &&
    (kind === "all" || entry.data.resource.kind === kind) &&
    (resourceLabel(entry.data.resource) + " " + entry.data.resource.id).toLowerCase().includes(text)) : [];
  const stocks = [...stockGroups(entries, !manage && merge)].map(([key, group]) => {
    const { resource } = group[0].data;
    const count = group.reduce((sum, entry) => sum + entry.data.count, 0);
    const unlimited = group.some(({ data }) => data.debugUnlimited);
    return { key, group, resource, count, unlimited, name: resourceLabel(resource), mod: resourceModName(resource) };
  }).sort((a, b) => {
    const order = sort === "count" ? Number(a.unlimited) - Number(b.unlimited) || a.count - b.count
      : sort === "mod" ? a.mod.localeCompare(b.mod, "zh-CN", { numeric: true }) : 0;
    const fallback = a.name.localeCompare(b.name, "zh-CN", { numeric: true }) || a.key.localeCompare(b.key);
    return (ascending ? 1 : -1) * (order || fallback);
  });
  const transfer = (drawers: ManagedDrawer[], shift: boolean, right: boolean) => {
    if (!owner) return;
    if (guest) {
      guest({ type: "drawer-manager-take", id: owner.id, drawers: drawers.map(({ id }) => id), shift, right });
      return;
    }
    const ids = new Set(drawers.map(({ id }) => id));
    const latest = (world?.read() ?? nodes).filter(managedDrawer).filter((entry) =>
      ids.has(entry.id) && managerLinks(owner, entry) && managedResourceKey(entry.data.resource) === managedResourceKey(drawers[0].data.resource));
    const result = transferManagedStock(latest, getInventory(), shift, right);
    if (!result) return;
    if (world) world.apply(result.updates);
    else for (const [id, entry] of result.updates) updateNodeData(id, entry.data);
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    setInventory(result.inventory);
  };
  if (browserOpen) return null;
  return createPortal(<div className="wire-settings-layer drawer-manager-layer" onPointerDown={(event) => {
    if (event.target === event.currentTarget) close();
  }}>
    <section className="wire-rate-dialog wire-settings-dialog drawer-manager-window ui-zoom" data-manage={manage || undefined} role="dialog"
      aria-modal="true" aria-label="抽屉管理" onPointerDown={(event) => event.stopPropagation()}
      style={{ translate: offset.x + "px " + offset.y + "px" }}>
      <header onPointerDown={(event) => {
        if (event.button !== 0 || (event.target as Element).closest("button")) return;
        event.preventDefault();
        const scale = getUiScale();
        drag.current = { x: event.clientX / scale - offset.x, y: event.clientY / scale - offset.y };
        event.currentTarget.setPointerCapture(event.pointerId);
      }} onPointerMove={(event) => {
        if (!drag.current) return;
        const scale = getUiScale();
        setOffset({ x: event.clientX / scale - drag.current.x, y: event.clientY / scale - drag.current.y });
      }} onLostPointerCapture={() => { drag.current = undefined; }}><strong>{manager?.data.title ?? "抽屉管理器链接"}</strong>
        {owner && <aside className="drawer-manager-tools" aria-label="仓储设置">
          <DrawerTool label={"按" + sortLabels[sort] + (ascending ? "升序" : "降序") + " · 点击设置排序"}
            active={sortOpen} onClick={() => setSortOpen(!sortOpen)}>
            {ascending ? <ArrowUpNarrowWide size={16} /> : <ArrowDownWideNarrow size={16} />}
          </DrawerTool>
          {sortOpen && <div className="drawer-manager-sort" aria-label="排序设置">
            {(Object.keys(sortLabels) as StockSort[]).map((key) =>
              <button key={key} type="button" aria-pressed={sort === key} onClick={() => setSort(key)}>按{sortLabels[key]}</button>)}
            <button type="button" aria-pressed={ascending} onClick={() => { setAscending(true); setSortOpen(false); }}>升序</button>
            <button type="button" aria-pressed={!ascending} onClick={() => { setAscending(false); setSortOpen(false); }}>降序</button>
          </div>}
          <DrawerTool label={"显示：" + typeLabels[kind] + " · 点击切换"} onClick={() => setKind(nextType[kind])}>
            {kind === "item" ? <Box size={16} /> : kind === "fluid" ? <Droplet size={16} /> : <Grid2X2 size={16} />}
          </DrawerTool>
          <DrawerTool label={merge ? "合并显示 · 点击分开" : "分开显示 · 点击合并"} active={merge} onClick={() => setMerge(!merge)}>
            {merge ? <Layers size={16} /> : <SquareStack size={16} />}
          </DrawerTool>
          <DrawerTool label={manage ? "返回仓储" : "管理抽屉"} active={manage} onClick={() => { setManage(!manage); setSortOpen(false); }}>
            <Settings size={16} />
          </DrawerTool>
        </aside>}
        <button type="button" aria-label="关闭" onClick={close}>×</button>
      </header>
      <div className="drawer-manager-content">
        {manager && <input placeholder="搜索物品或流体" value={query} onChange={(event) => setQuery(event.target.value)} />}
        {manage && <nav><button type="button" aria-pressed={linked} onClick={() => setLinked(true)}>已链接</button>
          <button type="button" aria-pressed={!linked} onClick={() => setLinked(false)}>未链接</button></nav>}
        <div className="drawer-manager-list">
          {owner && manage && stocks.map(({ group: [entry] }) => <DrawerEntry key={entry.id} drawer={entry} onHover={setHover} action={<>
            <button type="button" onClick={() => { close(); locate?.(entry.id); }}>定位</button>
            <button type="button" onClick={() => toggle(owner.id, entry.id)}>{linked ? "断开" : "链接"}</button>
          </>} />)}
          {owner && !manage && <div className="drawer-manager-stock">
            {stocks.map(({ key, group, resource, count, name, unlimited }) => {
              const text = unlimited ? "∞" : formatCompact(count, true).replace(/k$/, "K");
              const label = name + " · " + text;
              return <button key={key} type="button" className="inventory-slot chest-slot"
                aria-label={label}
                onPointerMove={(event) => {
                  if (getInventory().held) return;
                  setHover({ stack: { resource, count }, x: event.clientX, y: event.clientY });
                }}
                onPointerLeave={() => setHover(undefined)}
                onPointerDown={(event) => {
                  if (!event.isPrimary || (event.button !== 0 && (event.button !== 2 || resource.kind !== "fluid"))) return;
                  event.preventDefault();
                  event.stopPropagation();
                  setHover(undefined);
                  transfer(group, event.shiftKey, event.button === 2);
                }}
                onContextMenu={resource.kind === "fluid" ? (event) => {
                  event.preventDefault();
                  event.stopPropagation();
                } : undefined}
                onClick={(event) => {
                  event.stopPropagation();
                  if (!event.detail) transfer(group, event.shiftKey, false);
                }}>
                <BackpackItemArt resource={resource} iconPixelSize={34} />
                <span className="inventory-count">{text}</span>
              </button>;
            })}
          </div>}
          {drawer && managedDrawer(drawer) && nodes.filter(isDrawerManager).filter((entry) => entry.board === drawer.board)
            .map((entry) => <div className="drawer-manager-row" key={entry.id}><span>{entry.data.title}</span>
              <button type="button" onClick={() => { close(); locate?.(entry.id); }}>定位</button>
              <button type="button" onClick={() => toggle(entry.id, drawer.id)}>{managerLinks(entry, drawer) ? "断开" : "链接"}</button>
            </div>)}
        </div>
      </div>
    </section>
    {hover && <DrawerStockTip {...hover} />}
  </div>, document.body);
}
