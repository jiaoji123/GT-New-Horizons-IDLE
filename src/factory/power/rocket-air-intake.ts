import type { MachineNode } from "../machines/MachineCard";
import { machineHatchPartCounts, quantityParts } from "../machines/construction/construction";

const intakes = [
  { id: "gregtech:gt.blockmachines@861", liters: 5_000, capacity: 128_000 },
  { id: "gregtech:gt.blockmachines@31070", liters: 40_000, capacity: 256_000 },
  { id: "gregtech:gt.blockmachines@32765", liters: 2_000_000_000, capacity: 2_000_000_000 },
];

export function rocketAirIntake(data: MachineNode["data"]) {
  if (data.nonRecipe?.sourceId !== "large-rocket-engine" || data.pendingConstruction || data.awaitingDevice) return;
  const actual = machineHatchPartCounts(data);
  const totals = { liters: 0, capacity: 0 };
  const parts = !actual && data.installedStructure
    ? quantityParts(data.machineItemId, 1, undefined, data.constructionQuantities) : undefined;
  for (const intake of intakes) {
    const count = actual?.[intake.id] ?? parts?.reduce((sum, part) =>
      sum + ((data.installedStructure?.[part.id] ?? part.id) === intake.id ? part.count : 0), 0) ?? 0;
    totals.liters += count * intake.liters;
    totals.capacity += count * intake.capacity;
  }
  return totals.capacity > 0 ? totals : undefined;
}
