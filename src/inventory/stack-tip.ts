import { batteryCharge, SMALL_LITHIUM_BATTERY } from "../factory/energy/battery-data";
import { itemTipLines } from "../items/nei/McTip";
import { resourceLabel, type IndexedResource } from "../items/types";
import type { Stack } from "./model";

export function inventoryTipLines(stack: Stack, resource: IndexedResource = stack.resource) {
  const battery = stack.resource.id === SMALL_LITHIUM_BATTERY;
  return itemTipLines({
    name: resourceLabel(resource),
    id: stack.resource.id,
    tooltip: battery ? (stack.resource.tooltip ?? []).filter((line) => !line.includes("GT.ItemCharge")) : stack.resource.tooltip,
    extra: [
      stack.resource.id,
      stack.resource.kind === "fluid" ? `数量 ${stack.count.toLocaleString()} L` : `数量 ${stack.count}`,
      ...(battery ? [`NBT: {GT.ItemCharge:${batteryCharge(stack)}L}`] : []),
    ],
  });
}
