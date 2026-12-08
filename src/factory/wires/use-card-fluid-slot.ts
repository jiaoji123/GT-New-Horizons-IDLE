import { useContext } from "react";
import { useReactFlow } from "@xyflow/react";
import { getInventory, setInventory } from "../../inventory/store";
import { LanGuestActions } from "../../lan/guest-actions";
import { wasRecentWireDrop } from "../../original/connection-drag";
import type { BoardNode } from "../board/node-types";
import { transferBoardFluid } from "./card-fluid-slots";

export function useCardFluidSlot(id: string) {
  const { getNode, updateNodeData } = useReactFlow<BoardNode>();
  const guest = useContext(LanGuestActions);
  return (side: "inputs" | "outputs", key: string, right: boolean) => {
    const bag = getInventory();
    if (!bag.held || wasRecentWireDrop()) return;
    if (guest) {
      guest({ type: "card-fluid", id, side, key, right });
      return;
    }
    const result = transferBoardFluid(getNode(id), side, key, bag, right);
    if (!result) return;
    updateNodeData(id, result.node.data, { replace: true });
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    setInventory(result.inventory);
  };
}
