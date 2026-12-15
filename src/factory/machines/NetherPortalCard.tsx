import { useContext, useState } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { CardTitle } from "../board/CardTitle";
import { openCardActions } from "../board/BoardContextMenu";
import { getInventory, setInventory, useInventorySlots } from "../../inventory/store";
import { LanGuestActions } from "../../lan/guest-actions";
import type { MachineNode } from "./MachineCard";
import { buildNetherPortal, portalMaterials, twilightMaterials, TWILIGHT_PORTAL_ITEM, portalTitle } from "./nether-portal";
import "./nether-portal-card.css";

const PORTAL_ART = "/power-art/Nether_Portal.png";

export function NetherPortalCard({ id, data, selected }: NodeProps<MachineNode>) {
  const { getNode, updateNode } = useReactFlow<MachineNode>();
  const guest = useContext(LanGuestActions);
  const slots = useInventorySlots(data.netherPortal==="pending");
  const [message, setMessage] = useState("");
  const twilight = data.machineItemId === TWILIGHT_PORTAL_ITEM;
  const materials = twilight ? twilightMaterials : portalMaterials;
  const art = twilight ? "/power-art/Twilight_Portal.png" : PORTAL_ART;
  const name = portalTitle(data.machineItemId);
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
  return <div className="cc-card base-empty-card nether-portal-card" data-pending={pending ? "" : undefined} data-node-glance-root="" data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag">
      <button className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <CardTitle id={id}>{data.title}{pending ? " · 待搭建" : ""}</CardTitle>
    </div>
    <div className="cc-pic" title={pending ? name + " · 待搭建" : name + "已解锁"}>
      <img className="cc-art" src={art} alt={name} draggable={false} />
    </div>
    {pending && <div className="nether-portal-materials nodrag">
      <div>已提交{twilight ? "暮色传送门激活水晶" : "黑曜石"} ×1</div>
      {materials.map((material) => <div key={material.id}>{material.name} {slots.reduce((n, stack) =>
        n + (stack && ("alternatives" in material ? material.alternatives.includes(stack.resource.id.split("@")[0]) : stack.resource.id === material.id) ? stack.count : 0), 0)} / {material.count}</div>)}
      <button type="button" className="nodrag" onClick={submit}>提交材料并激活</button>
      {message && <small>{message}</small>}
    </div>}
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} data-count="×1" aria-hidden
      style={{ backgroundImage: `url(${art})` }} />
  </div>;
}
