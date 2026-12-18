import { STEAM_INPUT, isSteamConsumer } from "../machines/steam-buffer";
import type { HatchTopology } from "../machines/construction/hatch-topology";
import { hasVeinOre, selectedVeinOre, veinOreEnabled, VEIN_MERGED_OUTPUT } from "../resource-cards/veins/vein-core";
import { isRoutingObstacle } from "../board/groups/group-model";
import { autoOutputPort } from "../machines/automatic-drawers";
import { AUTO_FLUID, AUTO_ITEM } from "../machines/automatic";
import { chestById } from "../containers/chests/chests";
import { isPartBuilder } from "../../recipes/tinkers/tinkers-stations";
import { tankPorts } from "../machines/rc-tank/model";
import { smelteryKind } from "../smeltery/model";
import { drawerResourceKey, smelteryPorts } from "../smeltery/ports";
import { sourceFlows } from "../power/source-buffers";
import { CROP_FIELD_SOURCE, CROP_FIELD_TARGET, CROP_MANAGER_ENERGY_BUFFER, CROP_SUPPLIES, cropSupply } from "../agriculture/breeding/crop-manager";
import { FARM_SEED_PORT, FARM_SUBSOIL_PORT, farmFluid } from "../agriculture/breeding/industrial-farm";
import { LINK_ADD } from "../links/model";
import { sharedSlot } from "../machines/shared-recipes";
import { recipeVirtualCircuit, suppliesVirtualCircuit } from "../machines/virtual-circuit";
import { packPowerSide } from "../packs/factory-energy";
import { AUTO_FURNACE_INPUT, FURNACE_OUTPUT } from "../machines/furnace/furnace-auto";
import { isFurnace, FURNACE_FUEL_SLOT } from "../machines/furnace/furnace-fuels";
import { ENERGY_SLOT, isElectricMachine } from "../energy/model";
import {
  powerDeviceKind,
  hasPowerInput,
  hasPowerOutput,
  generatorFuelHandle,
  generatorReturnHandle,
  sourceOutputEnergy,
} from "../energy/power-devices";
import type { InternalNode, Connection } from "@xyflow/react";
import type { BoardNode } from "../board/node-types";
import { CAULDRON_ITEM } from "../containers/cauldron/cauldron";
import { isCraftingStation, machinePorts, machineSlotKey } from "../machines/machine-recipes";
import { PART_BUILDER_PORT, PATTERN_CHEST_PORT, CRAFTING_STATION_PORT, CHEST_PORT, TRASH_INPUT, normalizeConnection, portId } from "./model";
import { generatorSlotKey } from "../power/generator";
import { oilFluidId } from "../resource-cards/oil/oil-core";
import { WATER_ID } from "../resource-cards/water/water-core";
export function nodePorts(node: BoardNode, side: "input" | "output"): string[] {
  if (node.type === "machine" && node.data.machineItemId === CAULDRON_ITEM) return [];
  if (node.type === "factoryLink") return [
    ...Object.keys(side === "input" ? node.data.inputs : node.data.outputs).map((key) => portId(side, key)),
    ...(side === "input" ? [portId(side, LINK_ADD)] : []),
  ];
  if (node.type === "machine" && node.data.rcTank) return tankPorts(node.data.rcTank, side === "input" ? "inputs" : "outputs").map(key => portId(side, key));
  if (node.type === "machine" && smelteryKind(node.data.machineItemId))
    return smelteryPorts(node, side === "input" ? "inputs" : "outputs").map((key) => portId(side, key));
  if (node.type === "machine" && node.data.debugPower)
    return side === "output" ? [portId(side, ENERGY_SLOT)] : [];
  if (node.type === "machine" && node.data.nonRecipe) {
    const model = sourceFlows(node.data);
    if (model) {
      const ports = model[side === "input" ? "inputs" : "outputs"].map((flow) => portId(side, generatorSlotKey(flow.resource)));
      if ((side === "output" && model.eut > 0 && sourceOutputEnergy(node.data).amps !== 0) ||
          (side === "input" && model.eut < 0 && model.outputs.length > 0))
        ports.unshift(portId(side, ENERGY_SLOT));
      return ports;
    }
  }
  if (node.type === "machine" && powerDeviceKind(node.data.machineItemId)) {
    const ports: string[] = [];
    if (side === "input" && hasPowerInput(node.data.machineItemId))
      ports.push(portId(side, ENERGY_SLOT));
    if (side === "output" && hasPowerOutput(node.data.machineItemId))
      ports.push(portId(side, ENERGY_SLOT));
    if (powerDeviceKind(node.data.machineItemId) === "generator")
      ports.push(portId(side, side === "input" ? generatorFuelHandle : generatorReturnHandle));
    return ports;
  }
  if (node.type === "power") return [portId(side, ENERGY_SLOT)];
  if (node.type === "buffer" || node.type === "tank")
    return [portId(side, drawerResourceKey(node.data))];
  if (node.type === "chest") return chestById(node.data.chestId).patternOnly ? (side === "output" ? [PATTERN_CHEST_PORT] : []) : [portId(side, CHEST_PORT)];
  if (node.type === "oil") return side === "input" ? [] : [portId(side, oilFluidId(node.data.oil))];
  if (node.type === "water") return side === "input" ? [] : [portId(side, WATER_ID)];
  if (node.type === "trash") return side === "input" ? [TRASH_INPUT] : [];
  if (node.type === "pack") {
    const ports = node.data.pack.flows
      .filter((flow) => (side === "input" ? flow.direction === "input" : flow.direction === "output"))
      .map((flow) => portId(side, flow.resourceId));
    if (side === packPowerSide(node.data.pack))
      ports.push(portId(side, ENERGY_SLOT));
    return ports;
  }
  if (node.type === "vein")
    return side === "input"
      ? []
      : [
          ...(node.data.vein.merged ? [portId(side, VEIN_MERGED_OUTPUT)] : []),
          ...Object.keys(node.data.vein.buffer)
            .filter((id) => hasVeinOre(node.data.vein, id) && veinOreEnabled(node.data.vein, id) &&
              (!selectedVeinOre(node.data.vein) || id === node.data.vein.outputId))
            .map((id) => portId(side, id)),
        ];
  if (node.type === "plant") {
    if (node.data.industrialFarm) return !node.data.industrialFarm.built ? [] : side === "output"
      ? Object.keys(node.data.industrialFarm.outputs).map((id) => portId(side, id))
      : [ENERGY_SLOT, FARM_SEED_PORT, FARM_SUBSOIL_PORT, ...CROP_SUPPLIES.filter(key => farmFluid(node.data.industrialFarm!, key))].map((id) => portId(side, id));
    if (node.data.breeding) return side === "input" ? [CROP_FIELD_TARGET] : [];
    if (node.data.cropManager) return side === "output"
      ? [CROP_FIELD_SOURCE, ...Object.keys(node.data.cropManager.outputs).map((id) => portId(side, id))]
      : [portId("input", ENERGY_SLOT), portId("input", CROP_MANAGER_ENERGY_BUFFER), ...CROP_SUPPLIES.filter((key) => cropSupply(node.data.cropManager!, key).enabled)
        .map((key) => portId("input", key))];
    return side === "input"
      ? []
      : Object.keys(node.data.plant.buffer)
          .filter((id) => !node.data.plant.outputId || id === node.data.plant.outputId)
          .map((id) => portId(side, id));
  }
  if (node.type !== "machine") return [];
  if (isPartBuilder(node.data.machineItemId)) return side === "input" ? [PART_BUILDER_PORT] : [];
  if (isCraftingStation(node.data.machineItemId)) return side === "input" ? [CRAFTING_STATION_PORT] : [];
  if (node.data.automatic && node.data.aePatterns?.mode !== "ae") return side === "input"
    ? [...(node.data.automatic.inputs.some((slot) => !slot.overflow && slot.kind === "item") ? [AUTO_ITEM] : []),
      ...(node.data.automatic.inputs.some((slot) => !slot.overflow && slot.kind === "fluid") ? [AUTO_FLUID] : []), ...(isElectricMachine(node.data.machineItemId) ? [ENERGY_SLOT] : []), ...(isSteamConsumer(node.data.machineItemId) ? [STEAM_INPUT] : [])].map((key) => portId(side, key))
    : [...Object.keys(node.data.automatic.outputs), autoOutputPort("item"), autoOutputPort("fluid")].map((key) => portId(side, key));
  const runtime = node.data.aePatterns?.mode === "ae" ? undefined : node.data.machineRecipe;
  const furnace = isFurnace(node.data.machineItemId) && node.data.aePatterns?.mode !== "ae";
  const ports = runtime
    ? machinePorts(runtime.recipe[side === "input" ? "inputs" : "outputs"]).flatMap((resource, index) =>
        (furnace && index === 0) || (side === "input" && suppliesVirtualCircuit(recipeVirtualCircuit(node.data.machineItemId ?? "", runtime.recipe, runtime.virtualCircuit ?? node.data.virtualCircuit), resource) &&
          !runtime.inputs[machineSlotKey(resource)]) ? [] : [portId(side, machineSlotKey(resource))],
      )
    : [];
  for (const [index, section] of (node.data.sharedRecipes?.extra ?? []).entries()) {
    for (const resource of machinePorts(section.recipe[side === "input" ? "inputs" : "outputs"])) {
      if (side === "input" && suppliesVirtualCircuit(recipeVirtualCircuit(node.data.machineItemId ?? "", section.recipe, section.virtualCircuit ?? node.data.virtualCircuit), resource) &&
          !section.inputs[machineSlotKey(resource)]) continue;
      ports.push(portId(side, sharedSlot(index + 1, machineSlotKey(resource))));
    }
  }
  if (furnace) {
    ports.unshift(portId(side, side === "output" ? FURNACE_OUTPUT : AUTO_FURNACE_INPUT));
  }
  if (side === "input" && isSteamConsumer(node.data.machineItemId)) ports.push(portId(side, STEAM_INPUT));
  if (side === "input" && isElectricMachine(node.data.machineItemId))
    ports.push(portId(side, ENERGY_SLOT));
  if (side === "input" && isFurnace(node.data.machineItemId)) {
    ports.push(portId("input", FURNACE_FUEL_SLOT));
  }
  return ports;
}
// Snap over a compatible card to its nearest material slot, using React Flow's published geometry.
export function findConnectionSnap(
  point: { x: number; y: number },
  origin: { nodeId: string; handleId: string },
  nodes: BoardNode[],
  internal: (id: string) => InternalNode<BoardNode> | undefined,
  topology?: HatchTopology,
) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const side = origin.handleId.startsWith("i:") ? "output" : "input";
  let closest:
    | { connection: Connection; x: number; y: number; side: "input" | "output"; distance: number }
    | undefined;
  for (const node of nodes) {
    const geometry = internal(node.id);
    if (!geometry) continue;
    const at = geometry.internals.positionAbsolute,
      w = geometry.measured?.width || 320,
      h = geometry.measured?.height || 200;
    if (point.x < at.x || point.x > at.x + w || point.y < at.y || point.y > at.y + h) continue;
    for (const handleId of nodePorts(node, side)) {
      if (node.type === "machine" && (node.data.installedStructure || node.data.spatialBuild ||
          (side === "output" && node.data.automatic)) && typeof document !== "undefined") {
        const element=document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(node.id)}"] .react-flow__handle[data-handleid="${CSS.escape(handleId)}"]`);
        if (element?.classList.contains("resource-slot-anchor")) continue;
        const rail=element?.closest(".cc-rail");
        if(element && rail) {
          const bounds=element.getBoundingClientRect(), viewport=rail.getBoundingClientRect();
          if(bounds.bottom<=viewport.top || bounds.top>=viewport.bottom) continue;
        }
      }
      const connection = normalizeConnection(
        {
          source: origin.nodeId,
          sourceHandle: origin.handleId,
          target: node.id,
          targetHandle: handleId,
        },
        (id) => byId.get(id),
        topology,
      );
      if (!connection) continue;
      const handle = geometry.internals.handleBounds?.[
        side === "input" ? "target" : "source"
      ]?.find((handle) => handle.id === handleId);
      const x = at.x + (handle ? handle.x + handle.width / 2 : side === "input" ? 0 : w),
        y = at.y + (handle ? handle.y + handle.height / 2 : h / 2);
      const distance = Math.hypot(point.x - x, point.y - y);
      if (!closest || distance < closest.distance) closest = { connection, x, y, side, distance };
    }
  }
  return closest;
}

export function isPointOverCard(
  point: { x: number; y: number },
  nodes: BoardNode[],
  internal: (id: string) => InternalNode<BoardNode> | undefined,
) {
  return nodes.some((node) => {
    if (!isRoutingObstacle(node)) return false;
    const geometry = internal(node.id);
    if (!geometry) return false;
    const at = geometry.internals.positionAbsolute;
    return (
      point.x >= at.x &&
      point.x <= at.x + (geometry.measured?.width || 320) &&
      point.y >= at.y &&
      point.y <= at.y + (geometry.measured?.height || 200)
    );
  });
}
