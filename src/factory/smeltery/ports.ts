import { autoDrawerKind } from "../machines/automatic-drawers";
import { FURNACE_INPUT_DRAWER, FURNACE_OUTPUT_DRAWER } from "../machines/furnace/furnace-fuels";
import { acceptsCastingItem, castingFluidInputRoom, fluidResource, fuels, meltingRecipe, smelteryKind } from "./model";
import type { IndexedResource } from "../../items/types";
import type { MachineNode } from "../machines/MachineCard";
import type { ResourcePort } from "../wires/model";

export const MELTING_INPUT = "smeltery-ore";
export const FUEL_INPUT = "smeltery-fuel";
export const CASTING_ITEM_INPUT = "smeltery-cast-item";
export const CASTING_INPUT = "smeltery-casting";
const isItemInput = (key?: string) => key === MELTING_INPUT || key === CASTING_ITEM_INPUT || key === FURNACE_INPUT_DRAWER || key === FURNACE_OUTPUT_DRAWER;
const isFluidInput = (key?: string) => key === FUEL_INPUT || key === CASTING_INPUT;
export const isSmelteryDrawerKey = (key?: string) => isItemInput(key) || isFluidInput(key) || (!!key && !!autoDrawerKind(key));
export const smelteryDrawerAccepts = (key: string, resource: IndexedResource) =>
  resource.kind === autoDrawerKind(key) || (resource.kind === "item" && isItemInput(key)) || (resource.kind === "fluid" && isFluidInput(key));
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
    Array.from({ length: node.data.smeltery.layout.drains }, (_, index) => drainKey(index));
}

export function readSmelteryPort(
  node: MachineNode, key: string, side: ResourcePort["side"], includeEmptyDrain = false,
): ResourcePort | undefined {
  if (!smelteryPorts(node, side).includes(key)) return;
  if (key === CASTING_OUTPUT) {
    const product = castingOutputResource(node.data.caster);
    if (product) return { key, side, resource: { ...product, amount: 1 }, recipe: "smeltery:" + node.id + ":" + key };
  }
  const bottom = side === "outputs" ? node.data.smeltery?.layers[0] : undefined;
  if (side === "outputs" && !bottom && !includeEmptyDrain) return;
  return { key, side, recipe: "smeltery:" + node.id + ":" + key,
    resource: { ...fluidResource(bottom?.id ?? key, bottom?.nbt), kind: isItemInput(key) ? "item" : "fluid", amount: 1 } };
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
  return key === CASTING_INPUT && source.kind === "fluid" ? castingFluidInputRoom(kind, caster, source) : 0;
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
  const layer = node.data.smeltery?.layers[0];
  return layer?.id === id ? layer.amount : 0;
}

export function drainSmeltery(node: MachineNode, id: string, amount: number) {
  const state = node.data.smeltery;
  const bottom = state?.layers[0];
  if (!state || !bottom || bottom.id !== id) return node;
  const layers = state.layers.slice();
  if (bottom.amount <= amount) layers.shift();
  else layers[0] = { ...bottom, amount: bottom.amount - amount };
  return { ...node, data: { ...node.data, smeltery: { ...state, layers } } };
}
