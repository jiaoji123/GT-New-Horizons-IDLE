import { STEAM_INPUT, STEAM_RESOURCE, isSteamConsumer, steamStored, steamBufferCapacity } from "./steam-buffer";
import type { Inventory } from "../../inventory/model";
import { fluidInContainer, fluidTransferSide, transferFluidContainer } from "../../inventory/fluid-containers";
import { defaultBoilerState } from "../power/boiler";
import { generatorResource, generatorSlotKey } from "../power/generator";
import { isSteamTurbine, sourceFlows, sourceInputCapacity, sourceOutputCapacity, STEAM_TURBINE_STEAM_ALIAS } from "../power/source-buffers";
import { machineInputCapacity } from "./liquid-air-hatch";
import type { MachineNode } from "./MachineCard";
import { machinePorts, machineSlotKey } from "./machine-recipes";
import { machineSection, patchMachineSection } from "./shared-recipes";

export function transferCardFluid(
  data: MachineNode["data"],
  side: "inputs" | "outputs",
  key: string,
  inventory: Inventory,
  right: boolean,
) {
  if (data.awaitingDevice || data.pendingConstruction || data.aePatterns?.mode === "ae") return;
  if (key === STEAM_INPUT && side === "inputs" && isSteamConsumer(data.machineItemId)) {
    const stored = steamStored(data);
    const result = transferFluidContainer(inventory, fluidTransferSide(side, stored, right), STEAM_RESOURCE, stored, steamBufferCapacity(data));
    if (!result) return;
    return { inventory: result.inventory, patch: { steamBuffer: result.volume } };
  }
  if (data.nonRecipe) {
    const flow = sourceFlows(data)?.[side].find((entry) =>
      entry.unit === "L" && generatorSlotKey(entry.resource) === key);
    if (!flow) return;
    const state = data.boiler ?? defaultBoilerState();
    const stored = state[side]?.[key] ?? 0;
    const direction = fluidTransferSide(side, stored, right);
    const heldFluid = direction === "inputs" && inventory.held && isSteamTurbine(data)
      ? fluidInContainer(inventory.held.resource) : undefined;
    const fluid = flow.resource.id === "steam" && heldFluid?.id === STEAM_TURBINE_STEAM_ALIAS
      ? heldFluid : generatorResource(flow);
    const result = transferFluidContainer(
      inventory, direction, fluid, stored,
      side === "inputs" ? sourceInputCapacity(data, flow) : sourceOutputCapacity(data, flow),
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
  const stored = state[side][section.key] ?? 0;
  const result = transferFluidContainer(
    inventory, fluidTransferSide(side, stored, right), slot, stored,
    side === "inputs" ? machineInputCapacity(slot, data.liquidAirHatch, state) : stored,
  );
  if (!result) return;
  return {
    inventory: result.inventory,
    patch: patchMachineSection(data, section.index, {
      ...state, [side]: { ...state[side], [section.key]: result.volume },
    }),
  };
}
