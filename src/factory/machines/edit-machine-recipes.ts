import type { BoardNode } from "../board/node-types";
import type { Stack } from "../../inventory/model";
import type { Recipe } from "../../recipes/types";
import type { Wire } from "../wires/model";
import { readPort } from "../wires/model";
import { electricRecipeStats, isElectricMachine, TIER_NAMES } from "../energy/model";
import { productionEnergy } from "../energy/production-power";
import { recipeVoltageLimit } from "../energy/overclock";
import { bindHatchRecipeLimits, hatchRecipeIssue, hatchRecipeIssueText } from "./construction/hatch-capacity";
import { isFurnace } from "./furnace/furnace-fuels";
import { createMachineRecipe, machinePorts, machineProfile, machineSlotKey, recipeFitsMachine, type MachineRecipeState } from "./machine-recipes";
import { GIANT_OUTPUT_HATCH } from "./giant-output-hatch";
import { machineSection, patchMachineSection, remapRecipeHatchContents, sharedRecipeOrder } from "./shared-recipes";
import { recipeVirtualCircuit } from "./virtual-circuit";
import { machineCacheDrops, switchMachineRecipeMode } from "./switch-recipe-mode";
import { removeSharedRecipe } from "./remove-shared-recipe";
import { STEAM_INPUT } from "./steam-buffer";
import { powerDeviceKind } from "../energy/power-devices";

