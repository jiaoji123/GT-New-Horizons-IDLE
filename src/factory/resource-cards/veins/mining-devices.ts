import type { IndexedResource } from "../../../items/types";
export const MINING_DEVICES: Record<string, { tier: number; label: string }> = {
  "gregtech:gt.blockmachines@679": { tier: 1, label: "LV" },
  "gregtech:gt.blockmachines@680": { tier: 2, label: "MV" },
  "gregtech:gt.blockmachines@681": { tier: 3, label: "HV" },
  "gregtech:gt.blockmachines@1158": { tier: 2, label: "MV" },
  "gregtech:gt.blockmachines@1177": { tier: 3, label: "HV" },
  "gregtech:gt.blockmachines@1178": { tier: 4, label: "EV" },
  "gregtech:gt.blockmachines@1179": { tier: 5, label: "IV" },
};
// Exact local item IDs prevent similarly named bags, plants and components from becoming upgrades.
export function miningDevice(resource: IndexedResource | undefined) {
  return resource?.kind === "item" && Object.hasOwn(MINING_DEVICES, resource.id)
    ? MINING_DEVICES[resource.id]
    : undefined;
}
// This is the game's upgrade curve, not GT's block-breaking time or power simulation.
export const miningSpeed = (tier: number) => 2 ** (tier - 1);
