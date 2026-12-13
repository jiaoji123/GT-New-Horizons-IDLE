import type { BoardNode } from "../../board/node-types";
import type { Inventory, Stack } from "../../../inventory/model";
import { putInto } from "../../containers/chests/chest-transfer";
import { machineCacheDrops } from "../switch-recipe-mode";
import { machinePorts, machineSlotKey, type MachineRecipeState } from "../machine-recipes";
import { productionEnergy } from "../../energy/production-power";
import { energyCapacity } from "../../energy/model";
import { retainSharedMachineBuffers } from "./hatch-runtime";
import { automaticLayout, resizeAutomatic } from "../automatic";
import { bindHatchRecipeLimits, hatchRecipeIssue, materialHatchLimits } from "./hatch-capacity";
import { applySharedSiteItem, editableSharedSite, spatialNeighbors, spatialOverlap,
  spatialPosition, spatialSnapshot, structureCells, validSpatialBuild, validSpatialProgress } from "./spatial";
import { readPort, wireStillFits, type Wire } from "../../wires/model";

type Machine = Extract<BoardNode, { type: "machine" }>;
export type SharedSiteEdit = { owner: string; key: string; old: string; item: string };

export function planSharedSiteEdits(anchor: Machine, nodes: readonly BoardNode[], edits: readonly SharedSiteEdit[], debug = false) {
  if (!anchor.data.spatialBuild?.group || !Array.isArray(edits) || !edits.length || edits.length > 512)
    return "没有可提交的仓室调整";
  const group = [anchor, ...spatialNeighbors(anchor, nodes)];
  const machines = new Map(group.filter(peer => !peer.data.pendingConstruction &&
    nodes.some(node => node.id === peer.id && node.type === "machine")).map(peer => [peer.id, peer]));
  const positions = new Map<string, { owner: string; key: string }[]>();
  for (const [owner, peer] of machines) {
    const state = spatialSnapshot(peer);
    for (const cell of structureCells(peer.data.machineItemId, state)) {
      const coordinate = spatialPosition(cell, state).join(",");
      const claims = positions.get(coordinate) ?? [];
      claims.push({ owner, key: cell.key });
      positions.set(coordinate, claims);
    }
  }
  const changed = new Map<string, Machine>();
  const materials = new Map<string, number>();
  const addMaterial = (id: string, delta: number) => materials.set(id, (materials.get(id) ?? 0) + delta);
  const farmPositions = new Set(group.filter(peer => nodes.some(node => node.id === peer.id && node.type === "plant"))
    .flatMap(peer => {
      const state = spatialSnapshot(peer);
      return structureCells(peer.data.machineItemId, state).map(cell => spatialPosition(cell, state).join(","));
    }));
  const edited = new Set<string>();
  for (const edit of edits) {
    const source = edit && machines.get(edit.owner);
    const site = source && editableSharedSite(source, edit.key);
    if (!source || !site || edited.has(site.coordinate) || !site.choices.some(choice => choice.id === edit.item))
      return "仓室位置或型号无效";
    if (farmPositions.has(site.coordinate)) return "请先在工业农场的结构窗口调整该位置";
    const claims = positions.get(site.coordinate)!;
    const installed = new Set(claims.flatMap(({ owner, key }) => {
      const item = machines.get(owner)?.data.spatialBuild?.cells[key];
      return item ? [item] : [];
    }));
    if (installed.size > 1 || ([...installed][0] ?? "") !== edit.old)
      return "仓室已变化，请重新选择位置";
    edited.add(site.coordinate);
    if (edit.old === edit.item) continue;
    if (edit.old) addMaterial(edit.old, -1);
    addMaterial(edit.item, 1);
    for (const { owner, key } of claims) {
      const machine = changed.get(owner) ?? machines.get(owner)!;
      if (machine.data.structureStack) return "请先完成或取消该机器的堆叠清单";
      const next = applySharedSiteItem(machine, key, edit.item, claims.length > 1);
      if (!next) return "该位置包含控制器或固定部件";
      if (owner === edit.owner && next.data.spatialBuild?.cells[key] !== edit.item)
        return "该型号不能放在重合位置";
      const old = machine.data.spatialBuild?.cells[key];
      const replacement = next.data.spatialBuild?.cells[key];
      if (old === replacement) continue;
      const copies = machine.data.aePatterns?.copies ?? 1;
      if (copies > 1) {
        const paidParts = { ...machine.data.paidParts };
        if (old) {
          const credit = Math.min(copies, paidParts[old] ?? 0);
          if (credit) {
            paidParts[old] -= credit;
            if (!paidParts[old]) delete paidParts[old];
          }
          addMaterial(old, -Math.max(0, credit - 1));
        }
        if (replacement) {
          addMaterial(replacement, copies - 1);
          if (!debug) paidParts[replacement] = (paidParts[replacement] ?? 0) + copies;
        }
        next.data.paidParts = paidParts;
      }
      changed.set(owner, next);
    }
  }
  for (const [id, node] of changed) {
    const state = spatialSnapshot(node);
    const complete = validSpatialBuild(state, node.data.machineItemId) &&
      validSpatialProgress(state, undefined, node.data.machineItemId);
    changed.set(id, { ...node, data: { ...node.data, sharedStructureError: complete ? undefined : true } });
  }
  const projected = nodes.filter(node => node.type !== "machine" ||
    !node.data.pendingConstruction).map(node => changed.get(node.id) ?? node);
  for (const [id, node] of changed) {
    const state = spatialSnapshot(node);
    const overlap = spatialOverlap(node, state, projected);
    const valid = !node.data.sharedStructureError && !overlap.blocked.size && !overlap.cavityConflict;
    changed.set(id, { ...node, data: { ...node.data, sharedStructureError: valid ? undefined : true } });
  }
  return { changed, materials };
}

