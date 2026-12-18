import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import { LanGuestActions } from "../../lan/guest-actions";
import { getInventory, setInventory } from "../../inventory/store";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import { ResourceArt } from "../../items/ResourceArt";
import { resourceLabel } from "../../items/types";
import { getUiScale } from "../../original/ui-scale";
import type { BufferNode } from "./BufferCard";
import { bufferCapacity, changeDrawerUpgrade, drawerUpgradeLocked } from "./buffer-upgrades";
import "./drawer-upgrade.css";

export function DrawerUpgradeDialog({ node, onClose }: { node: BufferNode; onClose: () => void }) {
  const guest = useContext(LanGuestActions);
  const { getNode, updateNodeData } = useReactFlow<BufferNode>();
  const [message, setMessage] = useState("");
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | undefined>(undefined);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", closeOnEscape, true);
    return () => window.removeEventListener("keydown", closeOnEscape, true);
  }, [onClose]);
  const upgrades = node.data.drawerUpgrades ?? [];
  const display = useStackDisplay(upgrades.map(resource => resource && { resource, count: 1 }));
  const interact = (index: number, shift: boolean) => {
    const inventory = getInventory();
    const occupied = !!upgrades[index];
    if ((occupied && !shift && inventory.held) || (!occupied && !inventory.held)) return;
    const remove = occupied ? index : undefined;
    const install = occupied ? undefined : index;
    setMessage("");
    if (guest) {
      guest({ type: "buffer-upgrade", id: node.id, remove, install, shift }, accepted => {
        if (!accepted) setMessage("无法转移升级件");
      });
      return;
    }
    const current = getNode(node.id);
    if (!current) return;
    const result = changeDrawerUpgrade(current.data, inventory, shift, remove, install);
    if (typeof result === "string") setMessage(result);
    else if (result) {
      updateNodeData(node.id, result.patch);
      setInventory(result.inventory);
    }
  };
  return createPortal(
    <div className="wire-settings-layer">
      <section className="wire-rate-dialog wire-settings-dialog drawer-upgrade-dialog ui-zoom" role="dialog"
        aria-modal="true" aria-label="抽屉升级" onPointerDown={event => event.stopPropagation()}
        style={{ translate: `${offset.x}px ${offset.y}px` }}>
        <header onPointerDown={event => {
          if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
          event.preventDefault();
          const scale = getUiScale();
          drag.current = { x: event.clientX / scale - offset.x, y: event.clientY / scale - offset.y };
          event.currentTarget.setPointerCapture(event.pointerId);
        }} onPointerMove={event => {
          const start = drag.current;
          if (!start) return;
          const scale = getUiScale();
          setOffset({ x: event.clientX / scale - start.x, y: event.clientY / scale - start.y });
        }} onLostPointerCapture={() => { drag.current = undefined; }}>
          <strong>抽屉升级</strong><button type="button" autoFocus onClick={onClose} aria-label="关闭">×</button>
        </header>
        <p>库存 {node.data.count.toLocaleString()} / {bufferCapacity(node.data).toLocaleString()}</p>
        <div className="drawer-upgrade-grid">
          {Array.from({ length: 5 }, (_, index) => {
            const item = upgrades[index];
            const locked = !!item && drawerUpgradeLocked(node.data, index);
            const label = item ? resourceLabel(display(item)) : "空升级槽";
            return <button className="drawer-upgrade-slot" key={index} type="button"
              disabled={locked} data-locked={locked || undefined}
              title={locked ? label + " · 拆下后库存超限" : label} aria-label={locked ? label + "，已锁定" : label}
              onClick={event => interact(index, event.shiftKey)}>
              {item ? <ResourceArt resource={display(item)} iconPixelSize={30} /> : <span aria-hidden>⇧</span>}
            </button>;
          })}
        </div>
        {message && <p role="status">{message}</p>}
      </section>
    </div>, document.body,
  );
}
