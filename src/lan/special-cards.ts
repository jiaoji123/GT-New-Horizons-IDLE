import { emptyDrawerData } from "../factory/smeltery/drawer-deposit";
import { createBreedingField } from "../factory/agriculture/breeding/core";
import type { BoardNode } from "../factory/board/node-types";
import type { Stack } from "../inventory/model";
import type { PickedPowerSource } from "../factory/power/PowerPicker";
import { loadPowerPlacementChoices, powerPlacementData } from "../factory/power/placement";
import { RAILCRAFT_BOILER_ID } from "../factory/power/railcraft-structure";
import { defaultSource } from "../factory/energy/model";
import { createAE } from "../ae/storage/model";
import { emptyAssemblyGroup } from "../ae/crafting/assembler";
import { WATER_TANK_CHOICE } from "../factory/resource-cards/water/water-core";
import { MAIN_BOARD } from "../factory/packs/pack-core";
import { collectOil, createOil, selectOilFluid } from "../factory/resource-cards/oil/oil-core";
import { pumpDevice } from "../factory/resource-cards/oil/pumps";
import { dimensionLabels, type ResourceDimension } from "../factory/agriculture/dimension-resources";
import { dimensionDefinitions, DEFAULT_PLANT, hasPlantDefinition, plantDefinition } from "../factory/agriculture/definitions";
import { createPlant, harvestPlant, plantBufferEmpty, switchPlant } from "../factory/agriculture/plant-core";
import { harvestDevice } from "../factory/agriculture/harvest-devices";
import { hasVeinDefinition, veinDefinition } from "../factory/resource-cards/veins/definitions";
import { changeVeinOre, createVein, isVeinSetting, remainingTotal, toggleVeinPin } from "../factory/resource-cards/veins/vein-core";
import { miningDevice } from "../factory/resource-cards/veins/mining-devices";
import { tankLevel, tankUpgrade } from "../factory/containers/fluids/tank-upgrades";
import type { LanCommand } from "./protocol";

type Place = Extract<LanCommand, { type: "special-place" }>;
type Action = Extract<LanCommand, { type: "special-action" }>;

export async function loadPowerChoice(id: string | undefined, tier: string | undefined, request = fetch) {
  const sources = await loadPowerPlacementChoices(request);
  const source = sources.find((entry) => entry.id === id);
  if (!source) return;
  const variant = source.variants?.find((entry) => entry.tier === tier);
  if (source.variants?.length && !variant) return;
  return { ...source, itemId: variant?.itemId ?? source.itemId,
    resource: variant?.resource ?? source.resource, tier: variant?.tier ?? source.tier };
}

export function placeSpecial(command: Place, board: string, source?: PickedPowerSource): BoardNode | undefined {
  const base = { id: crypto.randomUUID(), position: { x: command.x, y: command.y },
    ...(board !== MAIN_BOARD ? { board } : {}) };
  switch (command.card) {
    case "empty-drawer":
      return { ...base, type: "buffer", data: emptyDrawerData("item") };
    case "vein":
      if (board === MAIN_BOARD && command.choice && hasVeinDefinition(command.choice))
        return { ...base, type: "vein", data: { title: veinDefinition(command.choice).label, vein: createVein(command.choice) } };
      break;
    case "oil":
      return { ...base, type: "oil", data: { title: "油田", oil: createOil() } };
    case "plant": {
      if (command.choice === "breeding") return { ...base, type: "plant", data: {
        title: "作物育种田", plant: createPlant(), breeding: createBreedingField(),
      } };
      const dimension = command.choice as ResourceDimension | undefined;
      if (dimension !== undefined && !Object.hasOwn(dimensionLabels, dimension)) return;
      const definition = dimension ? dimensionDefinitions(dimension)[0] : DEFAULT_PLANT;
      return { ...base, type: "plant", data: {
        title: dimension ? dimensionLabels[dimension] : definition.label, plant: createPlant(definition.id),
      } };
    }
    case "trash":
      return { ...base, type: "trash", data: { title: "垃圾桶", destroyed: 0, destroyedEu: 0, resources: {} } };
    case "ae":
      return { ...base, type: "ae", data: { title: "AE存储核心", ae: createAE() } };
    case "assembler":
      return { ...base, type: "assembler", data: { title: "分子装配室", assembler: { groups: [emptyAssemblyGroup()] } } };
    case "debug-power":
      return { ...base, type: "machine", data: { title: "DEBUG 电源", debugPower: defaultSource() } };
    case "non-recipe":
      if (!source || source.id === WATER_TANK_CHOICE || source.id === RAILCRAFT_BOILER_ID) break;
      return { ...base, type: "machine", data: powerPlacementData(source) };
  }
}

