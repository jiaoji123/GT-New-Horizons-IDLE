import { buildNetherPortal } from "../nether-portal";
import { newSmeltery, smelteryChoices, smelteryKind, smelteryLayout } from "../../smeltery/model";
import { railcraftFirebox, railcraftLayout } from "../../power/railcraft-structure";
import { activateImportedStack } from "../imported-stack";
import { EBF_ITEM } from "../../energy/model";
import type { BoardNode } from "../../board/node-types";
import type { Inventory } from "../../../inventory/model";
import type { IndexedResource } from "../../../items/types";
import { orderUses } from "../../../ae/crafting/assembler";
import { isBlastCoil } from "../../energy/blast-heat";
import { energyHatchTier, productionEnergy } from "../../energy/production-power";
import { createWater, WATER_TANK_WALL_ITEM } from "../../resource-cards/water/water-core";
import { constructionParts, quantityParts, validQuantities, hasSteamStructureTier, steamStructureTier, steamStructureChoices, steamTierPart, installedVariant, replaceConstructionPart, resolveConstructionPart, submitConstruction } from "./construction";
import { addMachinePayment } from "../machine-payments";
import { farmPower, farmStructureCapacityError } from "../../agriculture/breeding/industrial-farm";
import { activateSpatialFarm, asSpatialMachine, applySpatialAction, supportsSpatialBuild, sharedInstalledPart, structureCells } from "./spatial";
import type { MachineNode } from "../MachineCard";

export function buildMachine(node: MachineNode, inventory: Inventory, choices: Record<string, string>, debug = false) {
  if (node.data.netherPortal) return buildNetherPortal(node, inventory);
  if (node.data.spatialBuild) return "请在三维搭建窗口提交结构";
  const progress = node.data.pendingConstruction;
  // A direct checklist/LAN submission must not bypass positional and structural rules.
  if(progress && supportsSpatialBuild(node.data.machineItemId) && (node.data.importedCopies??1)===1){
    const result=applySpatialAction(node,[],inventory,{kind:"fill",choices},debug);
    if(typeof result==="string") return result;
    const built=result.nodes.find(entry=>entry.id===node.id);
    if(!built || (built.type!=="machine" && built.type!=="plant")) return "未能提交结构";
    return {node:built,inventory:result.inventory,complete:built.type === "plant" || !built.data.pendingConstruction};
  }
  const info = node.data.nonRecipe;
  const firebox = info && railcraftFirebox(node.data.machineItemId);
  const layout = firebox && railcraftLayout(progress === true
    ? { size: choices.size, pressure: choices.pressure } : info?.settings);
  const settings = layout && firebox
    ? { ...info?.settings, size: layout.size.key, pressure: layout.pressure.key, firebox,
      fuel: firebox === "liquid" ? "Creosote Oil" : "Coal" }
    : undefined;
  const smeltery = smelteryKind(node.data.machineItemId) === "furnace"
    ? node.data.smeltery ?? newSmeltery(smelteryLayout(choices)) : undefined;
  const requested=Object.fromEntries(Object.entries(choices).filter(([key])=>key.startsWith("quantity:")).map(([key,value])=>[key.slice(9),Number(value)]));
  const quantities=node.data.constructionQuantities ?? (Object.keys(requested).length?requested:undefined);
  if(progress!==true && !node.data.constructionQuantities && quantities) return "已提交材料，不能调整仓室数量";
  if(quantities&&!validQuantities(node.data.machineItemId,quantities,node.data.importedCopies)) return "仓室数量不符合搭建规则";
  const requirements = quantityParts(node.data.machineItemId, node.data.importedCopies,
    smeltery ? smelteryChoices(smeltery.layout) : settings, quantities);
  if (!progress || !requirements) return "这张卡片无法提交搭建";
  if(hasSteamStructureTier(node.data.machineItemId)) {
    const installedTier=steamStructureTier(node.data.machineItemId,progress);
    const requestedTier=choices.structureTier===undefined?1:Number(choices.structureTier);
    if(installedTier===0 || ![1,2].includes(requestedTier)) return "蒸汽结构材料等级不一致";
    choices={...choices,...steamStructureChoices(node.data.machineItemId,installedTier??requestedTier)};
  }
  const selected = requirements.map((part) => resolveConstructionPart(part, progress,
    Object.hasOwn(choices, part.id) ? choices[part.id] : undefined));
  const next = debug
    ? { inventory, progress: undefined, submitted: Object.fromEntries(selected.map((part) => [part.id, part.count])) }
    : submitConstruction(inventory, selected, progress);
  if (!next) return "背包没有可提交的部件";
  const paidParts = debug
    ? node.data.paidParts ?? (typeof progress === "object" ? progress : undefined)
    : next.submitted;
  const paidWaterParts = () => Object.entries(paidParts ?? {}).reduce(
    (paid, [id, count]) => addMachinePayment(paid, id, count), node.data.paidDevices ?? {});
  const built: BoardNode = !next.progress && node.data.machineItemId === WATER_TANK_WALL_ITEM
    ? { ...node, type: "water", data: { title: node.data.title, water: createWater(), paidDevices: paidWaterParts() } }
    : { ...node, data: activateImportedStack({ ...node.data, constructionQuantities:quantities, paidParts, ...(smeltery ? { smeltery } : {}), ...(settings && info ? { nonRecipe: { ...info, settings } } : {}), pendingConstruction: next.progress, ...(next.progress ? {} : {
      blastCoilId: node.data.machineItemId === EBF_ITEM ? Object.keys(next.submitted).find(isBlastCoil) : undefined,
      installedStructure: layout ? undefined : Object.fromEntries(requirements.flatMap((part, index) => part.count>0 ? [[part.id, selected[index].id]] : [])),
    }) }) };
  return { node: built, inventory: next.inventory, complete: next.progress === undefined };
}

