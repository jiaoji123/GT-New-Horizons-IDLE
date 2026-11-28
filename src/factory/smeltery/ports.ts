import { acceptsCastingFluid, acceptsCastingItem, CASTING_BUFFER, fluidResource, fuels, meltingRecipe, smelteryKind } from "./model";
import type { IndexedResource } from "../../items/types";
import type { MachineNode } from "../machines/MachineCard";
import type { ResourcePort } from "../wires/model";

export const MELTING_INPUT = "smeltery-ore";
export const FUEL_INPUT = "smeltery-fuel";
export const CASTING_ITEM_INPUT = "smeltery-cast-item";
export const CASTING_INPUT = "smeltery-casting";
const isItemInput = (key?: string) => key === MELTING_INPUT || key === CASTING_ITEM_INPUT;
const isFluidInput = (key?: string) => key === FUEL_INPUT || key === CASTING_INPUT;
export const isSmelteryDrawerKey = (key?: string) => isItemInput(key) || isFluidInput(key);
export const smelteryDrawerAccepts = (key: string, resource: IndexedResource) =>
  (resource.kind === "item" && isItemInput(key)) || (resource.kind === "fluid" && isFluidInput(key));
export const drawerResourceKey = (data: { resource: IndexedResource; smelteryDrawerKey?: string }) =>
  data.smelteryDrawerKey ?? data.resource.id;
export const CASTING_OUTPUT = "smeltery-product";
export const isSmelteryDrain = (handle?: string | null) => !!handle?.startsWith("o:smeltery-drain-");
export const drainKey = (index: number) => "smeltery-drain-" + index;
export const fuelCapacity = (tanks: number) => tanks * 4000;

export const castingOutputResource = (caster: MachineNode["data"]["caster"]) =>
  caster?.product ?? caster?.cooling?.output.resource;

export function smelteryPorts(node: MachineNode, side: "inputs" | "outputs"): string[] {
  if (node.data.pendingConstruction || node.data.awaitingDevice) return [];
  const kind = smelteryKind(node.data.machineItemId);
  if (!kind) return [];
  if (kind !== "furnace") return side === "inputs" ? [CASTING_ITEM_INPUT, CASTING_INPUT] : castingOutputResource(node.data.caster) ? [CASTING_OUTPUT] : [];
  if (!node.data.smeltery) return [];
  return side === "inputs" ? [MELTING_INPUT, FUEL_INPUT] :
    node.data.smeltery.drains.map((_, index) => drainKey(index));
}

export function readSmelteryPort(node: MachineNode, key: string, side: ResourcePort["side"]): ResourcePort | undefined {
  if (!smelteryPorts(node, side).includes(key)) return;
  if (key === CASTING_OUTPUT) {
    const product = castingOutputResource(node.data.caster);
    if (product) return { key, side, resource: { ...product, amount: 1 }, recipe: "smeltery:" + node.id + ":" + key };
  }
  const state = node.data.smeltery;
  const id = side === "outputs" ? state?.drains[Number(key.slice("smeltery-drain-".length))] : key;
  if (!id) return;
  return { key, side, recipe: "smeltery:" + node.id + ":" + key,
    resource: { ...fluidResource(id, state?.layers.find((layer) => layer.id === id)?.nbt), kind: isItemInput(key) ? "item" : "fluid", amount: 1 } };
}

export function smelteryInputRoom(node: MachineNode, key: string, source: ResourcePort["resource"]) {
  const furnace = node.data.smeltery;
  if (furnace && key === MELTING_INPUT) {
    if (!meltingRecipe(source.id)) return 0;
    return furnace.slots.reduce((sum, slot) =>
      sum + (!slot ? 1 : 0), 0);
  }
  if (furnace && key === FUEL_INPUT && fuels.has(source.id) && (!furnace.fuelId || furnace.fuelId === source.id) &&
      (!furnace.fuel || furnace.fuel.id === source.id)) {
    return fuelCapacity(furnace.layout.tanks) - (furnace.fuel?.amount ?? 0);
  }
  const kind = smelteryKind(node.data.machineItemId);
  if (kind !== "table" && kind !== "basin") return 0;
  const caster = node.data.caster;
  if (key === CASTING_ITEM_INPUT)
    return !caster?.cast && acceptsCastingItem(kind, source.id) ? 1 : 0;
  if (key !== CASTING_INPUT || !acceptsCastingFluid(kind, source.id) ||
      (caster?.fluid && (caster.fluid.id !== source.id || caster.fluid.nbt !== source.nbt))) return 0;
  return CASTING_BUFFER - (caster?.fluid?.amount ?? 0);
}

export function depositSmeltery(node: MachineNode, key: string, source: ResourcePort["resource"], count: number): MachineNode {
  const smeltery = node.data.smeltery;
  if (smeltery && key === MELTING_INPUT) {
    const slots = smeltery.slots.map((slot) => {
      if (slot || !count) return slot;
      count--;
      return { resource: source, count: 1 };
    });
    return { ...node, data: { ...node.data, smeltery: { ...smeltery, slots } } };
  }
  if (smeltery && key === FUEL_INPUT)
    return { ...node, data: { ...node.data, smeltery: { ...smeltery,
      fuel: { id: source.id, amount: (smeltery.fuel?.amount ?? 0) + count } } } };
  const caster = node.data.caster;
  if (key === CASTING_ITEM_INPUT) return { ...node, data: { ...node.data, caster: { ...caster,
    cast: { resource: source, count: (caster?.cast?.count ?? 0) + count } } } };
  return { ...node, data: { ...node.data, caster: { ...caster,
    fluid: { id: source.id, nbt: source.nbt, amount: (caster?.fluid?.amount ?? 0) + count } } } };
}

export function smelteryFluidAvailable(node: MachineNode, id: string) {
  return node.data.smeltery?.layers.find((layer) => layer.id === id)?.amount ?? 0;
}

export function drainSmeltery(node: MachineNode, id: string, amount: number) {
  const state = node.data.smeltery;
  if (!state) return node;
  const index = state.layers.findIndex((layer) => layer.id === id);
  if (index < 0) return node;
  const layers = state.layers.slice();
  const available = layers[index].amount;
  if (available <= amount) layers.splice(index, 1);
  else layers[index] = { ...layers[index], amount: available - amount };
  return { ...node, data: { ...node.data, smeltery: { ...state, layers } } };
}
