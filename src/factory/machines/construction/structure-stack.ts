import { generatorFlow } from "../../power/generator";
import { MAX_MACHINE_COPIES, emptyMachinePatterns } from "../../../ae/crafting/machine-patterns";
import { chineseResourceName } from "../../../localization/resource-names";
import type { Inventory, Stack } from "../../../inventory/model";
import type { BoardNode } from "../../board/node-types";
import { putInto } from "../../containers/chests/chest-transfer";
import { machineProfile } from "../machine-recipes";
import { machineCacheDrops } from "../switch-recipe-mode";
import { addMachinePayment, type MachinePayments } from "../machine-payments";
import { installedVariant, quantityParts, submitConstruction } from "./construction";
import { groupedStructureBlocks, nanoCatalyst, spatialNeighbors, validSpatialProgress } from "./spatial";

type Machine = Extract<BoardNode, { type: "machine" }>;
export type StructureStackDraft = { copies: number; paid: MachinePayments };
export type StructureStackAction = { kind: "open"; from?: string } |
  { kind: "count"; copies: number } | { kind: "submit"; itemId?: string } | { kind: "cancel" };

export function structureStackParts(node: BoardNode | undefined, withdrawing = false) {
  if (node?.type !== "machine") return;
  const data = node.data;
  const id = data.machineItemId;
  if (!id || data.pendingConstruction || data.awaitingDevice || data.sharedStructureError || (!withdrawing && data.aePatterns?.installed) ||
      (data.nonRecipe ? !generatorFlow(data.nonRecipe.sourceId) : !machineProfile(id)?.recipeMaps.length)) return;
  const counts: MachinePayments = {};
  const add = (part: string, count = 1) => { counts[part] = (counts[part] ?? 0) + count; };
  const structure = data.spatialBuild;
  if (structure) {
    if (!validSpatialProgress(structure, undefined, id)) return;
    for (const item of Object.values(structure.cells)) add(item);
    if (structure.nanoCatalyst) add(nanoCatalyst(structure));
    if (structure.lava?.length) add("minecraft:lava_bucket", structure.lava.length);
  } else {
    if (!data.installedStructure) return;
    const parts = quantityParts(id, 1, data.nonRecipe?.settings, data.constructionQuantities);
    if (!parts) return;
    for (const part of parts) {
      if (!part.count) continue;
      const installed = installedVariant(part, data.installedStructure, data.blastCoilId);
      if (!installed) return;
      add(installed.id, part.count);
    }
  }
  if (!Object.keys(counts).length || Object.hasOwn(counts, id)) return;
  return [{ id, label: data.title + "控制器", count: 1 }, ...Object.entries(counts).map(([id, count]) => ({
    id, count, label: chineseResourceName({ id, kind: "item" }) ?? id,
  }))];
}

export function paidStructureCopies(node: Machine, parts: NonNullable<ReturnType<typeof structureStackParts>>) {
  const data = node.data;
  const count = (partId: string) => partId === data.machineItemId ? data.paidDevices?.[partId] ?? 0 : data.paidParts?.[partId] ?? 0;
  const available = Math.min(...parts.map(part => Math.floor(count(part.id) / part.count)));
  return Math.max(0, Math.min((data.aePatterns?.copies ?? 1) - 1,
    data.paidStructureCopies ?? available - 1, available));
}