/** Complete imported blueprints using the chosen hatch voltage from the source plan. */
export function debugSubmitBlueprint(node: MachineNode, inventory: Inventory): BoardNode | string {
  const ready: MachineNode = { ...node, data: activateImportedStack({ ...node.data, awaitingDevice: undefined }) };
  if (!ready.data.pendingConstruction) return ready;
  const choices: Record<string, string> = {};
  const tier = ready.data.importedTier;
  if (tier !== undefined) {
    for (const part of constructionParts(ready.data.machineItemId) ?? []) {
      if (energyHatchTier(part.id) === undefined) continue;
      const hatch = [part, ...(part.options ?? [])].find((option) => energyHatchTier(option.id) === tier);
      if (!hatch) return `${ready.data.title}没有对应电压等级的能源仓`;
      choices[part.id] = hatch.id;
    }
  }
  const result = buildMachine(ready, inventory, choices, true);
  return typeof result === "string" ? result : result.node;
}

export function swapMachinePart(node: MachineNode, inventory: Inventory, world: readonly BoardNode[],
  key: string, replacementId: string, old: IndexedResource, debug = false) {
  if (node.data.structureStack) return "请先取消堆叠清单再换件";
  if(steamTierPart(node.data.machineItemId,key)) return "蒸汽结构等级需整套统一，不能单独更换该部件";
  const copies = node.data.aePatterns?.copies ?? 1;
  const parts = quantityParts(node.data.machineItemId, 1, undefined, node.data.constructionQuantities);
  const index = parts?.findIndex((entry) => entry.id === key) ?? -1;
  const currentPart = parts?.[index];
  const spatial = node.data.spatialBuild;
  const count = spatial ? structureCells(node.data.machineItemId, spatial).filter(cell => cell.part === index).length
    : currentPart?.count ?? 0;
  const part = currentPart && { ...currentPart, count: count * copies };
  if (sharedInstalledPart(node, index, world)) return "该部件与其他结构共用，暂不能单独更换";
  const replacement = part?.options?.find((entry) => entry.id === replacementId);
  if (node.data.pendingConstruction || !part?.count || !replacement || old.id === replacementId ||
    installedVariant(part, node.data.installedStructure, node.data.blastCoilId)?.id !== old.id)
    return "当前部件已改变或无法替换";
  if (node.data.machineRecipe?.processing || node.data.sharedRecipes?.extra.some(state => state.processing) || world.some((entry) =>
    entry.type === "ae" && entry.data.ae.orders?.some((order) => orderUses(order, node.id))))
    return "请等当前加工和 AE 订单完成后再替换";
  const paidParts = { ...node.data.paidParts };
  const oldCount = Math.min(part.count, paidParts[old.id] ?? 0);
  if (oldCount === paidParts[old.id]) delete paidParts[old.id];
  else if (oldCount) paidParts[old.id] -= oldCount;
  const next = debug ? inventory : replaceConstructionPart(inventory, { ...replacement, count: part.count }, { resource: old, count: oldCount });
  if (typeof next === "string") return next;
  const installedStructure = { ...node.data.installedStructure, [key]: replacementId };
  const spatialBuild = node.data.spatialBuild;
  const baseParts = constructionParts(node.data.machineItemId)!;
  const spatialCells = spatialBuild && { ...spatialBuild.cells };
  if (spatialCells) for (const cell of structureCells(node.data.machineItemId, spatialBuild))
    if (baseParts[cell.part]?.id === key) spatialCells[cell.key] = replacementId;
  const data: MachineNode["data"] = { ...node.data, installedStructure, paidParts: debug ? paidParts : addMachinePayment(paidParts, replacementId, part.count),
    ...(spatialBuild && spatialCells ? { spatialBuild: { ...spatialBuild, cells: spatialCells } } : {}),
    ...(node.data.machineItemId === EBF_ITEM && isBlastCoil(replacementId) ? { blastCoilId: replacementId } : {}),
  };
  if (energyHatchTier(key) !== undefined) data.energy = productionEnergy(data);
  return { node: { ...node, data }, inventory: next };
}

