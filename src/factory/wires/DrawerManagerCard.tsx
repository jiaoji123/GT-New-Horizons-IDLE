import { useContext, useEffect, useState, type ReactNode } from "react";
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
import { ResourceArt } from "../../items/ResourceArt";
import { resourceLabel } from "../../items/types";
import { changeManagedTankUpgrade, managedDrawer, managerLinks, isDrawerManager, type ManagedDrawer } from "./drawer-manager";
import { useCardFluidSlot } from "./use-card-fluid-slot";
import { PortHandle } from "./PortHandle";
import { portId, CHEST_PORT } from "./model";
import { LanGuestActions } from "../../lan/guest-actions";
import { tankCapacity } from "../containers/fluids/tank-upgrades";
import { changeDrawerUpgrade, drawerUpgradeLocked } from "./buffer-upgrades";
import "./drawer-manager.css";

export function DrawerManagerCard({ id, data, selected }: NodeProps<MachineNode>) {
  const [open, setOpen] = useState(false);
  const picture = useMachinePicture(data.machineItemId);
  return <div className="cc-card base-empty-card" data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag"><button type="button" className="cc-key nodrag" data-glyph="menu"
      aria-label="卡片操作" onClick={(event) => openCardActions(id, event.currentTarget)} />
      <CardTitle id={id}>{data.title}</CardTitle></div>
    <div className="cc-pic" onDoubleClick={(event) => { event.stopPropagation(); setOpen(true); }}>
      {picture && <ResourceArt resource={picture} />}
      <PortHandle side="output" id={portId("output", CHEST_PORT)} />
    </div>
    {open && <DrawerManagerWindow managerId={id} close={() => setOpen(false)} />}
  </div>;
}

function DrawerEntry({ drawer, manage, action }: {
  drawer: ManagedDrawer; manage: boolean; action?: ReactNode;
}) {
  const { getNode, updateNodeData } = useReactFlow<BoardNode>();
  const guest = useContext(LanGuestActions);
  const world = useContext(WorldNodeAccess);
  const read = () => world?.read().find((node) => node.id === drawer.id) ?? getNode(drawer.id);
  const transfer = useCardFluidSlot(drawer.id);
  const { resource, count } = drawer.data;
  const take = () => {
    const latest = read();
    if (!latest || !managedDrawer(latest)) return;
    if (latest.type === "tank") { transfer("inputs", latest.data.resource.id, true); return; }
    const bag = getInventory();
    if (bag.held || (!latest.data.count && !latest.data.debugUnlimited)) return;
    if (guest) { guest({ type: "buffer-slot", id: latest.id, right: false }); return; }
    const amount = latest.data.debugUnlimited ? 64 : Math.min(latest.data.count, 64);
    if (!latest.data.debugUnlimited) {
      const count = latest.data.count - amount;
      if (world) world.update(latest.id, (node) => node.type === "buffer" ? { ...node, data: { ...node.data, count } } : node);
      else updateNodeData(latest.id, { count });
    }
    setInventory({ ...bag, held: { resource: latest.data.resource, count: amount } });
  };
  const tankSlot = () => {
    const current = read();
    if (current?.type !== "tank") return;
    const bag = getInventory();
    if (guest) { guest({ type: "drawer-manager-tank-upgrade", id: current.id }); return; }
    const result = changeManagedTankUpgrade(current, bag);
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
  return <div className="drawer-manager-row">
    <button type="button" className="inv-slot" aria-label={resourceLabel(resource)} onClick={manage ? undefined : take}>
      <ResourceArt resource={resource} />
    </button>
    <span>{resourceLabel(resource)}</span><span>{count.toLocaleString()}{drawer.type === "tank" ? " L" : ""}</span>
    {manage && drawer.type === "buffer" && <div className="drawer-manager-upgrades">
      {Array.from({ length: 5 }, (_, index) => {
        const item = drawer.data.drawerUpgrades?.[index];
        const locked = drawerUpgradeLocked(drawer.data, index);
        return <button key={index} type="button" className="inv-slot" disabled={locked}
          aria-label={item ? resourceLabel(item) : "升级槽"} onClick={(event) => upgrade(index, event.shiftKey)}>
          {item && <ResourceArt resource={item} />}
        </button>;
      })}
    </div>}
    {manage && drawer.type === "tank" && <button type="button" className="inv-slot"
      aria-label={drawer.data.upgrade ? resourceLabel(drawer.data.upgrade.resource) : "储罐升级槽"}
      disabled={!!drawer.data.upgrade && !drawer.data.debugUnlimited && drawer.data.count > tankCapacity()}
      onClick={tankSlot}>{drawer.data.upgrade && <ResourceArt resource={drawer.data.upgrade.resource} />}</button>}
    {action}
  </div>;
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
  const [linked, setLinked] = useState(true);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      close();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [close]);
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
  return createPortal(<div className="wire-settings-layer drawer-manager-layer" onPointerDown={(event) => {
    if (event.target === event.currentTarget) close();
  }}>
    <section className="wire-rate-dialog wire-settings-dialog drawer-manager-window ui-zoom" role="dialog"
      aria-modal="true" aria-label="抽屉管理" onPointerDown={(event) => event.stopPropagation()}>
      <header><strong>{manager?.data.title ?? "抽屉管理器链接"}</strong>
        {manager && <button type="button" onClick={() => setManage(!manage)}>{manage ? "返回仓储" : "管理"}</button>}
        <button type="button" aria-label="关闭" onClick={close}>×</button>
      </header>
      {manager && <input placeholder="搜索物品或流体" value={query} onChange={(event) => setQuery(event.target.value)} />}
      {manage && <nav><button type="button" aria-pressed={linked} onClick={() => setLinked(true)}>已链接</button>
        <button type="button" aria-pressed={!linked} onClick={() => setLinked(false)}>未链接</button></nav>}
      <div className="drawer-manager-list">
        {manager && isDrawerManager(manager) && nodes.filter(managedDrawer)
          .filter((entry) => entry.board === manager.board && managerLinks(manager, entry) === (!manage || linked) &&
            (manage || entry.data.count > 0) &&
            (resourceLabel(entry.data.resource) + " " + entry.data.resource.id).toLowerCase().includes(query.trim().toLowerCase()))
          .map((entry) => <DrawerEntry key={entry.id} drawer={entry} manage={manage} action={manage && <>
            <button type="button" onClick={() => { close(); locate?.(entry.id); }}>定位</button>
            <button type="button" onClick={() => toggle(manager.id, entry.id)}>{linked ? "断开" : "链接"}</button>
          </>} />)}
        {drawer && managedDrawer(drawer) && nodes.filter(isDrawerManager).filter((entry) => entry.board === drawer.board)
          .map((entry) => <div className="drawer-manager-row" key={entry.id}><span>{entry.data.title}</span>
            <button type="button" onClick={() => { close(); locate?.(entry.id); }}>定位</button>
            <button type="button" onClick={() => toggle(entry.id, drawer.id)}>{managerLinks(entry, drawer) ? "断开" : "链接"}</button>
          </div>)}
      </div>
    </section>
  </div>, document.body);
}
