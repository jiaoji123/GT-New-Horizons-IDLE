import { sharedSlot } from "./shared-recipes";
import { PortHandle } from "../wires/PortHandle";
import { portId } from "../wires/model";
import { AUTO_FURNACE_INPUT, FURNACE_OUTPUT } from "./furnace/furnace-auto";
import { isFurnace } from "./furnace/furnace-fuels";
import { machinePorts, machineSlotKey } from "./machine-recipes";
import type { MachineNode } from "./MachineCard";

/** Reserve material handles while the equipment or its structure is awaiting submission. */
export function BlueprintPorts({ data }: { data: MachineNode["data"] }) {
  if (!data.machineRecipe) return null;
  const sections = [data.machineRecipe, ...(data.sharedRecipes?.extra ?? [])];
  return <>{sections.flatMap(({ recipe }, section) =>
    (["inputs", "outputs"] as const).flatMap((side) =>
      machinePorts(recipe[side]).map((resource, index) => {
        const kind = side === "inputs" ? "input" : "output";
        const key = section === 0 && isFurnace(data.machineItemId) && index === 0
          ? (kind === "input" ? AUTO_FURNACE_INPUT : FURNACE_OUTPUT)
          : sharedSlot(section, machineSlotKey(resource));
        return <PortHandle key={portId(kind, key)} side={kind} disabled id={portId(kind, key)} />;
      }),
    ),
  )}</>;
}
