import { useContext } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import { recordQuestCraft } from "../../../quests/progress";
import { InlineChest } from "../../containers/chests/InlineChest";
import "../../containers/chests/chest-card.css";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import type { MachineNode } from "../MachineCard";
import { DRYING_RACK_ITEM, EMPTY_RACK, dryingProgress, interactDryingRack } from "./drying-rack";
import { useMachinePicture } from "../useMachinePicture";
import "../../smeltery/smeltery.css";
import "./drying-rack.css";

export function DryingRackCard({ id, data, selected }: NodeProps<MachineNode>) {
  const guest = useContext(LanGuestActions);
  const { getNode, updateNodeData } = useReactFlow<MachineNode>();
  const rack = data.dryingRack ?? EMPTY_RACK;
  const icon = useMachinePicture(DRYING_RACK_ITEM)?.iconPath;

  const act = (indices: number[], shift: boolean, collect = false) => {
    if (guest) { guest({ type: "drying-rack", id, indices, shift, collect }); return; }
    const node = getNode(id);
    if (!node) return;
    const result = interactDryingRack(node.data, getInventory(), indices, shift, collect);
    if (!result) return;
    updateNodeData(id, result.data);
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    setInventory(result.inventory);
    if (result.crafted) recordQuestCraft(result.crafted.resource.id, result.crafted.count);
  };

  return <div className="cc-card base-empty-card drying-rack-card" data-node-glance-root=""
    data-selected={selected ? "" : undefined}
    onClick={(event) => { if (!(event.target as HTMLElement).closest("button")) act([], event.shiftKey); }}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <CardTitle id={id}>{data.title} ×{rack.length}</CardTitle>
    </div>
    <div className="cc-pic drying-rack-slots">
      <InlineChest id={id} slots={rack.map((slot) => slot?.item ?? null)} onInteract={act} maxColumns={8}
        slotOverlay={(index) => {
          const slot = rack[index];
          const progress = slot ? dryingProgress(slot) : undefined;
          return progress === undefined ? null :
            <span className="smeltery-heat" style={{ width: (progress * 100) + "%" }} />;
        }} />
    </div>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} data-count={"×" + rack.length}
      aria-hidden style={icon ? { backgroundImage: "url(" + JSON.stringify(icon) + ")" } : undefined} />
  </div>;
}
