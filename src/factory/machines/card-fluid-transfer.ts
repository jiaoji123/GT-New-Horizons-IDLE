import type { Inventory } from "../../inventory/model";
import { transferFluidContainer } from "../../inventory/fluid-containers";
import { defaultBoilerState } from "../power/boiler";
import { generatorResource, generatorSlotKey } from "../power/generator";
import { sourceFlows, sourceSlotCapacity } from "../power/source-buffers";
import { machineInputCapacity } from "./liquid-air-hatch";
import type { MachineNode } from "./MachineCard";
import { machinePorts, machineSlotKey } from "./machine-recipes";
import { machineSection, patchMachineSection } from "./shared-recipes";

export function transferCardFluid(
  data: MachineNode["data"],
  side: "inputs" | "outputs",
  key: string,
  inventory: Inventory,
) {
  if (data.awaitingDevice || data.pendingConstruction || data.aePatterns?.mode === "ae") return;
  if (data.nonRecipe) {
    const flow = sourceFlows(data)?.[side].find((entry) =>
      entry.unit === "L" && generatorSlotKey(entry.resource) === key);
    if (!flow) return;
    const state = data.boiler ?? defaultBoilerState();
    const result = transferFluidContainer(
      inventory, side, generatorResource(flow), state[side]?.[key] ?? 0, sourceSlotCapacity(flow),
    );
    if (!result) return;
    return { inventory: result.inventory, patch: { boiler: {
      ...state, [side]: { ...state[side], [key]: result.volume },
    } } };
  }
  const section = machineSection(data, key);
  const state = section.state;
  if (!state) return;
  const slot = machinePorts(state.recipe[side]).find((port) =>
    port.kind === "fluid" && machineSlotKey(port) === section.key);
  if (!slot) return;
  const result = transferFluidContainer(
    inventory, side, slot, state[side][section.key] ?? 0, machineInputCapacity(slot, data.liquidAirHatch),
  );
  if (!result) return;
  return {
    inventory: result.inventory,
    patch: patchMachineSection(data, section.index, {
      ...state, [side]: { ...state[side], [section.key]: result.volume },
    }),
  };
}
