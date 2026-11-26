import type { IndexedResource } from "../../../items/types";

/**
 * Pumps that may be installed on an oil card to draw automatically. Speeds are L per second and follow this game's
 * curve, not the pumps' in-game rates.
 */
export interface PumpDevice {
  tier: number;
  label: string;
  speed: number;
}
export const PUMPS: Record<string, PumpDevice> = {
  "gregtech:gt.blockmachines@1140": { tier: 1, label: "基础泵", speed: 1_000 },
  "gregtech:gt.blockmachines@1142": { tier: 2, label: "进阶泵", speed: 32_000 },
  "gregtech:gt.blockmachines@1141": { tier: 3, label: "优质泵", speed: 64_000 },
};
// Exact IDs keep covers and casings from being installed as a pump.
export function pumpDevice(resource: IndexedResource | undefined) {
  return resource?.kind === "item" && Object.hasOwn(PUMPS, resource.id)
    ? PUMPS[resource.id]
    : undefined;
}
