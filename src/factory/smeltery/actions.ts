import { clickSlot, gather, sameItem, type Inventory, type Stack } from "../../inventory/model";
import { fluidInContainer, transferFluidContainer } from "../../inventory/fluid-containers";
import { putInto } from "../containers/chests/chest-transfer";
import type { MachineNode } from "../machines/MachineCard";
import { acceptsCastingItem, castingFluidInputRoom, fluidEqual, fluidResource, fuels, meltingRecipe, smelteryKind, type Furnace } from "./model";
import { fuelCapacity } from "./ports";

export type SmelteryAction =
  | { target: "layer-bottom"; id: string; nbt?: string }
  | { target: "layer-drain"; id: string; nbt?: string }
  | { target: "drain" }
  | { target: "ore-auto" }
  | { target: "ore-shift"; area: "ore" | "bag"; index: number }
  | { target: "ore-gather" }
  | { target: "fuel-settings"; id: string | null }
  | { target: "casting-fluid"; right: boolean }
  | { target: "ore"; index: number; right: boolean }
  | { target: "fuel"; right?: boolean }
  | { target: "cast"; right: boolean }
  | { target: "output" };

function exchange(bag: Inventory, current: Stack | undefined | null, right: boolean) {
  const result = clickSlot({ ...bag, slots: [current ?? null] }, 0, right);
  return { slot: result.slots[0] ?? undefined, inventory: { ...bag, held: result.held } };
}

function updateOreSlots(furnace: Furnace, slots: Furnace["slots"]): Furnace {
  const heat = furnace.heat.slice();
  slots.forEach((slot, index) => {
    if (slot !== furnace.slots[index]) heat[index] = 200;
  });
  return { ...furnace, slots, heat };
}

function fillOreSlots(furnace: Furnace, stack: Stack) {
  if (stack.resource.kind !== "item" || !meltingRecipe(stack.resource.id)) return;
  let remaining = stack.count;
  const slots = furnace.slots.map((slot) => {
    if (slot || !remaining) return slot;
    remaining--;
    return { ...stack, count: 1 };
  });
  if (remaining < stack.count)
    return { furnace: updateOreSlots(furnace, slots), rest: remaining ? { ...stack, count: remaining } : null };
}

