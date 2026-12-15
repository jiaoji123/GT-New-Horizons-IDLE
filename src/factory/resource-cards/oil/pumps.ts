import type { IndexedResource } from "../../../items/types";

/** GTNH pumps extract 1,000 L per 160 / 2^tier ticks. */
export interface PumpDevice {
  tier: number;
  label: string;
  speed: number;
}
export const PUMPS: Record<string, PumpDevice> = {
  "gregtech:gt.blockmachines@1140": { tier: 1, label: "基础泵", speed: 250 },
  "gregtech:gt.blockmachines@1141": { tier: 2, label: "优质泵", speed: 500 },
  "gregtech:gt.blockmachines@1142": { tier: 3, label: "进阶泵", speed: 1_000 },
};
// Exact IDs keep covers and casings from being installed as a pump.
export function pumpDevice(resource: IndexedResource | undefined) {
  return resource?.kind === "item" && Object.hasOwn(PUMPS, resource.id)
    ? PUMPS[resource.id]
    : undefined;
}
