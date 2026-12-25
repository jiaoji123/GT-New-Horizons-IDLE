import { packDrawer } from "../wires/buffer-upgrades";
import { machineCacheDrops } from "./switch-recipe-mode";
import { requiresConstruction } from "./construction/construction";
import { refundRemovedWirePipes } from "../wires/transport-devices";
import type { Wire } from "../wires/model";
import type { LootNode } from "../containers/loot/loot-card";
import { ME_INTERFACE_ID } from "../../ae/crafting/assembler";
import type { Inventory, Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import { cropProduct } from "../agriculture/breeding/harvest";
import type { BoardNode } from "../board/node-types";
import { putInto } from "../containers/chests/chest-transfer";
import { SMALL_LITHIUM_BATTERY } from "../energy/battery-data";
import { fuelDefinition } from "../energy/power-devices";
import { boilerFlowFor, boilerSlotKey } from "../power/boiler";
import { GIANT_OUTPUT_HATCH } from "./giant-output-hatch";
import { LIQUID_AIR_HATCH } from "./liquid-air-hatch";
import type { MachineNode } from "./MachineCard";
import { machinePorts, machineSlotKey } from "./machine-recipes";
import type { MachinePayments } from "./machine-payments";
import { groupedStructureBlocks, nanoCatalyst } from "./construction/spatial";

const resourceFor = (id: string): IndexedResource => ({ kind: "item", id, recipeCount: 0 });
const recorded = (payments: MachinePayments | undefined): Stack[] =>
  Object.entries(payments ?? {}).map(([id, count]) => ({ resource: resourceFor(id), count }));
const stackFor = (id: string, count = 1): Stack => ({ resource: resourceFor(id), count });

export function machineHardwareRefunds(data: MachineNode["data"]): Stack[] {
  const paidParts = data.paidParts ??
    (typeof data.pendingConstruction === "object" ? data.pendingConstruction : undefined);
  return [
    ...recorded(data.paidDevices),
    ...recorded(paidParts),
    ...recorded(data.structureStack?.paid),
    ...(data.liquidAirHatch ? [stackFor(LIQUID_AIR_HATCH)] : []),
  ];
}

function machineRefunds(data: MachineNode["data"]): Stack[] {
  const items = machineHardwareRefunds(data);
  if (data.launchRocket) items.push(data.launchRocket);
  const add = (resource: (Omit<IndexedResource, "recipeCount"> & { recipeCount?: number }) | undefined, count: number) => {
    if (resource?.kind === "item" && count >= 1)
      items.push({ resource: { ...resource, recipeCount: resource.recipeCount ?? 0 }, count: Math.floor(count) });
  };
  for (const state of [data.machineRecipe, ...(data.sharedRecipes?.extra ?? [])]) {
    if (!state) continue;
    for (const port of machinePorts(state.recipe.inputs)) {
      const key = machineSlotKey(port);
      add(state.inputItems?.[key] ?? port, state.inputs[key] ?? 0);
    }
    for (const port of machinePorts(state.recipe.outputs))
      add(port, state.outputs[machineSlotKey(port)] ?? 0);
    if (state.giantOutputs?.length) items.push(stackFor(GIANT_OUTPUT_HATCH, state.giantOutputs.length));
  }
  if (data.aePatterns?.installed) items.push(stackFor(ME_INTERFACE_ID));
  if (data.vendingSlots) for (const slot of [...data.vendingSlots.input, ...data.vendingSlots.output]) if (slot) items.push(slot);
  for (const slot of data.dryingRack ?? []) if (slot) items.push(slot.item);
  for (const slot of data.automatic?.inputs ?? []) if (slot.stack) add(slot.stack.resource, slot.stack.count);
  for (const slot of Object.values(data.automatic?.outputs ?? {})) add(slot.resource, slot.count);
  if (data.furnace?.fuel) items.push(data.furnace.fuel);
  if (data.furnace?.autoInput) items.push(data.furnace.autoInput);
  if (data.powerDevice) {
    const device = data.powerDevice;
    if (device.batteryInstalled)
      items.push({ ...stackFor(SMALL_LITHIUM_BATTERY), chargeEU: device.stored });
    const fuel = fuelDefinition(device.fuelId);
    if (fuel) {
      add(resourceFor(fuel.inputId), device.fuelCount);
      add(resourceFor(fuel.outputId), device.emptyCount);
    }
  }
  if (data.boiler) {
    const model = boilerFlowFor(data.nonRecipe?.sourceId, data.boilerFuel);
    for (const { resource } of model?.inputs ?? [])
      add(resource, data.boiler.inputs?.[boilerSlotKey(resource)] ?? 0);
    for (const { resource } of model?.outputs ?? [])
      add(resource, data.boiler.outputs[boilerSlotKey(resource)] ?? 0);
  }
  return items;
}

export function refundRemovedCards(nodes: readonly BoardNode[], inventory: Inventory,
  world: readonly BoardNode[], wires: readonly Wire[]) {
  const multiblocks = new Map(nodes.flatMap(node =>
    (node.type === "machine" && (node.data.spatialBuild || node.data.rcTank || requiresConstruction(node.data.machineItemId))) ||
    (node.type === "plant" && !!node.data.industrialFarm?.structure)
      ? [[node.id, { node, prizes: [] as Stack[] }] as const]
      : []));
  let slots = inventory.slots;
  const removing = new Set(nodes.map((node) => node.id));
  const retained = new Set(world.filter((node) => !removing.has(node.id)).flatMap(groupedStructureBlocks).map(({ key }) => key));
  const refunded = new Set<string>();
  for (const node of nodes) {
    const shared = groupedStructureBlocks(node);
    const sharedPartIds = new Set(shared.map(({ item }) => item));
    const items = node.type === "machine" ? machineRefunds(shared.length ? { ...node.data,
      paidParts: Object.fromEntries(Object.entries(node.data.paidParts ?? {}).flatMap(([id, count]) => {
        if (!sharedPartIds.has(id)) return [[id, count]];
        if ((node.data.aePatterns?.copies ?? 1) <= 1) return [];
        const extra = count - shared.filter(block => block.item === id).length;
        return extra > 0 ? [[id, extra]] : [];
      })) } : node.data)
      : node.type === "tank" && node.data.upgradeSlots ? node.data.upgradeSlots.flatMap((resource) => resource ? [{ resource, count: 1 }] : [])
      : node.type === "buffer" ? [{ resource: packDrawer(node.data), count: 1 }]
      : node.type === "plant" || node.type === "water" || node.type === "chest" || node.type === "trash" ? recorded(node.data.paidDevices) : [];
    for (const { key, item } of shared) {
      if (retained.has(key) || refunded.has(key)) continue;
      refunded.add(key);
      items.push(stackFor(item));
    }
    if (node.type === "machine" && node.data.spatialBuild) {
      const structure = node.data.spatialBuild;
      if (structure.nanoCatalyst) items.push(stackFor(nanoCatalyst(structure)));
      for (const _ of structure.lava ?? []) {
        const index = slots.findIndex((slot) => slot?.resource.id === "minecraft:bucket");
        const bucket = slots[index];
        if (!bucket) return "背包需要空桶来回收炉腔岩浆";
        slots = slots.slice();
        slots[index] = bucket.count === 1 ? null : { ...bucket, count: bucket.count - 1 };
        items.push(stackFor("minecraft:lava_bucket"));
      }
    }
    if (node.type === "vein" && (node.data.vein.binding || node.data.vein.detachedOres)) {
      const { binding, detachedOres, buffer, miner } = node.data.vein;
      if (miner) items.push({ resource: miner.resource, count: 1 });
      for (const ore of binding?.ores ?? detachedOres ?? []) {
        const count = buffer[ore.id];
        if (count) items.push({ resource: { ...resourceFor(ore.id), displayName: ore.name }, count });
      }
    }
    if (node.type === "oil" && node.data.oil.pump) items.push({ resource: node.data.oil.pump.resource, count: 1 });
    if (node.type === "chest") {
      for (const slot of node.data.slots) if (slot) items.push(slot);
    }
    if (node.type === "plant") {
      const farm = node.data.industrialFarm;
      items.push(...recorded(farm?.paidParts ?? farm?.submitted).filter(({ resource }) => !sharedPartIds.has(resource.id)));
      for (const item of [farm?.seed, farm?.subsoil, ...(farm?.modules ?? [])]) if (item) items.push(item);
      for (const [id, output] of Object.entries(farm?.outputs ?? node.data.cropManager?.outputs ?? {})) {
        const resource = cropProduct(id);
        if (resource && output.count >= 1) items.push({ resource, count: Math.floor(output.count) });
      }
    }
    for (const item of items) {
      const result = putInto(slots, item);
      if (result.rest) {
        const drop = multiblocks.get(node.id);
        if (!drop) return "背包空间不足，无法返还卡片物品";
        drop.prizes.push(result.rest);
      }
      slots = result.slots;
    }
  }
  const parkedWires = nodes.flatMap(node => node.type === "pack" ? node.data.pack.parkedWires ?? [] : []);
  const refund = refundRemovedWirePipes([...wires, ...parkedWires], slots === inventory.slots ? inventory : { ...inventory, slots },
    (wire, stack) => {
      const drop = multiblocks.get(wire.source) ?? multiblocks.get(wire.target);
      if (!drop) return false;
      drop.prizes.push(stack);
      return true;
    });
  if (typeof refund === "string") return refund;

  const drops: LootNode[] = [];
  for (const { node, prizes } of multiblocks.values()) {
    if (!prizes.length) continue;
    const cards = machineCacheDrops(node, prizes, world.length - removing.size + drops.length);
    if (!cards) return "画布空间不足，无法放下拆除掉落物";
    drops.push(...cards);
  }
  return { inventory: refund, drops };
}
