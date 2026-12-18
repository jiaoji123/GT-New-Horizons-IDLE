import type { Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import { batteryCharge, SMALL_LITHIUM_BATTERY } from "./battery-data";
import { fuelDefinition, type PowerDeviceState } from "./power-devices";

export type PowerSlot = "fuel" | "empty" | "battery";

export function transferPowerSlot(current: PowerDeviceState, held: Stack | null, slot: PowerSlot,
  right: boolean, art: { fuelArt?: IndexedResource; emptyArt?: IndexedResource; batteryArt?: IndexedResource }, copies = 1) {
  if (slot === "battery" ? current.kind !== "battery" : current.kind !== "generator") return;
  const { fuelArt, emptyArt, batteryArt } = art;
  let next = current,
    hand: Stack | null = held;
  if (slot === "battery") {
    if (held) {
      if (current.batteryInstalled || held.resource.id !== SMALL_LITHIUM_BATTERY) return;
      next = { ...current, batteryInstalled: true, stored: batteryCharge(held) };
      hand = held.count > 1 ? { ...held, count: held.count - 1 } : null;
    } else {
      if (!current.batteryInstalled) return;
      if (!batteryArt) return;
      hand = {
        resource: batteryArt,
        count: 1,
        chargeEU: current.stored,
      };
      next = { ...current, batteryInstalled: false, stored: 0 };
    }
  } else {
    const definition = fuelDefinition(current.fuelId)!,
      input = slot === "fuel",
      count = input ? current.fuelCount : current.emptyCount;
    const itemId = input ? definition.inputId : definition.outputId;
    if (held && held.resource.id !== itemId) return;
    if (held && input) {
      const amount = Math.min(right ? 1 : held.count, 64 * copies - count);
      if (amount <= 0) return;
      next = { ...current, fuelCount: count + amount };
      hand = amount < held.count ? { ...held, count: held.count - amount } : null;
    } else {
      if (!count || (held && input === false && held.count >= 64)) return;
      const amount = Math.min(right ? Math.ceil(count / 2) : count, 64 - (held?.count ?? 0));
      const resource = (input ? fuelArt : emptyArt) ?? {
        id: itemId,
        kind: "item",
        displayName: input ? definition.inputName : definition.outputName,
        recipeCount: 0,
      };
      hand = { resource, count: (held?.count ?? 0) + amount };
      next = input
        ? { ...current, fuelCount: count - amount }
        : { ...current, emptyCount: count - amount };
    }
  }
  return { state: next, held: hand };
}
