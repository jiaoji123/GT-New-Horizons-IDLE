import type { BoardNode } from "../board/node-types";
import { electricMachineDefinition, energyCapacity, VOLTAGES, type EnergyState } from "../energy/model";
import { constructionHatchParts, machineHatchPartCounts } from "./construction/construction";
import { CLEANROOM, cleanroomDimensions, defaultSpatialStructureTier } from "./construction/spatial";
import type { MachineNode } from "./MachineCard";
import { recipeNeedsCleanroom } from "../../recipes/cleanroom";
import type { Recipe } from "../../recipes/types";
import { steamMachine } from "./steam-machines";

export const CLEANROOM_ART = "/power-art/cleanroom.png";

export type CleanroomState = { ticks: number; cleanness: number; running: boolean };
export const cleanroomTooSmall = "需要超净间，超净间尺寸不满足要求";
export type CleanroomCoverage = { capacity: number; cleanness: number };

export const roomDimensions = (data: MachineNode["data"]) =>
  cleanroomDimensions(data.spatialBuild?.structureTier ?? defaultSpatialStructureTier(CLEANROOM));

export function roomCapacity(data: MachineNode["data"]) {
  const { width, depth, height } = roomDimensions(data);
  return (width - 2) * (depth - 2) * (height - 2);
}

export function cleanroomEnergy(data: MachineNode["data"]): EnergyState | undefined {
  if (data.machineItemId !== CLEANROOM || data.pendingConstruction || data.awaitingDevice || data.sharedStructureError) return;
  const hatch = constructionHatchParts(CLEANROOM, data.installedStructure, machineHatchPartCounts(data),
    data.constructionQuantities).find(({ hatch }) => hatch.role === "energy")?.hatch;
  if (!hatch) return;
  return { tier: hatch.tier, amps: hatch.maxAmps ?? 1, hatchCapacity: hatch.capacity,
    stored: Math.min(hatch.capacity, data.energy?.stored ?? 0) };
}

export function cleanroomCycle(data: MachineNode["data"], energy: EnergyState) {
  const overclocks = Math.max(0, Math.floor(Math.log(Math.max(1, VOLTAGES[energy.tier] * (energy.tier === 1 ? 2 : 1) / 40)) / Math.log(4)));
  return { eut: 4 * 4 ** overclocks, ticks: Math.max(1, Math.floor(45 * (roomDimensions(data).height - 1) / 2 ** overclocks)) };
}

export function advanceCleanroom(node: MachineNode): MachineNode {
  const data = node.data;
  const energy = cleanroomEnergy(data);
  const before = data.cleanroom;
  const cycle = energy && cleanroomCycle(data, energy);
  const running = !!(energy && cycle && energy.tier >= 1 && energy.stored >= cycle.eut && !data.nonRecipePaused);
  if (!running || !energy || !cycle) {
    if (!before?.running && !before?.cleanness && !before?.ticks) return node;
    return { ...node, data: { ...data, cleanroom: { ticks: 0, cleanness: 0, running: false } } };
  }
  const ticks = (before?.ticks ?? 0) + 1;
  const complete = ticks >= cycle.ticks;
  return { ...node, data: { ...data, energy: { ...energy, stored: energy.stored - cycle.eut },
    cleanroom: { ticks: complete ? 0 : ticks, cleanness: Math.min(10000, (before?.cleanness ?? 0) + (complete ? 100 : 0)), running: true } } };
}

const groupKey = (node: BoardNode) => JSON.stringify([node.board ?? "main", node.groupId]);

// Board order is also the order in which physical single-block copies claim room cells.
export function cleanroomCoverage(nodes: Iterable<BoardNode>) {
  const machines: Extract<BoardNode, { type: "machine" }>[] = [];
  const rooms = new Map<string, CleanroomCoverage>();
  for (const node of nodes) {
    if (node.type !== "machine" || !node.groupId || node.data.pendingConstruction || node.data.awaitingDevice) continue;
    if (node.data.machineItemId === CLEANROOM) {
      if (!node.data.cleanroom?.running || !node.data.cleanroom.cleanness || node.data.nonRecipePaused || node.data.sharedStructureError) continue;
      const key = groupKey(node);
      const capacity = roomCapacity(node.data);
      if (capacity > (rooms.get(key)?.capacity ?? 0))
        rooms.set(key, { capacity, cleanness: node.data.cleanroom.cleanness });
    } else if (electricMachineDefinition(node.data.machineItemId) || steamMachine(node.data.machineItemId)) machines.push(node);
  }
  const result = new Map<string, CleanroomCoverage>();
  for (const machine of machines) {
    const room = rooms.get(groupKey(machine));
    if (!room) continue;
    const itemId = machine.data.machineItemId;
    const single = electricMachineDefinition(itemId)?.kind === "single" ||
      ["bronze", "steel", "pump"].includes(steamMachine(itemId)?.pressure ?? "");
    if (!single) {
      result.set(machine.id, { capacity: Infinity, cleanness: room.cleanness });
      continue;
    }
    const copies = machine.data.aePatterns?.copies ?? 1;
    const covered = Math.min(copies, Math.max(0, room.capacity));
    result.set(machine.id, { capacity: covered, cleanness: room.cleanness });
    room.capacity -= covered;
  }
  return result;
}

export function cleanroomIssue(recipe: Recipe | undefined, coverage?: CleanroomCoverage, copies = 1) {
  if (!recipeNeedsCleanroom(recipe)) return;
  if (!coverage) return "需要运行中的超净间";
  if (coverage.capacity < copies) return cleanroomTooSmall;
}

export function cleanroomElectricInput(data: MachineNode["data"]) {
  const energy = cleanroomEnergy(data);
  if (!energy) return;
  return { tier: energy.tier, amps: energy.amps ?? 1, stored: energy.stored,
    capacity: energyCapacity(energy), reserve: 0, active: !data.nonRecipePaused };
}
