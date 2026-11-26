import { useContext } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import type { BoardNode } from "../../board/node-types";
import { InlineChest } from "../chests/InlineChest";
import { takeLootPrize, type LootNode } from "./loot-card";
import "../chests/chest-card.css";

export function LootCard({ id, data, selected }: NodeProps<LootNode>) {
  const guest = useContext(LanGuestActions);
  const { getNode, setNodes } = useReactFlow<BoardNode>();
  const take = (slot: number) => {
    if (getInventory().held) return;
    if (guest) {
      guest({ type: "loot-take", id, slot });
      return;
    }
    const node = getNode(id);
    if (node?.type !== "loot" || node.data.prizes !== data.prizes) return;
    const result = takeLootPrize(node, getInventory(), slot);
    if (!result) return;
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    setInventory(result.inventory);
    setNodes((nodes) => nodes.flatMap((current) => {
      if (current.id !== id || current.type !== "loot") return [current];
      return result.prizes.length ? [{ ...current, data: { ...current.data, prizes: result.prizes } }] : [];
    }));
  };
  return <div className="cc-card base-empty-card chest-card" data-chest-inline=""
    data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag"><span className="cc-name">{data.title}</span></div>
    <div className="cc-pic chest-inline-content">
      <InlineChest id={id} slots={data.prizes} onTake={take} />
    </div>
  </div>;
}
