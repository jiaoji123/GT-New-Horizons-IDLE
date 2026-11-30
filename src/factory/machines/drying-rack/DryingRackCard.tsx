import { useContext } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory } from "../../../inventory/store";
import { useStackDisplay } from "../../../inventory/useStackDisplay";
import { ResourceArt } from "../../../items/ResourceArt";
import { resourceLabel } from "../../../items/types";
import { LanGuestActions } from "../../../lan/guest-actions";
import { openRecipeBrowser } from "../../../recipes/browser/browser-state";
import { recordQuestCraft } from "../../../quests/progress";
import { openCardActions } from "../../board/BoardContextMenu";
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
  const display = useStackDisplay(rack.map((slot) => slot?.item ?? null));

  const act = (index?: number) => {
    if (guest) { guest({ type: "drying-rack", id, index }); return; }
    const node = getNode(id);
    if (!node) return;
    const result = interactDryingRack(node.data, getInventory(), index);
    if (!result) return;
    updateNodeData(id, result.data);
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    setInventory(result.inventory);
    if (result.crafted) recordQuestCraft(result.crafted.resource.id, result.crafted.count);
  };

  return <div className="cc-card base-empty-card drying-rack-card" data-node-glance-root=""
    data-selected={selected ? "" : undefined}
    onClick={(event) => { if (!(event.target as HTMLElement).closest("button")) act(); }}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <div className="cc-name">{data.title} ×{rack.length}</div>
    </div>
    <div className="drying-rack-slots nodrag">
      {rack.map((slot, index) => {
        const item = slot && display(slot.item.resource);
        const progress = slot ? dryingProgress(slot) : undefined;
        const label = item ? resourceLabel(item) : "空槽";
        return <button key={index} type="button" className="inventory-slot" aria-label={label} title={label}
          onClick={() => act(index)}
          onKeyDown={(event) => {
            if (!item) return;
            const key = event.key.toLowerCase();
            if (key !== "r" && key !== "u") return;
            event.preventDefault();
            event.stopPropagation();
            openRecipeBrowser(item, key === "r" ? "recipes" : "uses");
          }}>
          {item && <ResourceArt resource={item} iconPixelSize={28} showBeforeFit />}
          {progress !== undefined && <span className="smeltery-heat" style={{ width: (progress * 100) + "%" }} />}
        </button>;
      })}
    </div>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} data-count={"×" + rack.length}
      aria-hidden style={icon ? { backgroundImage: "url(" + JSON.stringify(icon) + ")" } : undefined} />
  </div>;
}