/** Replace a formed structure part through the same inventory transaction on the board and LAN host. */
export function swapBoardStructurePart(node: Extract<BoardNode, { type: "machine" | "plant" }>,
  inventory: Inventory, world: readonly BoardNode[], key: string, replacementId: string, old: IndexedResource, debug = false) {
  if (node.type === "machine") return swapMachinePart(node, inventory, world, key, replacementId, old, debug);
  const farm = node.data.industrialFarm;
  const machine = asSpatialMachine(node);
  if (!farm?.structure || !machine) return "该农场缺少结构记录";
  if (farm.mode === "farm") return "请先切换到输入或输出模式，再调整结构";
  const parts = constructionParts(machine.data.machineItemId);
  const role = parts?.findIndex((part) => part.id === key) ?? -1;
  const sites = structureCells(machine.data.machineItemId, farm.structure).filter((cell) => cell.part === role);
  if (!sites.length || sites.some((site) => farm.structure?.cells[site.key] !== old.id))
    return "当前部件已改变或无法替换";
  const result = swapMachinePart({ ...machine, data: {
    ...machine.data, installedStructure: { [key]: old.id }, paidParts: farm.paidParts,
  } }, inventory, world, key, replacementId, old, debug);
  if (typeof result === "string") return result;
  const converted = activateSpatialFarm(result.node);
  if (converted.type !== "plant" || !converted.data.industrialFarm) return "替换后不符合农场结构规则";
  const { structure, paidParts, units, energyTier } = converted.data.industrialFarm;
  const updated = { ...farm, structure, paidParts, units, energyTier, elapsed: 0 };
  const capacityError = farmStructureCapacityError(updated);
  if (capacityError) return capacityError;
  return { node: { ...node, data: { ...node.data, industrialFarm: {
    ...updated, stored: Math.min(updated.stored, farmPower(updated).capacity),
  } } }, inventory: result.inventory };
}
