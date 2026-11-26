import type { MachineNode } from "./MachineCard";
import type { Stack } from "../../inventory/model";

export const LIQUID_AIR_HATCH = "gregtech:gt.blockmachines@12736";
export const LIQUID_AIR_INPUT_CAPACITY = 100_000_000;

export const isLiquidAir = (resource: { kind: string; id: string }) =>
  resource.kind === "fluid" && resource.id === "liquidair";

export function machineInputCapacity(resource: { kind: string; id: string }, upgraded?: boolean) {
  if (resource.kind !== "fluid") return 64;
  return upgraded && isLiquidAir(resource) ? LIQUID_AIR_INPUT_CAPACITY : 64_000;
}

export function installLiquidAirHatch(node: MachineNode, held: Stack | null) {
  if (held?.resource.kind !== "item" || held.resource.id !== LIQUID_AIR_HATCH ||
    node.data.liquidAirHatch || node.data.awaitingDevice || node.data.pendingConstruction ||
    node.data.aePatterns?.mode === "ae") return;
  const recipes = [node.data.machineRecipe, ...(node.data.sharedRecipes?.extra ?? [])];
  if (!recipes.some((state) => state?.recipe.inputs.some(isLiquidAir))) return;
  return {
    node: { ...node, data: { ...node.data, liquidAirHatch: true as const } },
    held: held.count > 1 ? { ...held, count: held.count - 1 } : null,
  };
}
