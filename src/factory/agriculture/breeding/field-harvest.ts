import type { Inventory } from "../../../inventory/model";
import type { BoardNode } from "../../board/node-types";
import { LOOT_CARD_LIFETIME_MS, validLootPrizes, type LootNode } from "../../containers/loot/loot-card";
import { harvestBreedingField } from "./core";

export function harvestBreedingCard(node: BoardNode | undefined, inventory: Inventory, nodeCount: number) {
  if (node?.type !== "plant" || !node.data.breeding) return;
  const result = harvestBreedingField(node.data.breeding, inventory);
  if (!result) return;
  let drop: (LootNode & Pick<BoardNode, "groupId">) | undefined;
  if (result.overflow.length) {
    if (nodeCount >= 2000 || !validLootPrizes(result.overflow)) return "画布没有空间放置收获掉落物";
    drop = {
      id: crypto.randomUUID(), type: "loot", board: node.board, groupId: node.groupId, dragHandle: ".card-drag",
      position: { x: node.position.x + (node.measured?.width ?? 320) + 20, y: node.position.y },
      data: { title: "作物掉落物", prizes: result.overflow, expiresAt: Date.now() + LOOT_CARD_LIFETIME_MS },
    };
  }
  return { node: { ...node, data: { ...node.data, breeding: result.field } }, inventory: result.inventory, drop };
}
