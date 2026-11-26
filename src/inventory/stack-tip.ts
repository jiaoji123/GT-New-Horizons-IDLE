import { canOpenLootBag } from "./loot-bag";
import { batteryCharge, SMALL_LITHIUM_BATTERY } from "../factory/energy/battery-data";
import { itemTipLines } from "../items/nei/McTip";
import { resourceLabel, type IndexedResource } from "../items/types";
import type { Stack } from "./model";

export function inventoryTipLines(stack: Stack, resource: IndexedResource = stack.resource) {
  const battery = stack.resource.id === SMALL_LITHIUM_BATTERY;
  return itemTipLines({
    name: resourceLabel({ ...resource, nbt: stack.resource.nbt }),
    id: stack.resource.id,
    tooltip: battery ? (stack.resource.tooltip ?? []).filter((line) => !line.includes("GT.ItemCharge")) : stack.resource.tooltip,
    extra: [
      stack.resource.id,
      stack.resource.kind === "fluid" ? `数量 ${stack.count.toLocaleString()} L` : `数量 ${stack.count}`,
      ...(stack.resource.nbt && !stack.resource.tooltip?.includes("NBT: " + stack.resource.nbt)
        ? ["NBT: " + stack.resource.nbt] : []),
      ...(canOpenLootBag(stack.resource) ? ["\u7a7a\u624b\u53f3\u952e\u6253\u5f00"] : []),
      ...(battery ? [`NBT: {GT.ItemCharge:${batteryCharge(stack)}L}`] : []),
    ],
  });
}
