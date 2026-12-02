import type { Wire } from "../wires/model";
import { fluidInContainer, transferFluidContainer } from "../../inventory/fluid-containers";
import type { Inventory } from "../../inventory/model";
import type { BoardNode } from "../board/node-types";
import { tankCapacity } from "../containers/fluids/tank-upgrades";
import { batteryCharge } from "../energy/battery-data";
import { bufferCapacity } from "../wires/buffer-upgrades";
import { isSmelteryDrawerKey, smelteryDrawerAccepts } from "./ports";

export function emptyDrawerData(kind: "item" | "fluid") {
  return {
    title: kind === "item" ? "空物品抽屉" : "空流体抽屉",
    resource: { kind, id: "auto-drawer-in-" + kind, amount: 1, recipeCount: 0 },
    count: 0,
  };
}

export function switchEmptyDrawer(node: BoardNode | undefined, edges: readonly Wire[]): BoardNode | undefined {
  if ((node?.type !== "buffer" && node?.type !== "tank") ||
      !isSmelteryDrawerKey(node.data.resource.id) || node.data.count || node.data.upgrade ||
      edges.some((edge) => edge.source === node.id || edge.target === node.id)) return;
  return node.type === "buffer"
    ? { ...node, type: "tank", data: { ...node.data, ...emptyDrawerData("fluid"), smelteryDrawerKey: undefined } }
    : { ...node, type: "buffer", data: { ...node.data, ...emptyDrawerData("item"), smelteryDrawerKey: undefined } };
}

export function fillEmptySmelteryDrawer(node: BoardNode | undefined, inventory: Inventory) {
  if ((node?.type !== "buffer" && node?.type !== "tank") || node.data.count) return;
  const key = node.data.resource.id;
  const held = inventory.held;
  if (!isSmelteryDrawerKey(key) || !held || batteryCharge(held) > 0) return;

  if (node.type === "tank") {
    const resource = fluidInContainer(held.resource);
    if (!resource || !smelteryDrawerAccepts(key, resource)) return;
    const capacity = tankCapacity(node.data.upgrade?.resource, node.data.debugUnlimited);
    const transfer = transferFluidContainer(inventory, "inputs", resource, 0, capacity);
    if (!transfer) return;
    return {
      patch: { resource: { ...resource, amount: 1 }, smelteryDrawerKey: key, count: transfer.volume },
      inventory: transfer.inventory,
    };
  }

  if (!smelteryDrawerAccepts(key, held.resource)) return;
  const count = Math.min(held.count, bufferCapacity(node.data.upgrade?.resource, node.data.debugUnlimited));
  return {
    patch: { resource: { ...held.resource, amount: 1 }, smelteryDrawerKey: key, count },
    inventory: { ...inventory, held: count < held.count ? { ...held, count: held.count - count } : null },
  };
}
