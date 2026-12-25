import { LASER_TUNNEL, laserDynamo, laserReceiver } from "../power/laser-tunnel";
import { DRAWER_MANAGER_ITEM } from "./drawer-manager";
import { validWireFilter, type WireFilter } from "./wire-filter";
import { STEAM_INPUT, STEAM_RESOURCE, isSteamBufferSlot, isSteamConsumer, steamPortRecipe } from "../machines/steam-buffer";
import { energyPortMembers, installedEnergyPorts, installedMaterialPorts, MATERIAL_HATCH_PORT_PREFIX, ownsMaterialInput, type HatchTopology } from "../machines/construction/hatch-topology";
import { recipeVirtualCircuit, suppliesVirtualCircuit } from "../machines/virtual-circuit";
import { autoOutputKind } from "../machines/automatic-drawers";
import { automaticInputKind, automaticPort } from "../machines/automatic";
import { chestById } from "../containers/chests/chests";
import { isPartBuilder } from "../../recipes/tinkers/tinkers-stations";
import { tankPorts, tankPortRecipe } from "../machines/rc-tank/model";
import { fuels, meltingRecipe, smelteryKind } from "../smeltery/model";
import { CASTING_INPUT, CASTING_ITEM_INPUT, drawerResourceKey, isSmelteryDrain, isSmelteryDrawerKey, FUEL_INPUT, MELTING_INPUT, readSmelteryPort } from "../smeltery/ports";
import { isSteamTurbine, sourceFlows, STEAM_TURBINE_STEAM_ALIAS } from "../power/source-buffers";
import { CROP_FIELD_LINK, CROP_FIELD_SOURCE, CROP_FIELD_TARGET, CROP_MANAGER_ENERGY_BUFFER, CROP_SUPPLY_RESOURCES, cropSupply, isCropFieldWire } from "../agriculture/breeding/crop-manager";
import { FARM_SEED_PORT, FARM_SUBSOIL_PORT, farmFluid, farmItemPort } from "../agriculture/breeding/industrial-farm";
import { industrialSeed } from "../agriculture/breeding/core";
import { cropProduct } from "../agriculture/breeding/harvest";
import { MAX_ITEM_RATE, MAX_FLUID_RATE, MAX_WIRE_POWER, validWirePower, validWireDevice, type WirePowerLimit } from "./transport-devices";
import type { Stack } from "../../inventory/model";
import { LINK_ADD } from "../links/model";
import { machineSection } from "../machines/shared-recipes";
import { AUTO_FURNACE_INPUT, automaticFurnacePort, FURNACE_OUTPUT, furnaceOutputPort } from "../machines/furnace/furnace-auto";
import { packPowerSide } from "../packs/factory-energy";
import {
  isFurnace,
  FURNACE_FUEL_SLOT,
  FURNACE_FUEL_RESOURCE,
  fuelPortResource,
  fuelSeconds,
} from "../machines/furnace/furnace-fuels";
import { trashAccepts } from "../containers/trash/model";
import { isLaunchPad } from "../machines/rocket-launch";
import { ENERGY_SLOT, energyResource } from "../energy/model";
import { generatorResource, generatorSlotKey } from "../power/generator";
import { boilerFlowFor } from "../power/boiler";
import type { Connection, Edge } from "@xyflow/react";
import {
  hasPowerInput,
  hasPowerOutput,
  powerDeviceKind,
  defaultPowerDevice,
  fuelDefinition,
  generatorFuelHandle,
  generatorReturnHandle,
  sourceOutputEnergy,
} from "../energy/power-devices";
import type { BoardMembership, BoardNode } from "../board/node-types";
import { CAULDRON_ITEM } from "../containers/cauldron/cauldron";
import { isCraftingStation, machinePortByKey, machinePorts, machineSlotKey } from "../machines/machine-recipes";
import { selectedVeinOre, VEIN_MERGED_OUTPUT } from "../resource-cards/veins/vein-core";
import { hasOilFluid } from "../resource-cards/oil/oil-core";
import { WATER_ID } from "../resource-cards/water/water-core";
import type { ResourceAmount } from "../../recipes/types";
export type RateUnit = "/t" | "/s" | "/min" | "/hr";
export const rateFactors: Record<RateUnit, number> = {
  "/t": 20,
  "/s": 1,
  "/min": 1 / 60,
  "/hr": 1 / 3600,
};
export type Wire = Edge<
  {
    rate: number;
    materialRateLimit?: number | null;
    filter?: WireFilter;
    transport?: Stack;
    powerLimit?: WirePowerLimit;
    awaitingDevice?: boolean;
    paused?: boolean;
    hidden?: boolean;
    unit: RateUnit;
    sourceRecipe: string;
    targetRecipe: string;
    waypoints?: { x: number; y: number }[];
  },
  "resource"
