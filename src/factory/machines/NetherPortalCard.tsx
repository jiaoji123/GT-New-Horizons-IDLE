import { useContext, useState } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { CardTitle } from "../board/CardTitle";
import { openCardActions } from "../board/BoardContextMenu";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import { LanGuestActions } from "../../lan/guest-actions";
import type { MachineNode } from "./MachineCard";
import { buildNetherPortal, portalMaterials } from "./nether-portal";

export function NetherPortalCard({ id, data, selected }: NodeProps<MachineNode>) {
  const { getNode, updateNode } = useReactFlow<MachineNode>();
  const guest = useContext(LanGuestActions);
  const { inventory } = useInventory();
  const [message, setMessage] = useState("");
  const pending = data.netherPortal === "pending";
  function submit() {
    if (guest) { guest({ type: "construction", id, choices: {} }); return; }
    const node = getNode(id);
    if (!node) return;
    const result = buildNetherPortal(node, getInventory());
    if (typeof result === "string") { setMessage(result); return; }
    updateNode(id, result.node);
    setInventory(result.inventory);
    setMessage("");
  }
  return <div className="cc-card base-empty-card construction-card nether-portal-card" data-node-glance-root="" data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag">
      <button className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <CardTitle id={id}>{data.title}{pending ? " · 待搭建" : ""}</CardTitle>
    </div>
    <div className="nether-portal-body">
      <img src="/power-art/Nether_Portal.png" draggable={false} alt="下界传送门" className={pending ? "pending" : ""} />
      {pending ? <><div>已提交黑曜石 ×1</div>
        {portalMaterials.map(({ id, name, count }) => <div key={id}>{name} {inventory.slots.reduce((n, stack) =>
          n + (stack?.resource.id === id ? stack.count : 0), 0)} / {count}</div>)}
        <button className="nodrag" onClick={submit}>提交材料并激活</button></> : <div>下界已解锁</div>}
      {message && <small>{message}</small>}
    </div>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} aria-hidden
      style={{ backgroundImage: "url(/power-art/Nether_Portal.png)" }} />
  </div>;
}
