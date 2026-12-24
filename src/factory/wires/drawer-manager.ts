import type { Inventory } from "../../inventory/model";
import { tankCapacity, tankUpgrade } from "../containers/fluids/tank-upgrades";
import type { BoardNode } from "../board/node-types";
import { isSmelteryDrawerKey } from "../smeltery/ports";

export const DRAWER_MANAGER_ITEM = "storagedrawers:controller";
export type ManagedDrawer = Extract<BoardNode, { type: "buffer" | "tank" }>;

export function managedDrawer(node: BoardNode): node is ManagedDrawer {
  return (node.type === "buffer" || node.type === "tank") && !isSmelteryDrawerKey(node.data.resource.id);
}

export function isDrawerManager(node: BoardNode): node is Extract<BoardNode, { type: "machine" }> {
  return node.type === "machine" && node.data.machineItemId === DRAWER_MANAGER_ITEM;
}

export function managerLinks(manager: Extract<BoardNode, { type: "machine" }>, drawer: ManagedDrawer) {
  return manager.board === drawer.board && !manager.data.drawerExclusions?.includes(drawer.id);
}

export function changeManagedTankUpgrade(node: Extract<ManagedDrawer, { type: "tank" }>, inventory: Inventory) {
  const { held } = inventory;
  const { upgrade, count, debugUnlimited } = node.data;
  if (upgrade) {
    if (held || (!debugUnlimited && count > tankCapacity())) return;
    return { node: { ...node, data: { ...node.data, upgrade: undefined } },
      inventory: { ...inventory, held: { resource: upgrade.resource, count: 1 } } };
  }
  if (!held || !tankUpgrade(held.resource)) return;
  return { node: { ...node, data: { ...node.data, upgrade: { resource: held.resource } } },
    inventory: { ...inventory, held: held.count > 1 ? { ...held, count: held.count - 1 } : null } };
}
