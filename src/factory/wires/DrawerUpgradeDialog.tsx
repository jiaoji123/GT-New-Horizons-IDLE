import { useContext, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import { LanGuestActions } from "../../lan/guest-actions";
import { getInventory, setInventory } from "../../inventory/store";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import { ResourceArt } from "../../items/ResourceArt";
import { resourceLabel } from "../../items/types";
import type { BufferNode } from "./BufferCard";
import { bufferCapacity, changeDrawerUpgrade, drawerUpgradeLocked } from "./buffer-upgrades";
import "./drawer-upgrade.css";

export function DrawerUpgradeDialog({ node, onClose }: { node: BufferNode; onClose: () => void }) {
  const guest = useContext(LanGuestActions);
  const { getNode, updateNodeData } = useReactFlow<BufferNode>();
  const [message, setMessage] = useState("");
  const upgrades = node.data.drawerUpgrades ?? [];
  const display = useStackDisplay(upgrades.map(resource => ({ resource, count: 1 })));
  const remove = (index: number) => {
    setMessage("");
    if (guest) {
      guest({ type: "buffer-upgrade", id: node.id, remove: index }, accepted => {
        if (!accepted) setMessage("无法拆下升级，请检查库存和背包空间");
      });
      return;
    }
    const current = getNode(node.id);
    if (!current) return;
    const result = changeDrawerUpgrade(current.data, getInventory(), false, index);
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
        onKeyDown={event => {
          if (event.key === "Escape") { event.stopPropagation(); event.preventDefault(); onClose(); }
        }}>
        <header><strong>抽屉升级</strong><button type="button" autoFocus onClick={onClose} aria-label="关闭">×</button></header>
        <p>库存 {node.data.count.toLocaleString()} / {bufferCapacity(node.data).toLocaleString()}</p>
        <div className="drawer-upgrade-grid">
          {Array.from({ length: 5 }, (_, index) => {
            const item = upgrades[index];
            const locked = !!item && drawerUpgradeLocked(node.data, index);
            const label = item ? resourceLabel(display(item)) : "空升级槽";
            return <button className="drawer-upgrade-slot" key={index} type="button"
              disabled={!item || locked} data-locked={locked || undefined}
              title={locked ? label + " · 拆下后库存超限" : label} aria-label={locked ? label + "，已锁定" : label}
              onClick={() => remove(index)}>
              {item ? <ResourceArt resource={display(item)} iconPixelSize={30} /> : <span aria-hidden>⇧</span>}
              {locked && <span className="drawer-upgrade-lock" aria-hidden>🔒</span>}
            </button>;
          })}
        </div>
        {message && <p role="status">{message}</p>}
      </section>
    </div>, document.body,
  );
}
