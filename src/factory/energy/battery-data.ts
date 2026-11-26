export const SMALL_LITHIUM_BATTERY = "gregtech:gt.metaitem.01@32518";
export const LITHIUM_CAPACITY = 100_000;
export function batteryCharge(stack: {
  resource: { id: string; tooltip?: string[] };
  chargeEU?: number;
}) {
  if (stack.resource.id !== SMALL_LITHIUM_BATTERY) return 0;
  if (stack.chargeEU !== undefined) return stack.chargeEU;
  // The index's NBT is an exported display sample, not a new item's runtime charge.
  return 0;
}
