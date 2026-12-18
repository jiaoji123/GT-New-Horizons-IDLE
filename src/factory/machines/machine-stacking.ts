import { generatorFlow, generatorSlotKey } from "../power/generator";
import { sourceFlows, sourceInputCapacity, sourceOutputCapacity } from "../power/source-buffers";
import { putInto } from "../containers/chests/chest-transfer";
import { machineCacheDrops } from "./switch-recipe-mode";
import { paidStructureCopies, structureStackParts } from "./construction/structure-stack";
import { reconcileStructureAutomatic, reconcileStructureRecipe } from "./construction/shared-site-editor";
import type { BoardNode } from "../board/node-types";
import type { Inventory, Stack } from "../../inventory/model";
import { insertStack } from "../../recipes/crafting/craft";
import { orderUses } from "../../ae/crafting/assembler";
import { energyCapacity, isElectricMachine } from "../energy/model";
import { productionEnergy } from "../energy/production-power";
import { steamBufferCapacity, steamStored, STEAM_RESOURCE } from "./steam-buffer";
import { MAX_MACHINE_COPIES } from "../../ae/crafting/machine-patterns";
import { machineProfile } from "./machine-recipes";
import { requiresConstruction } from "./construction/construction";
import { powerDeviceKind, sourceOutputEnergy } from "../energy/power-devices";

export const OPEN_WITHDRAW_MACHINE = "fzgtnh:withdraw-machine-copies";

/** The ordinary stacked recipe card supports a literal physical copy count.
 * Special cards and controllers keep their individual placement interactions. */
export function supportsBatchMachineStack(itemId: string, structureArt?: string, sourceId?: string) {
  const profile = machineProfile(itemId);
  return (powerDeviceKind(itemId) === "generator" || !!generatorFlow(sourceId) || !!profile?.recipeMaps.length && !powerDeviceKind(itemId)) &&
    !requiresConstruction(itemId, structureArt ?? profile?.structureArt);
}

export function machineStackAmount(heldCount: number, currentCopies: number, bulk: boolean) {
  return Math.max(0, Math.min(bulk ? heldCount : 1, heldCount, MAX_MACHINE_COPIES - currentCopies));
}

export function removableMachineCopies(node: BoardNode | undefined) {
  if (node?.type !== "machine" || !node.data.machineItemId || node.data.awaitingDevice ||
      node.data.pendingConstruction || node.data.structureStack) return 0;
  const structure = structureStackParts(node, true);
  if (structure) return paidStructureCopies(node, structure);
  if (node.data.spatialBuild || node.data.installedStructure || !supportsBatchMachineStack(node.data.machineItemId, undefined, node.data.nonRecipe?.sourceId)) return 0;
  const copies = node.data.aePatterns?.copies ?? 1;
  // A free debug/imported copy must not turn into a paid item on withdrawal.
  return Math.max(0, Math.min(copies - 1, node.data.paidDevices?.[node.data.machineItemId] ?? 0));
}