export function applyStructureStack(node: Machine, nodes: readonly BoardNode[], inventory: Inventory,
  action: StructureStackAction, debug = false) {
  const previous = node.data.structureStack;
  if (!action || typeof action !== "object") return "堆叠操作无效";
  const update = (data: Machine["data"], bag = inventory, removed?: string, drops: NonNullable<ReturnType<typeof machineCacheDrops>> = []) =>
    ({ nodes: [...nodes.flatMap(entry => entry.id === removed ? [] : [entry.id === node.id ? { ...node, data } : entry]), ...drops], inventory: bag });
  if (action.kind === "cancel") {
    if (!previous) return "当前没有堆叠清单";
    let slots = inventory.slots;
    const overflow: Stack[] = [];
    for (const [id, count] of Object.entries(previous.paid)) {
      const result = putInto(slots, { resource: { id, kind: "item", recipeCount: 0 }, count });
      slots = result.slots;
      if (result.rest) overflow.push(result.rest);
    }
    const drops = machineCacheDrops(node, overflow, nodes.length);
    if (!drops) return "画布空间不足，无法返还材料";
    return update({ ...node.data, structureStack: undefined }, { ...inventory, slots }, undefined, drops);
  }
  const parts = structureStackParts(node);
  const maximum = MAX_MACHINE_COPIES - (node.data.aePatterns?.copies ?? 1);
  if (!parts || maximum < 1) return "该机器目前不能堆叠";
  const owned = new Set(groupedStructureBlocks(node).map(block => block.key));
  if (spatialNeighbors(node, nodes).some(peer => !peer.data.pendingConstruction &&
    groupedStructureBlocks(peer).some(block => owned.has(block.key)))) return "请先解除结构共用，再增加独立机器副本";
  if (action.kind === "open") {
    if (previous) return "该机器已有堆叠清单";
    const paid: MachinePayments = {};
    if (action.from !== undefined) {
      if (typeof action.from !== "string" || !action.from) return "控制器来源无效";
      const source = nodes.find(entry => entry.id === action.from);
      const state = source?.type === "machine" ? source.data.spatialBuild : undefined;
      if (source?.type !== "machine" || source.id === node.id || source.board !== node.board ||
        source.data.machineItemId !== node.data.machineItemId || source.data.pendingConstruction !== true ||
        !state?.group || state.group !== node.data.spatialBuild?.group ||
        Object.keys(state.cells).length || state.lava?.length) return "只能转换尚未提交结构的同型控制器";
      const count = source.data.paidDevices?.[parts[0].id];
      if (count) paid[parts[0].id] = count;
    }
    return update({ ...node.data, structureStack: { copies: 1, paid } }, inventory, action.from);
  }
  if (!previous) return "请先打开堆叠清单";
  const minimum = Math.max(1, ...parts.map(part => Math.ceil((previous.paid[part.id] ?? 0) / part.count)));
  if (action.kind === "count") {
    if (!Number.isSafeInteger(action.copies) || action.copies < minimum || action.copies > maximum)
      return `新增数量须在 ${minimum} 到 ${maximum} 台之间`;
    return update({ ...node.data, structureStack: { ...previous, copies: action.copies } });
  }
  if (action.kind !== "submit" || previous.copies > maximum) return "堆叠提交无效";
  const required = parts.map(part => ({ ...part, count: part.count * previous.copies }));
  const selected = action.itemId ? required.filter(part => part.id === action.itemId) : required;
  if (!selected.length) return "清单中没有该材料";
  const paid = { ...previous.paid };
  const ready = debug ? Object.fromEntries(required.map(part => [part.id, part.count])) : { ...paid };
  const remaining = selected.map(part => ({ ...part, count: part.count - (ready[part.id] ?? 0) })).filter(part => part.count > 0);
  const taken = remaining.length ? submitConstruction(inventory, remaining, true) : undefined;
  if (!debug && !taken && remaining.length) return "背包没有可提交的部件";
  for (const [id, count] of Object.entries(taken?.submitted ?? {})) {
    paid[id] = (paid[id] ?? 0) + count;
    ready[id] = paid[id];
  }
  if (required.some(part => (ready[part.id] ?? 0) < part.count))
    return update({ ...node.data, structureStack: { ...previous, paid } }, taken?.inventory);
  const controller = parts[0].id;
  let paidParts = node.data.paidParts;
  for (const [id, count] of Object.entries(paid)) {
    if (id !== controller) paidParts = addMachinePayment(paidParts, id, count);
  }
  return update({ ...node.data, structureStack: undefined, paidParts,
    paidStructureCopies: paidStructureCopies(node, parts) + (debug ? 0 : previous.copies),
    paidDevices: paid[controller] ? addMachinePayment(node.data.paidDevices, controller, paid[controller]) : node.data.paidDevices,
    aePatterns: { ...(node.data.aePatterns ?? emptyMachinePatterns()),
      copies: (node.data.aePatterns?.copies ?? 1) + previous.copies },
  }, taken?.inventory);
}
