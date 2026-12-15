import { useContext } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import { recordQuestCraft } from "../../../quests/progress";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import type { MachineNode } from "../../machines/MachineCard";
import { cauldronVolume, interactCauldron, type CauldronAction } from "./cauldron";
import "./cauldron.css";

export function CauldronCard({ id, data, selected }: NodeProps<MachineNode>) {
  const guest = useContext(LanGuestActions);
  const { getNode, updateNodeData } = useReactFlow<MachineNode>();
  const fill = data.cauldron;
  const art = "/power-art/Cauldron" + (fill ? "_" + fill.fluid : "") + ".png";
  const name = fill?.fluid === "water" ? "水" : fill?.fluid === "lava" ? "岩浆" : "流体输入";
  const act = (action: CauldronAction) => {
    if (!getInventory().held) return;
    if (guest) { guest({ type: "cauldron", id, action }); return; }
    const node = getNode(id);
    if (!node) return;
    const result = interactCauldron(node.data.cauldron, getInventory(), action);
    if (!result) return;
    updateNodeData(id, { cauldron: result.fill });
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    setInventory(result.inventory);
    if (result.crafted) recordQuestCraft(result.crafted.id, result.crafted.count);
  };

  return <div className="cc-card base-empty-card cauldron-card" data-node-glance-root=""
    data-selected={selected ? "" : undefined}
    onClick={(event) => {
      if (!(event.target as HTMLElement).closest("button")) act("craft");
    }}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <CardTitle id={id}>{data.title}</CardTitle>
    </div>
    <div className="cc-rail" data-side="input">
      <button type="button" className="cc-row cauldron-fill nodrag" data-side="input"
        aria-label={name + " " + cauldronVolume(fill) + " / 1000 L"}
        title="左键倒入水或岩浆，右键取出。空槽可用右键倒入"
        onClick={() => act("fill")}
        onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); act("drain"); }}>
        {fill && <span className="cc-icon cauldron-fluid" data-fluid={fill.fluid} />}
        <span className="cc-num">{cauldronVolume(fill)} L</span>
        <span className="cc-pname">{name}</span>
      </button>
    </div>
    <button type="button" className="cc-pic cauldron-picture nodrag"
      aria-label="使用手持物品合成" title="手持配方材料点击，整组合成消耗 333 L"
      onClick={() => act("craft")}>
      <img src={art} alt="" draggable={false} />
    </button>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} data-count="×1" aria-hidden
      style={{ backgroundImage: "url(" + art + ")" }} />
  </div>;
}
