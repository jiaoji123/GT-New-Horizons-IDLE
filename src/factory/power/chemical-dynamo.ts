import { MAX_MACHINE_AMPS, VOLTAGES } from "../energy/model";
import type { MachineNode } from "../machines/MachineCard";
import { hatchDefinition, hatchLabel } from "../machines/construction/hatch-data";

export const CHEMICAL_ENGINE_SOURCE = "universal-chemical-fuel-engine";
const DEFAULT_DYNAMO = "gregtech:gt.blockmachines@36";

const spatialDynamos = new WeakMap<NonNullable<MachineNode["data"]["spatialBuild"]>, string | null>();
function spatialDynamo(spatial: NonNullable<MachineNode["data"]["spatialBuild"]>) {
  const cached = spatialDynamos.get(spatial);
  if (cached !== undefined) return cached ?? undefined;
  const item = Object.values(spatial.cells).find((id) => hatchDefinition(id)?.role === "dynamo");
  spatialDynamos.set(spatial, item ?? null);
  return item;
}

export function chemicalDynamo(data: MachineNode["data"]) {
  const spatial = data.spatialBuild;
  const item = spatial ? spatialDynamo(spatial)
    : data.installedStructure ? data.installedStructure[DEFAULT_DYNAMO] ?? DEFAULT_DYNAMO : undefined;
  const hatch = hatchDefinition(item);
  if (!hatch || hatch.role !== "dynamo") return;
  if (hatch.operational === false && hatch.family !== "激光动力仓") return;
  const voltage = VOLTAGES[hatch.tier], amps = hatch.maxAmps ?? hatch.ratedAmps ?? 1;
  const capacity = hatch.exactCapacity ? Math.min(Number(hatch.exactCapacity), Number.MAX_SAFE_INTEGER) : hatch.capacity;
  const copies = data.aePatterns?.copies ?? 1;
  return {
    laser: hatch.family === "激光动力仓",
    ratedAmps: amps,
    copies,
    label: hatchLabel(hatch),
    tier: hatch.tier,
    amps: Math.min(MAX_MACHINE_AMPS, amps * copies),
    limitPerMachine: Math.min(Number.MAX_SAFE_INTEGER, voltage * amps),
    hatchCapacity: Math.min(Number.MAX_SAFE_INTEGER, capacity * copies),
  };
}
