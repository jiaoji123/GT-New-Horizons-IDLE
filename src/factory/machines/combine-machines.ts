import { LIQUID_AIR_HATCH } from "./liquid-air-hatch";
import type { BoardNode } from "../board/node-types";
import type { Inventory } from "../../inventory/model";
import { insertStack } from "../../recipes/crafting/craft";
import { constructionParts, installedVariant } from "./construction/construction";
import { DEFAULT_MACHINE_ITEM, isManualWorkbench, recipeFitsMachine } from "./machine-recipes";
import { machineSection, sharedRecipeOrder, sharedSlot } from "./shared-recipes";
import { ENERGY_SLOT, isElectricMachine, energyCapacity } from "../energy/model";
import { productionEnergy } from "../energy/production-power";
import { portId, readPort, type Wire } from "../wires/model";
import type { MachineNode } from "./MachineCard";

export function combineCandidates(
  nodes: BoardNode[],
  linked: ReadonlySet<string>,
): MachineNode[] | undefined {
  if (nodes.length < 2) return;
  const itemId = nodes[0].type === "machine" ? nodes[0].data.machineItemId : undefined;
  if (!itemId || itemId === DEFAULT_MACHINE_ITEM || isManualWorkbench(itemId)) return;
  const cards: MachineNode[] = [];
  for (const node of nodes) {
    if (node.type !== "machine" || linked.has(node.id)) return;
    const data = node.data;
    if (!data.machineRecipe || itemId !== data.machineItemId || data.awaitingDevice ||
      data.pendingConstruction || data.aePatterns?.installed || data.nonRecipe ||
      data.powerDevice || data.debugPower) return;
    const states = [data.machineRecipe, ...(data.sharedRecipes?.extra ?? [])];
    if (states.some(({ recipe }) => !recipeFitsMachine(recipe, itemId))) return;
    cards.push(node);
  }
  return cards;
}

export function combineMachineCards(cards: MachineNode[], edges: Wire[], inventory: Inventory) {
  const [host, ...donors] = cards;
  const extra = [...(host.data.sharedRecipes?.extra ?? [])];
  const order = host.data.sharedRecipes ? [...sharedRecipeOrder(host.data.sharedRecipes)] : [0];
  const offsets = new Map<string, number>();
  const bag = { ...inventory, slots: inventory.slots.slice() };
  const itemId = host.data.machineItemId!;
  const energy = isElectricMachine(itemId) ? productionEnergy(host.data) : undefined;
  let stored = energy?.stored ?? 0;
  const give = (id: string, amount: number, displayName?: string) =>
    insertStack(bag, { kind: "item", id, amount, displayName, recipeCount: 0 });

  for (const card of donors) {
    if ([card.data.machineRecipe, ...(card.data.sharedRecipes?.extra ?? [])].some((state) => state?.processing))
      return { error: "请等所选机器完成正在加工的批次" } as const;
  }
  for (const donor of donors) {
    const data = donor.data;
    const offset = extra.length + 1;
    offsets.set(donor.id, offset);
    order.push(...(data.sharedRecipes ? sharedRecipeOrder(data.sharedRecipes) : [0])
      .map((section) => offset + section));
    extra.push(data.machineRecipe!, ...(data.sharedRecipes?.extra ?? []));
    if (extra.length > 63) return { error: "共享机器最多容纳 64 个配方" } as const;
    if (energy) stored += productionEnergy(data).stored;
    if (data.liquidAirHatch && !give(LIQUID_AIR_HATCH, 1, "液态空气仓"))
      return { error: "背包空间不足，无法退回液态空气仓" } as const;
    if (!give(itemId, data.aePatterns?.copies ?? 1, data.title))
      return { error: "背包空间不足，无法退回多余设备" } as const;
    for (const part of constructionParts(itemId, data.aePatterns?.copies) ?? []) {
      const variant = installedVariant(part, data.installedStructure, data.blastCoilId) ?? part;
      if (!give(variant.id, part.count, variant.label))
        return { error: "背包空间不足，无法退回多方块部件" } as const;
    }
  }
  if (energy && stored > energyCapacity(energy))
    return { error: "共享机器的电量缓存不足，请先取出部分电量" } as const;

  const machine: MachineNode = {
    ...host,
    selected: true,
    data: {
      ...host.data,
      sharedRecipes: { extra, next: order[0], order },
      ...(energy ? { energy: { ...energy, stored } } : {}),
    },
  };
  const endpoint = (id: string, handle: string | null | undefined) => {
    const offset = offsets.get(id);
    if (offset === undefined) return { id, handle };
    const donor = donors.find((card) => card.id === id)!;
    const port = readPort(donor, handle);
    if (!port) return { id: host.id, handle };
    if (port.key === ENERGY_SLOT) return { id: host.id, handle };
    const section = machineSection(donor.data, port.key);
    return { id: host.id, handle: portId(port.side === "inputs" ? "input" : "output",
      sharedSlot(offset + section.index, section.key)) };
  };
  const wires = edges.map((wire) => {
    const from = endpoint(wire.source, wire.sourceHandle);
    const to = endpoint(wire.target, wire.targetHandle);
    if (from.id === wire.source && to.id === wire.target) return wire;
    return {
      ...wire,
      source: from.id,
      target: to.id,
      sourceHandle: from.handle,
      targetHandle: to.handle,
      data: wire.data && {
        ...wire.data,
        sourceRecipe: from.id === host.id ? readPort(machine, from.handle)?.recipe ?? wire.data.sourceRecipe : wire.data.sourceRecipe,
        targetRecipe: to.id === host.id ? readPort(machine, to.handle)?.recipe ?? wire.data.targetRecipe : wire.data.targetRecipe,
      },
    };
  });
  return { machine, removed: offsets, wires, inventory: bag } as const;
}