export function reconcileStructureRecipe(data: Machine["data"], state: MachineRecipeState, prizes: Stack[]) {
  const invalid = hatchRecipeIssue(data, state.recipe, state);
  const next = bindHatchRecipeLimits(data, { ...state, processing: undefined, inputs: { ...state.inputs }, outputs: { ...state.outputs } });
  for (const side of ["inputs", "outputs"] as const) for (const port of machinePorts(state.recipe[side])) {
    const key = machineSlotKey(port);
    const count = state[side][key] ?? 0;
    const keep = invalid ? 0 : Math.min(count, next.hatchLimits?.[side][key] ?? count);
    if (count > keep) prizes.push({ resource: (side === "inputs" ? state.inputItems?.[key] : undefined) ?? port, count: count - keep });
    if (keep !== count) next[side][key] = keep;
  }
  return invalid ? undefined : next;
}

export function reconcileStructureAutomatic(data: Machine["data"], prizes: Stack[]) {
  const state = resizeAutomatic(data).automatic;
  if (!state) return;
  const inputs = state.inputs.flatMap(slot => {
    if (!slot.stack) return slot.overflow ? [] : [slot];
    const count = slot.overflow ? 0 : Math.min(slot.stack.count, slot.capacity ?? (slot.kind === "fluid" ? 64_000 : 64));
    if (count < slot.stack.count) prizes.push({ ...slot.stack, count: slot.stack.count - count });
    return slot.overflow ? [] : [{ ...slot, stack: count ? { ...slot.stack, count } : undefined }];
  });
  const [, , , itemSlots, fluidSlots] = automaticLayout(data);
  const remaining = {
    item: [...(materialHatchLimits(data, "itemOutput") ?? Array<number>(itemSlots).fill(64))],
    fluid: [...(materialHatchLimits(data, "fluidOutput") ?? Array<number>(fluidSlots).fill(64_000))],
  };
  const outputs = Object.fromEntries(Object.entries(state.outputs).flatMap(([key, stock]) => {
    const slots = stock.resource.kind === "item" ? remaining.item : remaining.fluid;
    let count = 0;
    while (count < stock.count && slots.length) count += slots.shift()!;
    count = Math.min(count, stock.count);
    if (count < stock.count) prizes.push({ ...stock, count: stock.count - count });
    return count ? [[key, { ...stock, count }] as const] : [];
  }));
  return { inputs, outputs };
}

