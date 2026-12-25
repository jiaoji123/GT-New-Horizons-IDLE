import { trashAllows } from "../containers/trash/model";
import { tankCapacity as rcCapacity, tankPorts } from "../machines/rc-tank/model";
import { fluidInContainer, fluidTransferSide, transferFluidContainer } from "../../inventory/fluid-containers";
import type { Inventory } from "../../inventory/model";
import type { BoardNode } from "../board/node-types";
import { CROP_SUPPLIES, CROP_SUPPLY_RESOURCES, addCropSupplyFluid, cropSupply, cropSupplyCapacity, cropSupplyPotency } from "../agriculture/breeding/crop-manager";
import { farmFluid, farmFluidCapacity, farmInputCount } from "../agriculture/breeding/industrial-farm";
import { tankCapacity } from "../containers/fluids/tank-upgrades";
import { linkCapacity } from "../links/model";
import { flowKey, packCapacity } from "../packs/pack-core";
import { isSmelteryDrawerKey } from "../smeltery/ports";
import { portId, readPort } from "./model";
import { oilFluidBuffer, setOilFluidBuffer } from "../resource-cards/oil/oil-core";

export function transferBoardFluid(node: BoardNode | undefined, side: "inputs" | "outputs", key: string, bag: Inventory, right: boolean) {
  if (!node || !bag.held) return;
  const transfer = (resource: Parameters<typeof transferFluidContainer>[2], stored: number, capacity: number) =>
    transferFluidContainer(bag, fluidTransferSide(side, stored, right), resource, stored, capacity);

  if (node.type === "trash" && node.data.kind === "fluid" && side === "inputs") {
    const resource = fluidInContainer(bag.held.resource);
    if (!resource || !trashAllows(node.data, resource)) return;
    const result = transferFluidContainer(bag, "inputs", resource, 0, Number.MAX_SAFE_INTEGER);
    if (result) return { node, inventory: result.inventory };
    return;
  }
  if (node.type === "machine" && node.data.rcTank) {
    const state = node.data.rcTank;
    if (!tankPorts(state, side).includes(key)) return;
    const resource = state.resource ?? state.lockedFluid ?? fluidInContainer(bag.held.resource);
    if (!resource) return;
    const result = transfer(resource, state.count, rcCapacity(state, node.data.machineItemId));
    if (result) return { node: { ...node, data: { ...node.data, rcTank: { ...state, count: result.volume, resource: result.volume ? resource : undefined } } }, inventory: result.inventory };
    return;
  }
  if (node.type === "tank") {
    const data = node.data;
    if (isSmelteryDrawerKey(data.resource.id) || side !== "inputs" || key !== data.resource.id) return;
    const capacity = tankCapacity(data.upgrade?.resource, data.debugUnlimited);
    const stored = data.debugUnlimited ? capacity : data.count;
    const result = transfer(data.resource, stored, capacity);
    if (!result) return;
    const count = data.debugUnlimited ? data.count : result.volume;
    return { node: { ...node, data: { ...data, count } }, inventory: result.inventory };
  }
  if (node.type === "plant") {
    const supply = CROP_SUPPLIES.find((entry) => entry === key);
    if (!supply || side !== "inputs") return;
    const incoming = fluidInContainer(bag.held.resource);
    const farm = node.data.industrialFarm;
    if (farm?.built) {
      const resource = farmFluid(farm, supply);
      if (!resource) return;
      const allowed = [resource, ...(resource.alternatives ?? [])];
      const total = farmInputCount(farm, supply);
      const direction = fluidTransferSide(side, total, right);
      for (const fluid of allowed) {
        if (incoming && incoming.id !== fluid.id) continue;
        const stored = farm.inputs[fluid.id] ?? 0;
        const result = transferFluidContainer(bag, direction, fluid, stored, stored + farmFluidCapacity(farm, supply) - total);
        if (result) return { node: { ...node, data: { ...node.data, industrialFarm: {
          ...farm, inputs: { ...farm.inputs, [fluid.id]: result.volume },
        } } }, inventory: result.inventory };
      }
      return;
    }
    const manager = node.data.cropManager;
    if (!manager) return;
    const slot = cropSupply(manager, supply);
    if (!slot.enabled) return;
    const resource = CROP_SUPPLY_RESOURCES[supply];
    const direction = fluidTransferSide(side, slot.count, right);
    for (const fluid of [resource, ...resource.alternatives]) {
      if (incoming && incoming.id !== fluid.id) continue;
      const potency = cropSupplyPotency(fluid.id);
      const stored = (slot.fluids?.[fluid.id] ?? 0) / potency;
      const result = transferFluidContainer(bag, direction, fluid, stored,
        stored + Math.floor((cropSupplyCapacity(manager, supply) - slot.count) / potency));
      if (result) return { node: { ...node, data: { ...node.data, cropManager: {
        ...manager, supplies: { ...manager.supplies, [supply]: addCropSupplyFluid(slot, fluid.id, result.volume - stored) },
      } } }, inventory: result.inventory };
    }
    return;
  }
  const resource = readPort(node, portId(side === "inputs" ? "input" : "output", key))?.resource;
  if (resource?.kind !== "fluid") return;
  if (node.type === "water" || node.type === "oil") {
    const stored = node.type === "water" ? node.data.water.buffer : oilFluidBuffer(node.data.oil, key);
    const result = transfer(resource, stored, stored);
    if (!result) return;
    const updated = node.type === "water"
      ? { ...node, data: { ...node.data, water: { ...node.data.water, buffer: result.volume } } }
      : { ...node, data: { ...node.data, oil: setOilFluidBuffer(node.data.oil, key, result.volume) } };
    return { node: updated, inventory: result.inventory };
  }
  if (node.type === "pack") {
    const pack = node.data.pack;
    const slot = flowKey("fluid", key);
    const result = transfer(resource, pack[side][slot] ?? 0, packCapacity("fluid"));
    if (result) return { node: { ...node, data: { ...node.data, pack: {
      ...pack, [side]: { ...pack[side], [slot]: result.volume },
    } } }, inventory: result.inventory };
  }
  if (node.type === "factoryLink") {
    const slot = node.data[side][key];
    if (!slot) return;
    const result = transfer(resource, slot.count, linkCapacity("fluid"));
    if (result) return { node: { ...node, data: { ...node.data, [side]: {
      ...node.data[side], [key]: { ...slot, count: result.volume },
    } } }, inventory: result.inventory };
  }
}