> & BoardMembership;
export const portId = (side: "input" | "output", key: string) =>
  `${side === "input" ? "i" : "o"}:${encodeURIComponent(key)}`;
/** A trash card's single input: it takes any material or power, so its port cannot name a resource. */
export const TRASH_WILDCARD = "__trash__";
export const TRASH_INPUT = portId("input", TRASH_WILDCARD);
export const wireRateLimit = (wire: Pick<Wire, "sourceHandle" | "targetHandle">, kind?: string) =>
  kind === "power" || wire.sourceHandle === portId("output", ENERGY_SLOT)
    ? MAX_WIRE_POWER * 20
    : kind === "item" ? MAX_ITEM_RATE : MAX_FLUID_RATE;
export const CHEST_PORT = "special:chest-items";
export const PATTERN_CHEST_PORT = portId("output", "special:pattern-chest");
export const PART_BUILDER_PORT = portId("input", "special:part-builder");
export const isPatternChestWire = (wire: Pick<Wire, "targetHandle">) => wire.targetHandle === PART_BUILDER_PORT;
export const CRAFTING_STATION_PORT = portId("input", "special:crafting-station");
export const isCraftingStationWire = (wire: Pick<Wire, "targetHandle">) =>
  wire.targetHandle === CRAFTING_STATION_PORT;
export const isAccessWire = (wire: Pick<Wire, "targetHandle">) => isCraftingStationWire(wire) || isPatternChestWire(wire);
export function wireMaterialKind(wire: Pick<Wire, "source" | "sourceHandle" | "target" | "targetHandle">,
  getNode: (id: string) => BoardNode | undefined) {
  if (isCropFieldWire(wire) || isAccessWire(wire)) return;
  const kind = isSmelteryDrain(wire.sourceHandle) ? "fluid" :
    readPort(getNode(wire.source), wire.sourceHandle)?.resource.kind ??
    readPort(getNode(wire.target), wire.targetHandle)?.resource.kind;
  return kind === "item" || kind === "fluid" ? kind : undefined;
}

export const isDynamicOutput = (port: ResourcePort) =>
  port.recipe.startsWith("furnace-output:") || port.resource.id === CHEST_PORT;
const canLink = (input: ResourcePort, output: ResourcePort) => {
  if (input.key.startsWith(MATERIAL_HATCH_PORT_PREFIX) || output.key.startsWith(MATERIAL_HATCH_PORT_PREFIX))
    return input.resource.kind === output.resource.kind;
  if (input.recipe.startsWith("rc-tank:") || output.recipe.startsWith("rc-tank:")) return input.resource.kind === output.resource.kind;
  if (input.unassignedDrawer || output.unassignedDrawer) return input.resource.kind === output.resource.kind;
  if (autoOutputKind(output.key)) return input.resource.kind === output.resource.kind;
  if (isSmelteryDrawerKey(output.resource.id))
    return input.recipe.startsWith("smeltery:") && input.resource.id === output.resource.id &&
      input.resource.kind === output.resource.kind;
  return isDynamicOutput(output) ? input.resource.kind === "item" : matches(input.resource, output.resource);
};
const blocksSelfLink = (node: BoardNode | undefined, handle: string | null | undefined) =>
  (node?.type === "machine" && (!!node.data.rcTank || !!node.data.automatic || !!smelteryKind(node.data.machineItemId))) || node?.type === "buffer" || node?.type === "tank" || node?.type === "chest" ||
  (node?.type === "plant" && !!node.data.industrialFarm) || handle === portId("output", ENERGY_SLOT);

