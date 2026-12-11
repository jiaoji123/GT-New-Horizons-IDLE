import type { BoardNode } from "../board/node-types";
import type { Inventory } from "../../inventory/model";
import { insertStack } from "../../recipes/crafting/craft";
import { orderUses } from "../../ae/crafting/assembler";
import { energyCapacity, isElectricMachine } from "../energy/model";
import { productionEnergy } from "../energy/production-power";
import { steamBufferCapacity, steamStored } from "./steam-buffer";
import { MAX_MACHINE_COPIES } from "../../ae/crafting/machine-patterns";
import { machineProfile } from "./machine-recipes";
import { requiresConstruction } from "./construction/construction";
import { powerDeviceKind } from "../energy/power-devices";

/** The ordinary stacked recipe card supports a literal physical copy count.
 * Special cards and controllers keep their individual placement interactions. */
export function supportsBatchMachineStack(itemId: string, structureArt?: string) {
  const profile = machineProfile(itemId);
  return !!profile?.recipeMaps.length && !powerDeviceKind(itemId) &&
    !requiresConstruction(itemId, structureArt ?? profile.structureArt);
}

export function machineStackAmount(heldCount: number, currentCopies: number, bulk: boolean) {
  return Math.max(0, Math.min(bulk ? heldCount : 1, heldCount, MAX_MACHINE_COPIES - currentCopies));
}

export function removableMachineCopies(node: BoardNode | undefined) {
  if (node?.type !== "machine" || !node.data.machineItemId || node.data.awaitingDevice ||
      node.data.pendingConstruction || node.data.spatialBuild || node.data.installedStructure ||
      !supportsBatchMachineStack(node.data.machineItemId)) return 0;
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
  let excessEnergy = 0;
  if (isElectricMachine(itemId)) {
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
  return { node: { ...node, data }, inventory: bag,
    message: `已取出 ${amount} 台${machineProfile(itemId)?.label ?? node.data.title}，剩余 ${copies} 台` +
      (excessEnergy ? `；超出新容量的 ${Math.round(excessEnergy).toLocaleString()} EU 已清除` : "") };
}