export function withdrawMachineCopies(node: BoardNode | undefined, inventory: Inventory, amount: number, world: readonly BoardNode[]) {
  if (node?.type !== "machine" || !node.data.machineItemId || !node.data.aePatterns ||
      !Number.isSafeInteger(amount) || amount < 1 || amount > removableMachineCopies(node))
    return "取出数量无效，至少保留一台机器且仅能取出已提交的机器";
  const previous = node.data;
  const itemId = previous.machineItemId!;
  const copies = previous.aePatterns!.copies - amount;
  if (world.some(core => core.type === "ae" && core.data.ae.orders?.some(order => orderUses(order, node.id))))
    return "请先等待该机器的 AE 合成订单完成";
  const structure = structureStackParts(node, true);
  if (structure) {
    const states = [previous.machineRecipe, ...(previous.sharedRecipes?.extra ?? [])];
    if (states.some(state => state?.processing)) return "请先等待当前多方块加工完成";
    const paidDevices = { ...previous.paidDevices };
    const paidParts = { ...previous.paidParts };
    let slots = inventory.slots;
    const overflow: Stack[] = [];
    for (const part of structure) {
      const count = part.count * amount;
      const ledger = part.id === itemId ? paidDevices : paidParts;
      ledger[part.id] -= count;
      if (!ledger[part.id]) delete ledger[part.id];
      const returned = putInto(slots, { resource: { kind: "item", id: part.id, recipeCount: 0 }, count });
      slots = returned.slots;
      if (returned.rest) overflow.push(returned.rest);
    }
    const data = { ...previous, aePatterns: { ...previous.aePatterns!, copies }, paidParts, paidDevices,
      paidStructureCopies: paidStructureCopies(node, structure) - amount };
    if (sourceStackOverflows(data)) return "请先取出超过新容量的发电设备缓存";
    const excessSteam = Math.max(0, steamStored(previous) - steamBufferCapacity(data));
    if (excessSteam) {
      data.steamBuffer = steamStored(previous) - excessSteam;
      overflow.push({ resource: STEAM_RESOURCE, count: excessSteam });
    }
    const recipes = states.flatMap(state => {
      const next = state && reconcileStructureRecipe(data, state, overflow);
      return next ? [next] : [];
    });
    data.machineRecipe = recipes[0];
    data.sharedRecipes = recipes.length > 1
      ? { ...(recipes.length === states.length ? previous.sharedRecipes : { next: 0 }), extra: recipes.slice(1),
        next: recipes.length === states.length ? previous.sharedRecipes?.next ?? 0 : 0 }
      : undefined;
    data.automatic = reconcileStructureAutomatic(data, overflow);
    if (data.nonRecipe && data.energy) data.energy = sourceOutputEnergy(data);
    else if (isElectricMachine(itemId)) data.energy = productionEnergy(data);
    const drops = machineCacheDrops(node, overflow, world.length);
    if (!drops) return "画布空间不足，无法放下取出材料";
    return { node: { ...node, data }, inventory: { ...inventory, slots }, drops,
      message: `已取出 ${amount} 台机器的材料，剩余 ${copies} 台${drops.length ? "，溢出物品已掉落在画布" : ""}` };
  }
  const occupied = [previous.machineRecipe, ...(previous.sharedRecipes?.extra ?? [])].reduce((sum, state) => {
    if (!state?.processing) return sum;
    const native = Math.max(1, Number(state.recipe.metadata?.steamParallel ?? 1));
    return sum + (state.processing.reservedCopies ?? Math.max(1, Math.ceil((state.processing.batches ?? 1) / native)));
  }, 0);
  if (occupied > copies) return `当前有 ${occupied} 台机器正在加工，请等待本批次完成或减少取出数量`;
  const paidDevices = { ...previous.paidDevices };
  paidDevices[itemId] -= amount;
  if (!paidDevices[itemId]) delete paidDevices[itemId];
  const data: typeof previous = { ...previous, aePatterns: { ...previous.aePatterns!, copies },
    paidDevices: Object.keys(paidDevices).length ? paidDevices : undefined };
  if (steamStored(previous) > steamBufferCapacity(data))
    return "取出后蒸汽缓存空间不足，请先消耗或取出多余蒸汽";
  const generator = data.powerDevice;
  if (generator?.kind === "generator" && (generator.stored > 3072 * copies || generator.fuelCount > 64 * copies || generator.emptyCount > 64 * copies))
    return "请先取出超过新容量的发电设备缓存";
  if (sourceStackOverflows(data)) return "请先取出超过新容量的发电设备缓存";
  let excessEnergy = 0;
  if (data.nonRecipe && data.energy) data.energy = sourceOutputEnergy(data);
  else if (isElectricMachine(itemId)) {
    const oldEnergy = productionEnergy(previous);
    const energy = productionEnergy({ ...data, energy: oldEnergy });
    excessEnergy = Math.max(0, oldEnergy.stored - energyCapacity(energy));
    data.energy = { ...energy, stored: Math.min(oldEnergy.stored, energyCapacity(energy)) };
  }
  // Insertion is transactional: neither the machine count nor backpack changes
  // if every returned unit cannot fit.
  const bag = { ...inventory, slots: inventory.slots.slice() };
  if (!insertStack(bag, { kind: "item", id: itemId, recipeCount: 0, amount }))
    return "背包空间不足，无法取出堆叠机器";
  return { node: { ...node, data }, inventory: bag, drops: [],
    message: `已取出 ${amount} 台${machineProfile(itemId)?.label ?? node.data.title}，剩余 ${copies} 台` +
      (excessEnergy ? `；超出新容量的 ${Math.round(excessEnergy).toLocaleString()} EU 已清除` : "") };
}

function sourceStackOverflows(data: Extract<BoardNode, { type: "machine" }>["data"]) {
  const model = sourceFlows(data);
  if (!model) return false;
  return model.inputs.some(flow => (data.boiler?.inputs?.[generatorSlotKey(flow.resource)] ?? 0) > sourceInputCapacity(data, flow)) ||
    model.outputs.some(flow => (data.boiler?.outputs?.[generatorSlotKey(flow.resource)] ?? 0) > sourceOutputCapacity(data, flow)) ||
    (data.energy?.stored ?? 0) > energyCapacity(sourceOutputEnergy({ ...data, energy: undefined }));
}