export function actOnSpecial(node: BoardNode, { action, choice }: Action, held: Stack | null): BoardNode | undefined {
  if (node.type === "vein") {
    const previous = node.data.vein;
    let vein = previous;
    const miner = vein.miner;
    if (vein.binding && action === "upgrade") return;
    if (action === "merge") vein = { ...vein, merged: !vein.merged };
    else if (action === "manualMode") vein = { ...vein, continuousMining: !vein.continuousMining };
    else if (action === "veinPin" && isVeinSetting(choice)) vein = toggleVeinPin(vein, choice);
    else if ((action === "disableOre" || action === "deleteOre") && choice) vein = changeVeinOre(vein, choice, action);
    else if (action === "expand") vein = { ...vein, expanded: !vein.expanded };
    else if (action === "toggle" && miner) vein = { ...vein, miner: { ...miner, enabled: miner.enabled === false } };
    else if (action === "output" && (choice === null || (choice && Object.hasOwn(vein.remaining, choice))))
      vein = { ...vein, outputId: choice };
    else if (action === "cover" && choice && Object.hasOwn(vein.remaining, choice)) vein = { ...vein, coverId: choice };
    else if (action === "upgrade" && held) {
      const upgrade = miningDevice(held.resource);
      const current = miningDevice(miner?.resource);
      if (!upgrade || !remainingTotal(vein) || (current && upgrade.tier <= current.tier)) return;
      vein = { ...vein, miner: { resource: held.resource, progress: 0, enabled: miner?.enabled ?? true } };
    } else return;
    return { ...node, data: { ...node.data, vein } };
  }
  if (node.type === "oil") {
    let oil = node.data.oil;
    const pump = oil.pump;
    if (action === "produce") oil = collectOil(oil).oil;
    else if (action === "output" && choice) oil = selectOilFluid(oil, choice);
    else if (action === "toggle" && pump) oil = { ...oil, pump: { ...pump, enabled: pump.enabled === false } };
    else if (action === "upgrade" && held) {
      if (oil.field) return;
      const upgrade = pumpDevice(held.resource);
      const current = pumpDevice(pump?.resource);
      if (!upgrade || (current && upgrade.tier <= current.tier)) return;
      oil = { ...oil, pump: { resource: held.resource, enabled: pump?.enabled ?? true } };
    } else return;
    return { ...node, data: { ...node.data, oil } };
  }
  if (node.type === "plant" && !node.data.breeding && !node.data.industrialFarm) {
    let plant = node.data.plant;
    const harvester = plant.harvester;
    if (action === "produce") plant = harvestPlant(plant, Math.random()).plant;
    else if (action === "crop" && choice && hasPlantDefinition(choice) && plantBufferEmpty(plant)) plant = switchPlant(plant, choice);
    else if (action === "output" && (choice === null || plantDefinition(plant.plantId).drops.some((drop) => drop.id === choice)))
      plant = { ...plant, outputId: choice ?? null };
    else if (action === "toggle" && harvester)
      plant = { ...plant, harvester: { ...harvester, enabled: harvester.enabled === false } };
    else if (action === "upgrade" && held) {
      const upgrade = harvestDevice(held.resource);
      const current = harvestDevice(harvester?.resource);
      if (!upgrade || (current && upgrade.tier <= current.tier)) return;
      plant = { ...plant, harvester: { resource: held.resource, progress: 0, enabled: harvester?.enabled ?? true } };
    } else return;
    const title = plant.plantId === node.data.plant.plantId || plantDefinition(plant.plantId).dimension ||
      node.data.title !== plantDefinition(node.data.plant.plantId).label ? node.data.title : plantDefinition(plant.plantId).label;
    return { ...node, data: { ...node.data, plant, title } };
  }
  if (node.type === "tank" && action === "upgrade" && held) {
    const upgrade = tankUpgrade(held.resource);
    if (upgrade && upgrade.level > tankLevel(node.data.upgrade?.resource))
      return { ...node, data: { ...node.data, upgrade: { resource: held.resource } } };
  }
  if (node.type === "ae" && action === "toggle")
    return { ...node, data: { ...node.data, ae: { ...node.data.ae, enabled: !node.data.ae.enabled } } };
}
