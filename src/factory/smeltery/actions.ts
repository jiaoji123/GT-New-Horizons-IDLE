import { clickSlot, sameItem, type Inventory, type Stack } from "../../inventory/model";
import { transferFluidContainer } from "../../inventory/fluid-containers";
import type { MachineNode } from "../machines/MachineCard";
import { fluidResource, fuels, meltingRecipe, smelteryKind } from "./model";
import { fuelCapacity } from "./ports";

export type SmelteryAction =
  | { target: "drain"; index: number; fluid: string | null }
  | { target: "ore"; index: number; right: boolean }
  | { target: "fuel" }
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
      const ids = furnace.fuel ? [furnace.fuel.id] : [...fuels.keys()];
      for (const id of ids) {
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
  if (action.target === "cast" && !caster.fluid && !caster.cooling && !caster.output &&
      (!bag.held || bag.held.resource.kind === "item")) {
    const { slot, inventory } = exchange(bag, caster.cast, action.right);
    return { data: { ...data, caster: { ...caster, cast: slot } }, inventory };
  }
  if (action.target === "output" && caster.output && !bag.held)
    return { data: { ...data, caster: { ...caster, output: undefined } }, inventory: { ...bag, held: caster.output } };
}