export interface ResourcePort {
  key: string;
  unassignedDrawer?: boolean;
  side: "inputs" | "outputs";
  resource: ResourceAmount;
  recipe: string;
}
export function readPort(
  node: BoardNode | undefined,
  handle: string | null | undefined,
): ResourcePort | undefined {
  if (!node || !handle || !/^[io]:/.test(handle) ||
    (node.type === "machine" && node.data.machineItemId === CAULDRON_ITEM) ||
    (node.type === "machine" && node.data.pendingConstruction && !node.data.machineRecipe)) return;
  let key: string;
  try {
    key = decodeURIComponent(handle.slice(2));
  } catch {
    return;
  }
  const side = handle[0] === "o" ? "outputs" : "inputs";
  if ((handle === PATTERN_CHEST_PORT && node.type === "chest" && chestById(node.data.chestId).patternOnly) ||
    (handle === PART_BUILDER_PORT && node.type === "machine" && isPartBuilder(node.data.machineItemId)))
    return { key, side, resource: { id: "special:pattern-chest", kind: "item", amount: 1, recipeCount: 0 },
      recipe: "pattern-chest:" + node.id };
  if (node.type === "machine" && node.data.machineItemId === DRAWER_MANAGER_ITEM && handle === portId("output", CHEST_PORT))
    return { key, side, resource: { id: CHEST_PORT, kind: "item", amount: 1, recipeCount: 0 }, recipe: "drawer-manager:" + node.id };
  if (handle === CRAFTING_STATION_PORT && node.type === "machine" && isCraftingStation(node.data.machineItemId))
    return { key, side, resource: { id: key, kind: "item", amount: 1, recipeCount: 0 },
      recipe: `crafting-station:${node.id}` };
  if (node.type === "machine" && key === STEAM_INPUT) {
    if (side !== "inputs" || !isSteamConsumer(node.data.machineItemId) || node.data.pendingConstruction ||
        node.data.awaitingDevice || node.data.aePatterns?.mode === "ae") return;
    return { key, side, resource: STEAM_RESOURCE, recipe: steamPortRecipe(node.id) };
  }
  if (node.type === "machine" && node.data.rcTank) {
    const tank = node.data.rcTank;
    if (!tankPorts(tank, side).includes(key)) return;
    return { key, side, resource: { ...(tank.resource ?? { kind: "fluid", id: "special:rc-tank-fluid", recipeCount: 0 }), amount: 1 }, recipe: tankPortRecipe(node,side), unassignedDrawer: !tank.count };
  }
  if (node.type === "machine" && smelteryKind(node.data.machineItemId)) return readSmelteryPort(node, key, side);
  if (node.type === "machine" && isLaunchPad(node.data.machineItemId) && key !== ENERGY_SLOT) {
    const flow = sourceFlows(node.data)?.inputs[0];
    if (side !== "inputs" || !flow || key !== generatorSlotKey(flow.resource)) return;
    return { key, side, resource: { ...generatorResource(flow), amount: 1 }, recipe: `rocket-fuel:${node.id}:${key}` };
  }
  if (node.type === "machine" && node.data.nonRecipe) {
    const model = sourceFlows(node.data);
    if (model) {
      if (key === ENERGY_SLOT && ((side === "outputs" && model.eut > 0 && sourceOutputEnergy(node.data).amps !== 0) ||
          (side === "inputs" && model.eut < 0 && model.outputs.length > 0)))
        return { key, side, resource: energyResource, recipe: side === "outputs" && laserDynamo(node) ? LASER_TUNNEL + node.id : `energy:${node.id}` };
      const flow = model[side].find((entry) => generatorSlotKey(entry.resource) === key);
      if (flow) {
        const resource = { ...generatorResource(flow), amount: 1 };
        const ordinarySteam = side === "inputs" && flow.resource.id === "steam" && isSteamTurbine(node.data);
        return { key, side, resource: ordinarySteam
          ? { ...resource, alternatives: [{ ...resource, id: STEAM_TURBINE_STEAM_ALIAS }] } : resource, recipe: `${boilerFlowFor(node.data.nonRecipe.sourceId, node.data.boilerFuel) ? "boiler" : "generator"}:${node.id}:${key}` };
      }
      return;
    }
  }
  if (node.type === "machine" && key.startsWith(MATERIAL_HATCH_PORT_PREFIX)) {
    if (node.data.aePatterns?.mode === "ae" || node.data.pendingConstruction) return;
    const port = installedMaterialPorts(node.data.machineItemId, node.data.spatialBuild, node.id, node.data.aePatterns?.copies).find((entry) => entry.key === key);
    if (!port || (port.kind.endsWith("Input") ? "inputs" : "outputs") !== side) return;
    return { key, side, recipe: `material-hatch:${key}`, resource: {
      id: key, kind: port.kind.startsWith("item") ? "item" : "fluid", amount: 1, recipeCount: 0,
    } };
  }
  const energyPorts = node.type === "machine" ? energyPortMembers(key) : undefined;
  if (node.type === "machine" && energyPorts) {
    const installed = installedEnergyPorts(node.data.machineItemId, node.data.spatialBuild, node.id, node.data.aePatterns?.copies);
    if (side !== "inputs" || node.data.debugPower || !hasPowerInput(node.data.machineItemId) ||
        !energyPorts.every((member) => installed.some((port) => port.key === member))) return;
    return { key, side, resource: energyResource, recipe: `energy:${node.id}` };
  }
  if (node.type === "machine" && key === ENERGY_SLOT) {
    if (
      (node.data.debugPower && side === "outputs") ||
      (hasPowerOutput(node.data.machineItemId) && side === "outputs") ||
      (!node.data.debugPower && hasPowerInput(node.data.machineItemId) && side === "inputs")
    )
      return { key, side, resource: energyResource, recipe: `energy:${node.id}` };
    return;
  }
  if (node.type === "machine" && powerDeviceKind(node.data.machineItemId) === "generator") {
    const state = node.data.powerDevice ?? defaultPowerDevice(node.data.machineItemId!);
    const fuel = fuelDefinition(state.fuelId)!;
    if (key === generatorFuelHandle && side === "inputs")
      return {
        key,
        side,
        resource: {
          id: fuel.inputId,
          kind: "item",
          displayName: fuel.inputName,
          amount: 1,
          recipeCount: 0,
        },
        recipe: `generator-fuel:${node.id}:${state.fuelId}`,
      };
    if (key === generatorReturnHandle && side === "outputs")
      return {
        key,
        side,
        resource: {
          id: fuel.outputId,
          kind: "item",
          displayName: fuel.outputName,
          amount: 1,
          recipeCount: 0,
        },
        recipe: `generator-return:${node.id}:${state.fuelId}`,
      };
    return;
  }
  if (node.type === "power" && key === ENERGY_SLOT)
    return { key, side, resource: energyResource, recipe: `power:${node.id}` };
  if (node.type === "factoryLink") {
    const slot = (side === "inputs" ? node.data.inputs : node.data.outputs)[key];
    if (slot) return { key, side, resource: { ...slot.resource, amount: 1 }, recipe: "factory-link:" + node.id + ":" + key };
    return;
  }
  if (node.type === "buffer") {
    if (key !== drawerResourceKey(node.data)) return;
    return {
      key,
      unassignedDrawer: isSmelteryDrawerKey(node.data.resource.id),
      side,
      resource: { ...node.data.resource, amount: 1 },
      recipe: `buffer:${node.data.resource.kind}:${key}`,
    };
  }
  if (node.type === "vein") {
    const vein = node.data.vein;
    const merged = key === VEIN_MERGED_OUTPUT || vein.merged;
    if (side !== "outputs" || (key !== VEIN_MERGED_OUTPUT &&
      (!Object.hasOwn(vein.buffer, key) || (!merged && selectedVeinOre(vein) && vein.outputId !== key)))) return;
    return {
      key,
      side,
      resource: { id: merged ? CHEST_PORT : key, kind: "item", amount: 1, recipeCount: 0 } as ResourceAmount,
      recipe: `vein:${node.data.vein.definitionId}`,
    };
  }
  if (node.type === "plant") {
    if (node.data.industrialFarm) {
      const farm = node.data.industrialFarm;
      if (!farm.built) return;
      if (side === "inputs" && (key === ENERGY_SLOT || key === CROP_MANAGER_ENERGY_BUFFER))
        return { key, side, resource: energyResource, recipe: `energy:${node.id}` };
      const fluid = side === "inputs" ? farmFluid(farm, key) : undefined;
      if (fluid) return { key, side, resource: fluid, recipe: "industrial-farm" };
      if (side === "inputs" && farmItemPort(key))
        return { key, side, resource: { id: key, kind: "item", amount: 1, recipeCount: 0,
          displayName: key === FARM_SEED_PORT ? "种子" : "底土" }, recipe: "industrial-farm" };
      const item = side === "outputs" && Object.hasOwn(farm.outputs, key) ? cropProduct(key) : undefined;
      return item ? { key, side, resource: { ...item, amount: 1 }, recipe: "industrial-farm" } : undefined;
    }
    if (key === CROP_FIELD_LINK && ((node.data.breeding && side === "inputs") || (node.data.cropManager && side === "outputs")))
      return { key, side, resource: { id: key, kind: "item", displayName: "育种田连接", amount: 1, recipeCount: 0 }, recipe: key };
    if (node.data.cropManager) {
      if ((key === ENERGY_SLOT || key === CROP_MANAGER_ENERGY_BUFFER) && side === "inputs")
        return { key, side, resource: energyResource, recipe: `energy:${node.id}` };
      if ((key === "water" || key === "fertilizer") && side === "inputs" && cropSupply(node.data.cropManager, key).enabled)
        return { key, side, resource: CROP_SUPPLY_RESOURCES[key], recipe: "crop-manager-supply" };
      const item = side === "outputs" && Object.hasOwn(node.data.cropManager.outputs, key) ? cropProduct(key) : undefined;
      return item ? { key, side, resource: { ...item, amount: 1 }, recipe: "crop-manager" } : undefined;
    }
    if (node.data.breeding) return;
    if (
      side !== "outputs" ||
      (node.data.plant.outputId && node.data.plant.outputId !== key) ||
      !Object.hasOwn(node.data.plant.buffer, key)
    )
      return;
    return {
      key,
      side,
      resource: { id: key, kind: "item", amount: 1, recipeCount: 0 } as ResourceAmount,
      recipe: `plant:${node.data.plant.plantId}`,
    };
  }
  if (node.type === "tank") {
    if (key !== drawerResourceKey(node.data)) return;
    return {
      key,
      unassignedDrawer: isSmelteryDrawerKey(node.data.resource.id),
      side,
      resource: { ...node.data.resource, amount: 1 },
      recipe: `tank:${node.data.resource.kind}:${key}`,
    };
  }
  if (node.type === "oil") {
    if (side !== "outputs" || !hasOilFluid(node.data.oil, key)) return;
    return {
      key,
      side,
      resource: { id: key, kind: "fluid", amount: 1, recipeCount: 0 } as ResourceAmount,
      recipe: `oil:${node.id}`,
    };
  }
  if (node.type === "water") {
    if (side !== "outputs" || key !== WATER_ID) return;
    return {
      key,
      side,
      resource: { id: WATER_ID, kind: "fluid", amount: 1, recipeCount: 0 } as ResourceAmount,
      recipe: `water:${node.id}`,
    };
  }
  if (node.type === "chest" && key === CHEST_PORT && !chestById(node.data.chestId).patternOnly)
    return { key, side, resource: { id: CHEST_PORT, kind: "item", amount: 1, recipeCount: 0 },
      recipe: `chest:${node.id}` };
  if (node.type === "trash") {
    // A trash card has one wildcard input; what it carries is read from the wire's source, so a wire drawn to it
    // exists the moment it is made rather than waiting for a per-resource handle.
    if (side !== "inputs") return;
    return {
      key,
      side,
      resource: { id: TRASH_WILDCARD, kind: node.data.kind ?? "item", amount: 1, recipeCount: 0 } as ResourceAmount,
      recipe: `trash:${node.id}`,
    };
  }
  if (node.type === "pack") {
    const pack = node.data.pack;
    if (key === ENERGY_SLOT) {
      // A pack needs power while its machines draw more than its generators make, and offers power when it makes more.
      const port = packPowerSide(pack);
      if (!port) return;
      const powerSide = port === "input" ? "inputs" : "outputs";
      if (side !== powerSide) return;
      return { key, side, resource: energyResource, recipe: `pack-energy:${node.id}` };
    }
    const wanted = side === "inputs" ? "input" : "output";
    const flow = pack.flows.find(
      (item) => item.resourceId === key && item.direction === wanted,
    );
    if (!flow) return;
    return {
      key,
      side,
      resource: { id: flow.resourceId, kind: flow.resourceKind, amount: 1, recipeCount: 0 } as ResourceAmount,
      recipe: `pack:${node.id}`,
    };
  }
  if (side === "inputs" && key === FURNACE_FUEL_SLOT && isFurnace(node.data.machineItemId))
    return { key, side, resource: fuelPortResource(node.data.furnace?.fuelId), recipe: `furnace-fuel:${node.id}` };
  if (node.type !== "machine" || node.data.aePatterns?.mode === "ae") return;
  if (node.data.automatic) {
    const resource = automaticPort(node.data.automatic, side, key);
    return resource ? { key, side, resource, recipe: `machine-auto:${node.id}` } : undefined;
  }
  const runtime = node.data.machineRecipe;
  if (side === "inputs" && key === AUTO_FURNACE_INPUT && isFurnace(node.data.machineItemId)) {
    const resource = !node.data.furnace?.autoRecipe && runtime
      ? machinePorts(runtime.recipe.inputs)[0] : undefined;
    return { key: resource ? machineSlotKey(resource) : key, side,
      resource: resource ?? automaticFurnacePort, recipe: `furnace-auto:${node.id}` };
  }
  if (side === "outputs" && key === FURNACE_OUTPUT && isFurnace(node.data.machineItemId)) {
    const resource = runtime && machinePorts(runtime.recipe.outputs)[0];
    return { key: resource ? machineSlotKey(resource) : key, side,
      resource: resource ?? furnaceOutputPort, recipe: `furnace-output:${node.id}` };
  }
  const section = machineSection(node.data, key);
  if (!section.state) return;
  const resource = machinePortByKey(section.state.recipe[side], section.key);
  if (!resource || resource.kind === "power" || (side === "inputs" && isSteamBufferSlot(section.state.recipe, resource))) return;
  if (side === "inputs" && suppliesVirtualCircuit(
    recipeVirtualCircuit(node.data.machineItemId ?? "", section.state.recipe, section.state.virtualCircuit ?? node.data.virtualCircuit), resource,
  )) return;
  return { key, side, resource, recipe: section.state.recipe.id };
}
export function matches(input: ResourceAmount, output: ResourceAmount, depth = 0): boolean {
  const autoKind = automaticInputKind(input.id);
  if (autoKind) return output.kind === autoKind;
  if (input.id === MELTING_INPUT) return output.kind === "item" && !!meltingRecipe(output.id);
  if (input.id === FUEL_INPUT) return output.kind === "fluid" && fuels.has(output.id);
  if (input.id === CASTING_INPUT) return output.kind === "fluid";
  if (input.id === CASTING_ITEM_INPUT) return output.kind === "item";
  if (input.id === FARM_SEED_PORT) return !!industrialSeed({ resource: output, count: 1 });
  if (input.id === FARM_SUBSOIL_PORT) return output.kind === "item";
  if (input.id === AUTO_FURNACE_INPUT || input.id === CHEST_PORT) return output.kind === "item";
  if (input.id === FURNACE_FUEL_RESOURCE) return fuelSeconds(output) > 0;
  return (
    (input.kind === output.kind && input.id === output.id) ||
    (depth < 2 && !!input.alternatives?.some((face) => matches(face, output, depth + 1)))
  );
}
export function normalizeConnection(
  connection: Connection,
  getNode: (id: string) => BoardNode | undefined,
  topology?: HatchTopology,
): Connection | null {
  let { source, target, sourceHandle, targetHandle } = connection;
  if (sourceHandle?.startsWith("i:"))
    [source, target, sourceHandle, targetHandle] = [target, source, targetHandle, sourceHandle];
  if ([sourceHandle, targetHandle].some((handle) => handle === PATTERN_CHEST_PORT || handle === PART_BUILDER_PORT)) {
    const chest = getNode(source), station = getNode(target);
    return sourceHandle === PATTERN_CHEST_PORT && targetHandle === PART_BUILDER_PORT &&
      chest?.type === "chest" && chestById(chest.data.chestId).patternOnly &&
      station?.type === "machine" && !station.data.pendingConstruction && isPartBuilder(station.data.machineItemId) &&
      (chest.board ?? "main") === (station.board ?? "main") ? { source, target, sourceHandle, targetHandle } : null;
  }
  if (sourceHandle === CRAFTING_STATION_PORT || targetHandle === CRAFTING_STATION_PORT) {
    const chest = getNode(source), station = getNode(target);
    return targetHandle === CRAFTING_STATION_PORT &&
      ((chest?.type === "chest" && sourceHandle === portId("output", CHEST_PORT) && !chestById(chest.data.chestId).patternOnly) ||
       (chest?.type === "buffer" && !!sourceHandle?.startsWith("o:") && !!readPort(chest, sourceHandle)) ||
       (chest?.type === "machine" && chest.data.machineItemId === DRAWER_MANAGER_ITEM && sourceHandle === portId("output", CHEST_PORT))) &&
      station?.type === "machine" && isCraftingStation(station.data.machineItemId) &&
      (chest.board ?? "main") === (station.board ?? "main") ? { source, target, sourceHandle, targetHandle } : null;
  }
  if (sourceHandle === CROP_FIELD_SOURCE || targetHandle === CROP_FIELD_TARGET) {
    const owner = getNode(source), field = getNode(target);
    return sourceHandle === CROP_FIELD_SOURCE && targetHandle === CROP_FIELD_TARGET &&
      owner?.type === "plant" && !!owner.data.cropManager && field?.type === "plant" && !!field.data.breeding &&
      owner.board === field.board ? { source, target, sourceHandle, targetHandle } : null;
  }
  if (getNode(source)?.type === "machine" && readPort(getNode(source), sourceHandle)?.recipe.startsWith("drawer-manager:")) return null;
  if (source === target && blocksSelfLink(getNode(source), sourceHandle))
    return null;
  const sourceNode = getNode(source);
  if (sourceNode?.type === "machine" && isFurnace(sourceNode.data.machineItemId)) {
    const first = machinePorts(sourceNode.data.machineRecipe?.recipe.outputs ?? [])[0];
    if (first && sourceHandle === portId("output", machineSlotKey(first)))
      sourceHandle = portId("output", FURNACE_OUTPUT);
  }
  const from = readPort(sourceNode, sourceHandle);
  // Trash drawers use one wildcard input for their resource kind.
  const trash = getNode(target);
  if (trash?.type === "trash") {
    if (!from || from.side !== "outputs" || from.recipe.startsWith(LASER_TUNNEL)) return null;
    if (!trashAccepts(trash.data, from.resource.kind)) return null;
    return { source, target, sourceHandle, targetHandle: TRASH_INPUT };
  }
  const targetNode = getNode(target);
  if (targetNode?.type === "machine" && isFurnace(targetNode.data.machineItemId)) {
    const first = machinePorts(targetNode.data.machineRecipe?.recipe.inputs ?? [])[0];
    if (first && targetHandle === portId("input", machineSlotKey(first)))
      targetHandle = portId("input", AUTO_FURNACE_INPUT);
  }
  if (targetNode?.type === "factoryLink" && targetHandle === portId("input", LINK_ADD) &&
    from?.side === "outputs" && ["item", "fluid"].includes(from.resource.kind) && ![CHEST_PORT, FURNACE_OUTPUT, "special:rc-tank-fluid"].includes(from.resource.id))
    return { source, target, sourceHandle, targetHandle };
  const to = readPort(targetNode, targetHandle);
  if (from?.resource.kind === "power" && to?.resource.kind === "power" &&
      !laserCompatible(sourceNode, from.recipe, targetNode, to.key)) return null;
  if (
    !from ||
    !to ||
    from.side !== "outputs" ||
    to.side !== "inputs" ||
    (topology && !ownsMaterialInput(topology, target, to.resource.kind)) ||
    !canLink(to, from)
  )
    return null;
  return { source, target, sourceHandle, targetHandle };
}
export function validWire(value: Wire) {
  return (
    typeof value.id === "string" &&
    typeof value.source === "string" &&
    typeof value.target === "string" &&
    typeof value.sourceHandle === "string" &&
    typeof value.targetHandle === "string" &&
    value.type === "resource" &&
    !!value.data &&
    Number.isFinite(value.data.rate) &&
    value.data.rate >= 0 &&
    value.data.rate <= wireRateLimit(value) &&
    (value.data.materialRateLimit == null || (Number.isFinite(value.data.materialRateLimit) &&
      value.data.materialRateLimit >= 0 && value.data.materialRateLimit <= wireRateLimit(value))) &&
    (value.data.filter === undefined || validWireFilter(value.data.filter)) &&
    Object.hasOwn(rateFactors, value.data.unit) &&
    (value.data.powerLimit === undefined || validWirePower(value.data.powerLimit)) &&
    (value.data.transport === undefined || validWireDevice(value.data.transport)) &&
    (value.data.hidden === undefined || typeof value.data.hidden === "boolean") &&
    (value.data.paused === undefined || typeof value.data.paused === "boolean") &&
    typeof value.data.sourceRecipe === "string" &&
    typeof value.data.targetRecipe === "string" &&
    (value.data.waypoints === undefined ||
      (Array.isArray(value.data.waypoints) &&
        value.data.waypoints.length <= 100 &&
        value.data.waypoints.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))))
  );
}
function laserCompatible(source: BoardNode | undefined, recipe: string, target: BoardNode | undefined, key: string) {
  const emitter = recipe.startsWith(LASER_TUNNEL) ? laserDynamo(source) : undefined;
  const receiver = laserReceiver(target, key);
  if (emitter) return emitter.tier === receiver?.hatch.tier;
  return !receiver;
}

