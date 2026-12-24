import { rocketLaserDynamo } from "../energy/power-devices";
import type { Wire } from "../wires/model";
import type { BoardNode } from "../board/node-types";
import { VOLTAGES } from "../energy/model";
import { constructionHatchParts, machineHatchPartCounts } from "../machines/construction/construction";
import { hatchDefinition } from "../machines/construction/hatch-data";
import { energyPortMembers, installedEnergyPorts } from "../machines/construction/hatch-topology";
import { CHEMICAL_ENGINE_SOURCE, chemicalDynamo } from "./chemical-dynamo";

export const LASER_TUNNEL = "laser-tunnel:";

export function laserDynamo(node?: BoardNode) {
  if (node?.type !== "machine" || node.data.pendingConstruction) return;
  if (node.data.nonRecipe?.sourceId !== CHEMICAL_ENGINE_SOURCE) return rocketLaserDynamo(node.data);
  const dynamo = chemicalDynamo(node.data);
  return dynamo?.laser ? dynamo : undefined;
}

export function laserReceiver(node: BoardNode | undefined, key?: string) {
  if (node?.type !== "machine" || node.data.nonRecipe || node.data.pendingConstruction) return;
  const { machineItemId, spatialBuild, installedStructure, constructionQuantities, aePatterns } = node.data;
  if (!machineItemId || (!spatialBuild && !installedStructure)) return;
  const members = energyPortMembers(key);
  if (members) {
    if (members.length !== 1) return;
    const port = installedEnergyPorts(machineItemId, spatialBuild, node.id, aePatterns?.copies).find(({ key }) => key === members[0]);
    const hatch = hatchDefinition(port?.item);
    return hatch?.family === "激光能源仓" ? { hatch, copies: port?.copies ?? 1 } : undefined;
  }
  const hatches = constructionHatchParts(machineItemId, installedStructure, machineHatchPartCounts(node.data), constructionQuantities)
    .filter(({ hatch }) => hatch.role === "energy");
  const [entry] = hatches;
  return hatches.length === 1 && entry.count === (aePatterns?.copies ?? 1) && entry.hatch.family === "激光能源仓"
    ? { hatch: entry.hatch, copies: entry.count } : undefined;
}

export function laserTunnelRate(node?: BoardNode) {
  const dynamo = laserDynamo(node);
  return dynamo ? Math.min(Number.MAX_SAFE_INTEGER, VOLTAGES[dynamo.tier] * dynamo.ratedAmps * dynamo.copies * 20) : 0;
}

export function laserTunnelConflict(connection: Pick<Wire, "source" | "target" | "targetHandle">,
  edges: readonly Wire[], excludeId?: string) {
  return edges.some((edge) => edge.id !== excludeId && edge.data?.sourceRecipe.startsWith(LASER_TUNNEL) &&
    (edge.source === connection.source || (edge.target === connection.target && edge.targetHandle === connection.targetHandle)));
}
