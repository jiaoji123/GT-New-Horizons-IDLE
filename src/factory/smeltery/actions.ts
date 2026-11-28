import { clickSlot, sameItem, type Inventory, type Stack } from "../../inventory/model";
import { fluidInContainer, transferFluidContainer } from "../../inventory/fluid-containers";
import type { MachineNode } from "../machines/MachineCard";
import { acceptsCastingItem, castingFluidInputRoom, fluidResource, fuels, meltingRecipe, smelteryKind } from "./model";
import { fuelCapacity } from "./ports";

export type SmelteryAction =
  | { target: "drain"; index: number; fluid: string | null }
  | { target: "ore-auto" }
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

export function interactSmeltery(node: MachineNode, bag: Inventory, action: SmelteryAction) {
  const kind = smelteryKind(node.data.machineItemId);
  if (!kind || node.data.pendingConstruction || node.data.awaitingDevice) return;
  const data = node.data;
  const furnace = data.smeltery;
  if (kind === "furnace" && furnace) {
    if (action.target === "drain") {
      const { index, fluid } = action;
      if (!Number.isInteger(index) || index < 0 || index >= furnace.drains.length ||
          (fluid !== null && !furnace.layers.some((layer) => layer.id === fluid) && furnace.drains[index] !== fluid)) return;
      const drains = furnace.drains.slice();
      drains[index] = fluid;
      return { data: { ...data, smeltery: { ...furnace, drains } }, inventory: bag };
    }
    if (action.target === "fuel-settings") {
      const id = action.id ?? undefined;
      if (id && !fuels.has(id)) return;
      return { data: { ...data, smeltery: { ...furnace, fuelId: id } }, inventory: bag };
    }
    if (action.target === "ore-auto") {
      const held = bag.held;
      if (!held || held.resource.kind !== "item" || !meltingRecipe(held.resource.id)) return;
      let remaining = held.count;
      const slots = furnace.slots.map((slot) => {
        if (slot || !remaining) return slot;
        remaining--;
        return { ...held, count: 1 };
      });
      if (remaining === held.count) return;
      return { data: { ...data, smeltery: { ...furnace, slots } },
        inventory: { ...bag, held: remaining ? { ...held, count: remaining } : null } };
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
      if (action.right) {
        const fuel = furnace.fuel;
        if (!fuel) return;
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
    const fluid = action.right ? current && fluidResource(current.id, current.nbt) :
      bag.held && fluidInContainer(bag.held.resource);
    if (!fluid) return;
    const stored = current?.amount ?? 0;
    const capacity = action.right ? stored : stored + castingFluidInputRoom(kind, caster, fluid);
    const moved = transferFluidContainer(bag, action.right ? "outputs" : "inputs", fluid, stored, capacity);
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