export function wireStillFits(wire: Wire, getNode: (id: string) => BoardNode | undefined, resolvePort = readPort) {
  if (wire.sourceHandle === CROP_FIELD_SOURCE || wire.targetHandle === CROP_FIELD_TARGET)
    return wire.data?.sourceRecipe === CROP_FIELD_LINK && wire.data.targetRecipe === CROP_FIELD_LINK &&
      !!normalizeConnection({ ...wire, sourceHandle: wire.sourceHandle ?? null, targetHandle: wire.targetHandle ?? null }, getNode);
  if ((isPatternChestWire(wire) || wire.sourceHandle === PATTERN_CHEST_PORT) &&
    (wire.sourceHandle !== PATTERN_CHEST_PORT || wire.targetHandle !== PART_BUILDER_PORT)) return false;
  if (isAccessWire(wire) &&
    !normalizeConnection({ ...wire, sourceHandle: wire.sourceHandle ?? null, targetHandle: wire.targetHandle ?? null }, getNode))
    return false;
  if (wire.source === wire.target && blocksSelfLink(getNode(wire.source), wire.sourceHandle))
    return false;
  const sourceNode = getNode(wire.source);
  const drainHandle = wire.sourceHandle && isSmelteryDrain(wire.sourceHandle) ? wire.sourceHandle : undefined;
  const from = drainHandle && sourceNode?.type === "machine"
      ? readSmelteryPort(sourceNode, drainHandle.slice(2), "outputs", true)
      : resolvePort(sourceNode, wire.sourceHandle),
    targetNode = getNode(wire.target),
    to = resolvePort(targetNode, wire.targetHandle);
  // A trash card has one wildcard input: its wire is valid when what it carries is material or power.
  if (targetNode?.type === "trash")
    return (
      !!from && !from.recipe.startsWith(LASER_TUNNEL) &&
      from.side === "outputs" && trashAccepts(targetNode.data, from.resource.kind) &&
      from.recipe === wire.data?.sourceRecipe &&
      wire.data?.targetRecipe === `trash:${wire.target}`
    );
  return (
    !!from &&
    !!to &&
    (from.resource.kind !== "power" || to.resource.kind !== "power" || laserCompatible(sourceNode, from.recipe, targetNode, to.key)) &&
    from.recipe === wire.data?.sourceRecipe &&
    to.recipe === wire.data?.targetRecipe &&
    from.side === "outputs" &&
    to.side === "inputs" &&
    (to.recipe.startsWith("furnace-auto:") ? from.resource.kind === "item" :
      isAccessWire(wire) || canLink(to, from) ||
      // A drain stays plumbed when the tank empties or its bottom fluid changes. Transport checks the fluid.
      (!!drainHandle && from.resource.kind === "fluid" && to.resource.kind === "fluid") ||
      // Preserve the drawer's original wire while the smeltery checks material compatibility on transfer.
      (isSmelteryDrawerKey(from.key) && from.key === to.key &&
        to.recipe.startsWith("smeltery:") && to.resource.kind === from.resource.kind))
  );
}
