import { isDrawerManager, managedDrawer, managerLinks } from "../../factory/wires/drawer-manager";
import type { BoardNode } from "../../factory/board/node-types";
import { isCraftingStation } from "../../factory/machines/machine-recipes";
import type { Inventory } from "../../inventory/model";
import type { Recipe } from "../types";
import { isCraftingStationWire, wireStillFits, type Wire } from "../../factory/wires/model";
import { craftTarget, type CraftTarget } from "../crafting/craft";

export function craftFromStation(recipe: Recipe, inventory: Inventory, target: CraftTarget | undefined,
  stationId: string | undefined, nodes: BoardNode[], edges: Wire[]) {
  if (stationId === undefined) return { ...craftTarget(recipe, inventory, target), nodes };
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const station = byId.get(stationId);
  if (station?.type !== "machine" || !isCraftingStation(station.data.machineItemId))
    return { ok: false as const, inventory, nodes, message: "合成站已移除" };

  const ids = new Set(edges.filter((edge) => edge.target === stationId &&
    isCraftingStationWire(edge) && wireStillFits(edge, (id) => byId.get(id))).map((edge) => edge.source));
  const managers = nodes.filter(isDrawerManager).filter((node) => ids.has(node.id));
  const drawers = nodes.filter(managedDrawer).filter((drawer) => managers.some((manager) => managerLinks(manager, drawer)));
  for (const drawer of drawers) ids.add(drawer.id);
  const tanks = drawers.filter((drawer) => drawer.type === "tank");
  const fluids = tanks.map(({ data }) => ({ id: data.resource.id,
    amount: data.debugUnlimited ? Number.MAX_SAFE_INTEGER : data.count }));
  const supplies = nodes.filter((node) => (node.type === "chest" || node.type === "buffer") && ids.has(node.id));
  const supplySlots = supplies.flatMap((node) => node.type === "chest" ? node.data.slots :
    [node.type === "buffer" && (node.data.count > 0 || node.data.debugUnlimited) ? { resource: node.data.resource,
      count: node.data.debugUnlimited ? Number.MAX_SAFE_INTEGER : node.data.count } : null]);
  const backpackSize = inventory.slots.length;
  const combined = { ...inventory, slots: [...inventory.slots, ...supplySlots] };
  const outcome = craftTarget(recipe, combined, target, backpackSize, fluids);
  if (!outcome.ok) return { ...outcome, inventory, nodes };

  tanks.forEach((tank, index) => {
    const count = fluids[index].amount;
    if (!tank.data.debugUnlimited && count !== tank.data.count) byId.set(tank.id, { ...tank, data: { ...tank.data, count } });
  });
  let offset = backpackSize;
  for (const chest of supplies) {
    if (chest.type === "buffer") {
      const count = outcome.inventory.slots[offset++]?.count ?? 0;
      if (!chest.data.debugUnlimited && count !== chest.data.count) byId.set(chest.id, { ...chest, data: { ...chest.data, count } });
      continue;
    }
    if (chest.type !== "chest") continue;
    const slots = outcome.inventory.slots.slice(offset, offset + chest.data.slots.length);
    offset += slots.length;
    const changed = slots.some((slot, index) => slot?.count !== chest.data.slots[index]?.count ||
      slot?.resource !== chest.data.slots[index]?.resource);
    if (changed) byId.set(chest.id, { ...chest, data: { ...chest.data, slots } });
  }
  return { ...outcome, inventory: { ...outcome.inventory, slots: outcome.inventory.slots.slice(0, backpackSize) },
    nodes: nodes.map((node) => byId.get(node.id)!) };
}
