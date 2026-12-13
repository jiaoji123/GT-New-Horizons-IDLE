import type { MachineNode } from "./MachineCard";
import { STEAM_INPUT } from "./steam-buffer";
import { hasMachineBuffers } from "./machine-recipes";
import { machineSection, remapRecipeHatchContents, sharedRecipeOrder, sharedSlot } from "./shared-recipes";
import { portId, readPort, type Wire } from "../wires/model";

export function removeSharedRecipe(node: MachineNode, section: number) {
  const { data } = node;
  const shared = data.sharedRecipes;
  if (!shared || !data.machineRecipe || !Number.isInteger(section)) return;
  const states = [data.machineRecipe, ...shared.extra];
  if (!states[section] || hasMachineBuffers(states[section])) return;

  states.splice(section, 1);
  const remap = (index: number) => index > section ? index - 1 : index;
  const order = sharedRecipeOrder(shared).filter((index) => index !== section).map(remap);
  const next = shared.next === section ? order[0] : remap(shared.next);
  return {
    data: {
      ...data,
      machineRecipe: states[0],
      hatchContents: remapRecipeHatchContents(data, index => index === section ? undefined : remap(index)),
      sharedRecipes: states.length > 1 ? { extra: states.slice(1), next, order } : undefined,
    },
    remapWires(wires: Wire[]) {
      const endpoint = (id: string, handle: string | null | undefined) => {
        if (id !== node.id || !handle) return handle;
        const port = readPort(node, handle);
        if (!port || port.resource.kind === "power" || port.key === STEAM_INPUT) return handle;
        const { index, key } = machineSection(data, port.key);
        if (index === section) return false;
        return index > section
          ? portId(port.side === "inputs" ? "input" : "output", sharedSlot(remap(index), key))
          : handle;
      };
      return wires.flatMap((wire) => {
        const sourceHandle = endpoint(wire.source, wire.sourceHandle);
        const targetHandle = endpoint(wire.target, wire.targetHandle);
        if (sourceHandle === false || targetHandle === false) return [];
        return [sourceHandle === wire.sourceHandle && targetHandle === wire.targetHandle
          ? wire : { ...wire, sourceHandle, targetHandle }];
      });
    },
  };
}