export function commitSharedSiteEdits(anchor: Machine, nodes: readonly BoardNode[], edges: Wire[],
  inventory: Inventory, edits: readonly SharedSiteEdit[], debug = false) {
  const plan = planSharedSiteEdits(anchor, nodes, edits, debug);
  if (typeof plan === "string") return plan;
  let slots = inventory.slots.slice();
  if (!debug) {
    for (const [id, quantity] of plan.materials) {
      let remaining = quantity;
      for (let index = 0; index < slots.length && remaining > 0; index++) {
        const stack = slots[index];
        if (stack?.resource.id !== id || stack.resource.kind !== "item" || stack.resource.nbt) continue;
        const taken = Math.min(remaining, stack.count);
        slots[index] = taken === stack.count ? null : { ...stack, count: stack.count - taken };
        remaining -= taken;
      }
      if (remaining > 0) return "背包缺少替换部件";
    }
  }
  const prizes: Stack[] = [];
  if (!debug) for (const [id, quantity] of plan.materials) {
    if (quantity >= 0) continue;
    const result = putInto(slots, { resource: { id, kind: "item", recipeCount: 0 }, count: -quantity });
    slots = result.slots;
    if (result.rest) prizes.push(result.rest);
  }
  const surviving = retainSharedMachineBuffers(nodes, new Set(plan.changed.keys())).nodes;
  const stockById = new Map(surviving.map(node => [node.id, node]));
  for (const [id, node] of plan.changed) {
    const stock = stockById.get(id);
    if (stock?.type !== "machine") return "机器已变化，请重新调整";
    const data = { ...node.data, nonRecipePaused: true, powerShutdown: undefined,
      machineRecipe: stock.data.machineRecipe, sharedRecipes: stock.data.sharedRecipes,
      automatic: stock.data.automatic, energy: stock.data.energy };
    const recipes = [data.machineRecipe, ...(data.sharedRecipes?.extra ?? [])].flatMap(state => {
      const updated = state && reconcileStructureRecipe(data, state, prizes);
      return updated ? [updated] : [];
    });
    const extra = recipes.slice(1);
    const automatic = reconcileStructureAutomatic({ ...data, machineRecipe: recipes[0] }, prizes);
    const energy = productionEnergy(data);
    plan.changed.set(id, { ...node, data: { ...data,
      machineRecipe: recipes[0], automatic, sharedRecipes: extra.length ? { extra, next: 0 } : undefined,
      energy: data.energy && { ...energy, stored: Math.min(energy.stored, energyCapacity(energy)) },
    } });
  }
  const updated = surviving.map(node => plan.changed.get(node.id) ?? node);
  const lookup = new Map(updated.map(node => [node.id, node]));
  const peers = [lookup.get(anchor.id) ?? anchor, ...spatialNeighbors(anchor, updated)];
  const nextEdges = edges.flatMap(wire => {
    if (!plan.changed.has(wire.source) && !plan.changed.has(wire.target)) return [wire];
    if (wireStillFits(wire, id => lookup.get(id))) return [wire];
    const sources = plan.changed.has(wire.source) ? [wire.source, ...peers.filter(peer => readPort(peer, wire.sourceHandle)).map(peer => peer.id)] : [wire.source];
    const targets = plan.changed.has(wire.target) ? [wire.target, ...peers.filter(peer => readPort(peer, wire.targetHandle)).map(peer => peer.id)] : [wire.target];
    for (const source of sources) for (const target of targets) {
      const candidate = { ...wire, source, target };
      if (source !== target && wireStillFits(candidate, id => lookup.get(id))) return [candidate];
    }
    if (wire.data?.transport) prizes.push(wire.data.transport);
    return [];
  });
  const drops = machineCacheDrops(anchor, prizes, nodes.length);
  if (!drops) return "画布空间不足，无法放下仓室调整掉落物";
  return { nodes: [...updated, ...drops], edges: nextEdges, inventory: debug ? inventory : { ...inventory, slots } };
}
