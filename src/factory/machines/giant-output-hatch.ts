import type { MachineNode } from "./MachineCard";
import type { Stack } from "../../inventory/model";
import { machinePorts, machineSlotKey } from "./machine-recipes";
import { machineSection, patchMachineSection } from "./shared-recipes";

export const GIANT_OUTPUT_HATCH = "gregtech:gt.blockmachines@12737";

export function installGiantOutputHatch(node: MachineNode, held: Stack | null, key: string) {
  if (held?.resource.kind !== "item" || held.resource.id !== GIANT_OUTPUT_HATCH ||
    node.data.awaitingDevice || node.data.pendingConstruction || node.data.aePatterns?.mode === "ae") return;
  const section = machineSection(node.data, key);
  const state = section.state;
  if (!state || state.giantOutputs?.includes(section.key) || !machinePorts(state.recipe.outputs)
    .some((resource) => resource.kind === "fluid" && machineSlotKey(resource) === section.key)) return;
  return {
    node: { ...node, data: patchMachineSection(node.data, section.index, {
      ...state, giantOutputs: [...(state.giantOutputs ?? []), section.key],
    }) },
    held: held.count > 1 ? { ...held, count: held.count - 1 } : null,
  };
}