type Machine = Extract<BoardNode, { type: "machine" }>;
export type RecipeEdit = { mode: "add" } | { mode: "replace"; section: number; expectedRecipe?: string } | { mode: "remove"; section: number };
export function canEditMachineRecipes(node: BoardNode | undefined): node is Machine {
  if (node?.type !== "machine") return false;
  const d = node.data;
  return !!d.machineItemId && !!machineProfile(d.machineItemId)?.recipeMaps.length &&
    !isFurnace(d.machineItemId) && !d.awaitingDevice && !d.pendingConstruction && !d.aePatterns?.installed &&
    !d.nonRecipe && !d.debugPower && !d.powerDevice && !powerDeviceKind(d.machineItemId) &&
    !d.rcTank && !d.sharedStructureError && !d.structureStack;
}
export function machineRecipeMaxTier(node: Machine) {
  return isElectricMachine(node.data.machineItemId) ? TIER_NAMES[productionEnergy(node.data).tier] : undefined;
}
export function allowedMachineRecipe(node: Machine, recipe: Recipe) {
  const id = node.data.machineItemId;
  if (!recipeFitsMachine(recipe, id)) return false;
  if (!isElectricMachine(id)) return true;
  const energy = productionEnergy(node.data);
  const tier = recipe.minimumTier ? TIER_NAMES.indexOf(recipe.minimumTier as typeof TIER_NAMES[number]) : -1;
  const stats = electricRecipeStats({ recipe, inputs: {}, outputs: {} }, id);
  return (tier < 0 || tier <= energy.tier) && stats.eut >= 0 && stats.eut <= recipeVoltageLimit(energy, id);
}
function recipeState(data: Machine["data"], recipe: Recipe) {
  const state = createMachineRecipe(recipe, data.machineItemId);
  return bindHatchRecipeLimits(data, { ...state, virtualCircuit: recipeVirtualCircuit(data.machineItemId!, recipe, data.virtualCircuit) });
}
function sectionPrizes(state: MachineRecipeState, wires: Wire[]) {
  const prizes: Stack[] = [];
  for (const side of ["inputs", "outputs"] as const) for (const resource of machinePorts(state.recipe[side])) {
    const key = machineSlotKey(resource);
    const count = state[side][key] ?? 0;
    if (count > 0) prizes.push({ resource: (side === "inputs" ? state.inputItems?.[key] : undefined) ?? resource, count });
  }
  if (state.giantOutputs?.length) prizes.push({ resource: { id: GIANT_OUTPUT_HATCH, kind: "item", recipeCount: 0 }, count: state.giantOutputs.length });
  for (const wire of wires) if (wire.data?.transport) prizes.push(wire.data.transport);
  return prizes;
}
export function editMachineRecipes(node: Machine, edit: RecipeEdit, recipe: Recipe | undefined, edges: Wire[], nodes: BoardNode[]) {
  if (!canEditMachineRecipes(node)) return "该机器不支持手动多配方";
  if (edit.mode !== "remove" && (!recipe || !allowedMachineRecipe(node, recipe))) return "配方不适用于当前机器或电压不足";
  if (edit.mode !== "remove" && recipe) {
    const issue = hatchRecipeIssue({ ...node.data, automatic: undefined }, recipe);
    if (issue) return hatchRecipeIssueText(issue);
  }
  let data = node.data;
  if (edit.mode === "add") {
    if ((data.sharedRecipes?.extra.length ?? 0) >= 63) return "最多可添加64个配方";
    let base = node, nextEdges = edges, drops: NonNullable<ReturnType<typeof machineCacheDrops>> = [];
    if (data.automatic) {
      const oldRecipe = data.machineRecipe?.recipe;
      const switched = switchMachineRecipeMode(node, false, edges, nodes.length);
      if (!switched) return "无法切换自动模式";
      base = switched.node; nextEdges = switched.edges; drops = switched.drops;
      data = base.data;
      if (oldRecipe && oldRecipe.id !== recipe!.id && allowedMachineRecipe(node, oldRecipe))
        data = { ...data, machineRecipe: recipeState(data, oldRecipe) };
    }
    const next = recipeState(data, recipe!);
    if (!data.machineRecipe) data = { ...data, machineRecipe: next, virtualCircuit: next.virtualCircuit };
    else {
      const extra = [...(data.sharedRecipes?.extra ?? []), next];
      const order = [...(data.sharedRecipes ? sharedRecipeOrder(data.sharedRecipes) : [0]), extra.length];
      data = { ...data, sharedRecipes: { extra, order, next: order[0] } };
    }
    return { node: { ...base, data }, edges: nextEdges, drops };
  }
  if (data.automatic || !Number.isInteger(edit.section) || edit.section < 0) return "配方区域无效";
  const old = edit.section === 0 ? data.machineRecipe : data.sharedRecipes?.extra[edit.section - 1];
  if (!old || (edit.mode === "replace" && edit.expectedRecipe !== undefined && old.recipe.id !== edit.expectedRecipe)) return "配方区域已改变，请重新选择";
  if (edit.mode === "replace" && old.recipe.id === recipe!.id) return { node, edges, drops: [] };
  if (old.processing) return "请先完成该配方正在加工的批次";
  const affected = edges.filter(wire => {
    const endpoint = (id: string, handle: string | null | undefined) => {
      if (id !== node.id || !handle) return false;
      const port = readPort(node, handle);
      return !!port && port.resource.kind !== "power" && machineSection(data, port.key).index === edit.section &&
        port.key !== STEAM_INPUT;
    };
    return endpoint(wire.source, wire.sourceHandle) || endpoint(wire.target, wire.targetHandle);
  });
  const removed = new Set(affected.map(wire => wire.id));
  const remaining = edges.filter(wire => !removed.has(wire.id));
  const drops = machineCacheDrops(node, sectionPrizes(old, affected), nodes.length);
  if (!drops) return "画布掉落物数量超过上限";
  if (edit.mode === "remove") {
    const cleared = patchMachineSection(data, edit.section, { ...old, inputs: {}, outputs: {}, giantOutputs: undefined });
    const result = removeSharedRecipe({ ...node, data: cleared }, edit.section);
    if (!result) return "不能移除最后一个配方";
    return { node: { ...node, data: { ...result.data, virtualCircuit: recipeVirtualCircuit(node.data.machineItemId!, result.data.machineRecipe.recipe, result.data.virtualCircuit) } }, edges: result.remapWires(remaining), drops };
  }
  const next = { ...recipeState(data, recipe!), priority: old.priority, copyLimit: old.copyLimit };
  data = { ...patchMachineSection(data, edit.section, next),
    hatchContents: remapRecipeHatchContents(data, index => index === edit.section ? undefined : index) };
  if (!edit.section) data = { ...data, virtualCircuit: next.virtualCircuit };
  const updated = { ...node, data };
  return { node: updated, edges: remaining, drops };
}
