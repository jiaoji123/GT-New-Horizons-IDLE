import type { BoardNode } from "../board/node-types";
import { sameItem, type Inventory } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import { takePlantOutput } from "../agriculture/plant-core";
import { takeVeinOutput, veinOreEnabled } from "../resource-cards/veins/vein-core";
import { portId, readPort } from "./model";

export function withdrawHarvest(node: BoardNode | undefined, resource: IndexedResource, inventory: Inventory, right: boolean) {
  if (node?.type !== "vein" && node?.type !== "plant") return;
  if (node.type === "vein" && (right || !veinOreEnabled(node.data.vein, resource.id))) return;
  if (resource.kind !== "item" || !readPort(node, portId("output", resource.id))) return;
  const held = inventory.held;
  if (held && !sameItem(held, { resource, count: 1 })) return;
  const manager = node.type === "plant" ? node.data.cropManager : undefined;
  const farm = node.type === "plant" ? node.data.industrialFarm : undefined;
  const slot = (farm ?? manager)?.outputs[resource.id];
  const available = slot?.count ?? (node.type === "vein" ? node.data.vein.buffer : node.data.plant.buffer)[resource.id] ?? 0;
  const count = Math.min(64 - (held?.count ?? 0), right ? 1 : available);
  if (count < 1 || available < count) return;
  const next: BoardNode = node.type === "vein"
    ? { ...node, data: { ...node.data, vein: takeVeinOutput(node.data.vein, resource.id, count).vein } }
    : farm && slot ? { ...node, data: { ...node.data, industrialFarm: { ...farm,
      outputs: { ...farm.outputs, [resource.id]: { count: available - count, carry: slot.carry } },
    } } } : manager && manager.outputs[resource.id] ? { ...node, data: { ...node.data, cropManager: { ...manager,
      outputs: { ...manager.outputs, [resource.id]: { ...manager.outputs[resource.id], count: available - count } },
    } } } : { ...node, data: { ...node.data, plant: takePlantOutput(node.data.plant, resource.id, count).plant } };
  return { node: next, inventory: { ...inventory, held: { resource, count: (held?.count ?? 0) + count } } };
}
