import type { IndexedResource } from "../../items/types";

/**
 * Crop managers, by their exact local item IDs, that may be installed on a plant card to harvest automatically.
 * The speeds are this game's curve: infinite harvest, so the top tier stays a readable rate instead of doubling to
 * thousands per second. They are not GT's crop tick or power simulation.
 */
export interface HarvestDevice {
  tier: number;
  label: string;
  /** Harvests per second. */
  speed: number;
}
export const HARVEST_DEVICES: Record<string, HarvestDevice> = {
  "gregtech:gt.blockmachines@28001": { tier: 1, label: "基础", speed: 1 },
  "gregtech:gt.blockmachines@28002": { tier: 2, label: "进阶", speed: 2 },
  "gregtech:gt.blockmachines@28003": { tier: 3, label: "进阶 II", speed: 3 },
  "gregtech:gt.blockmachines@28004": { tier: 4, label: "进阶 III", speed: 4 },
  "gregtech:gt.blockmachines@28005": { tier: 5, label: "进阶 IV", speed: 5 },
  "gregtech:gt.blockmachines@28006": { tier: 6, label: "精英", speed: 6 },
  "gregtech:gt.blockmachines@28007": { tier: 7, label: "精英 II", speed: 8 },
  "gregtech:gt.blockmachines@28008": { tier: 8, label: "终极", speed: 10 },
  "gregtech:gt.blockmachines@28009": { tier: 9, label: "史诗", speed: 12 },
  "gregtech:gt.blockmachines@28010": { tier: 10, label: "史诗 II", speed: 16 },
  "gregtech:gt.blockmachines@28011": { tier: 11, label: "史诗 III", speed: 20 },
  "gregtech:gt.blockmachines@28012": { tier: 12, label: "史诗 IV", speed: 24 },
};
// Exact IDs keep similarly named machines from being installed as a harvester.
export function harvestDevice(resource: IndexedResource | undefined) {
  return resource?.kind === "item" && Object.hasOwn(HARVEST_DEVICES, resource.id)
    ? HARVEST_DEVICES[resource.id]
    : undefined;
}
