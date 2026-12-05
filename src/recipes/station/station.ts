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
  if (target === "all") return { ...craftTarget(recipe, inventory, target), nodes };

  const ids = new Set(edges.filter((edge) => edge.target === stationId &&
    isCraftingStationWire(edge) && wireStillFits(edge, (id) => byId.get(id))).map((edge) => edge.source));
  const supplies = nodes.filter((node) => node.type === "chest").filter((node) => ids.has(node.id));
  const backpackSize = inventory.slots.length;
  const combined = { ...inventory, slots: [...inventory.slots, ...supplies.flatMap((node) => node.data.slots)] };
  const outcome = craftTarget(recipe, combined, target, backpackSize);
  if (!outcome.ok) return { ...outcome, inventory, nodes };

  let offset = backpackSize;
  for (const chest of supplies) {
    const slots = outcome.inventory.slots.slice(offset, offset + chest.data.slots.length);
    offset += slots.length;
    const changed = slots.some((slot, index) => slot?.count !== chest.data.slots[index]?.count ||
      slot?.resource !== chest.data.slots[index]?.resource);
    if (changed) byId.set(chest.id, { ...chest, data: { ...chest.data, slots } });
  }
  return { ...outcome, inventory: { ...outcome.inventory, slots: outcome.inventory.slots.slice(0, backpackSize) },
    nodes: nodes.map((node) => byId.get(node.id)!) };
}