export function interactSmeltery(node: MachineNode, bag: Inventory, action: SmelteryAction) {
  const kind = smelteryKind(node.data.machineItemId);
  if (!kind || node.data.pendingConstruction || node.data.awaitingDevice) return;
  const data = node.data;
  const furnace = data.smeltery;
  if (kind === "furnace" && furnace) {
    if (action.target === "drain" || action.target === "layer-drain") {
      const index = action.target === "drain" ? 0 : furnace.layers.findIndex((layer) => fluidEqual(layer, action));
      const layer = furnace.layers[index];
      if (!layer) return;
      const result = transferFluidContainer(bag, "outputs", fluidResource(layer.id, layer.nbt), layer.amount, 0);
      if (!result) return;
      const layers = furnace.layers.slice();
      if (result.volume > 0) layers[index] = { ...layer, amount: result.volume };
      else layers.splice(index, 1);
      return { data: { ...data, smeltery: { ...furnace, layers } }, inventory: result.inventory };
    }
    if (action.target === "layer-bottom") {
      const index = furnace.layers.findIndex((layer) => fluidEqual(layer, action));
      if (index <= 0) return;
      const layers = furnace.layers.slice();
      const [layer] = layers.splice(index, 1);
      layers.unshift(layer);
      return { data: { ...data, smeltery: { ...furnace, layers } }, inventory: bag };
    }
    if (action.target === "fuel-settings") {
      const id = action.id ?? undefined;
      if (id && !fuels.has(id)) return;
      return { data: { ...data, smeltery: { ...furnace, fuelId: id } }, inventory: bag };
    }
    if (action.target === "ore-auto") {
      const next = bag.held && fillOreSlots(furnace, bag.held);
      if (next) return { data: { ...data, smeltery: next.furnace }, inventory: { ...bag, held: next.rest } };
      return;
    }
    if (action.target === "ore-shift") {
      const { area, index } = action;
      if (area !== "ore" && area !== "bag") return;
      const source = area === "ore" ? furnace.slots : bag.slots;
      if (!Number.isInteger(index) || index < 0 || index >= source.length) return;
      const stack = source[index];
      if (!stack) return;

      if (area === "bag") {
        const next = fillOreSlots(furnace, stack);
        if (!next) return;
        const slots = bag.slots.slice();
        slots[index] = next.rest;
        return { data: { ...data, smeltery: next.furnace }, inventory: { ...bag, slots } };
      }

      const target = putInto(bag.slots, stack);
      if (target.slots === bag.slots) return;
      const slots = furnace.slots.slice();
      slots[index] = target.rest;
      return { data: { ...data, smeltery: updateOreSlots(furnace, slots) },
        inventory: { ...bag, slots: target.slots } };
    }
    if (action.target === "ore-gather") {
      if (!bag.held) return;
      const next = gather({ ...bag, slots: furnace.slots });
      if (!next.held || next.held.count === bag.held.count) return;
      return { data: { ...data, smeltery: updateOreSlots(furnace, next.slots) },
        inventory: { ...bag, held: next.held } };
    }
    if (action.target === "ore") {
      const { index, right } = action;
      if (!Number.isInteger(index) || index < 0 || index >= furnace.slots.length ||
          (bag.held && (bag.held.resource.kind !== "item" || !meltingRecipe(bag.held.resource.id)))) return;
      const slots = furnace.slots.slice();
      const heat = furnace.heat.slice();
      const current = slots[index];
      if (bag.held && current && (sameItem(current, bag.held) || bag.held.count > 1)) return;
      const { slot, inventory } = exchange(bag, current, right || (!current && (bag.held?.count ?? 0) > 1));
      if (!current || !slot || !sameItem(current, slot)) heat[index] = 200;
      slots[index] = slot ?? null;
      return { data: { ...data, smeltery: { ...furnace, slots, heat } }, inventory };
    }
    if (action.target === "fuel") {
      const fuel = furnace.fuel;
      if (action.right && fuel) {
        const moved = transferFluidContainer(bag, "outputs", fluidResource(fuel.id), fuel.amount, 0);
        if (moved) return { data: { ...data, smeltery: { ...furnace,
          fuel: moved.volume ? { ...fuel, amount: moved.volume } : undefined } }, inventory: moved.inventory };
        return;
      }
      const ids = furnace.fuel ? [furnace.fuel.id] : furnace.fuelId ? [furnace.fuelId] : [...fuels.keys()];
      for (const id of ids) {
        if (furnace.fuelId && furnace.fuelId !== id) continue;
        const filled = transferFluidContainer(bag, "inputs", fluidResource(id),
          furnace.fuel?.amount ?? 0, fuelCapacity(furnace.layout.tanks));
        if (filled) return { data: { ...data, smeltery: { ...furnace,
          fuel: { id, amount: filled.volume } } }, inventory: filled.inventory };
      }
    }
    return;
  }
  if (kind !== "table" && kind !== "basin") return;
  const caster = data.caster ?? {};
  if (action.target === "casting-fluid") {
    const current = caster.fluid;
    const take = action.right && !!current?.amount;
    const fluid = take && current ? fluidResource(current.id, current.nbt) :
      bag.held && fluidInContainer(bag.held.resource);
    if (!fluid) return;
    const stored = current?.amount ?? 0;
    const capacity = take ? stored : stored + castingFluidInputRoom(kind, caster, fluid);
    const moved = transferFluidContainer(bag, take ? "outputs" : "inputs", fluid, stored, capacity);
    if (moved) return { data: { ...data, caster: { ...caster,
      fluid: moved.volume ? { id: fluid.id, nbt: fluid.nbt, amount: moved.volume } : undefined } }, inventory: moved.inventory };
  }
  if (action.target === "cast" && (!bag.held ||
      (bag.held.resource.kind === "item" && acceptsCastingItem(kind, bag.held.resource.id)))) {
    const held = bag.held;
    const current = caster.cast;
    if (held && current && (held.count !== 1 || sameItem(held, current))) return;
    const { slot, inventory } = exchange(bag, current, held && !current ? true : action.right);
    return { data: { ...data, caster: { ...caster, cast: slot } }, inventory };
  }
  if (action.target === "output" && caster.output && !bag.held)
    return { data: { ...data, caster: { ...caster, output: undefined } }, inventory: { ...bag, held: caster.output } };
}
