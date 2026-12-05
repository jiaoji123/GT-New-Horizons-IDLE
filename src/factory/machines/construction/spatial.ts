import type { BoardMembership, BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import type { Inventory } from "../../../inventory/model";
import { EBF_ITEM } from "../../energy/model";
import { putInto } from "../../containers/chests/chest-transfer";
import { activateImportedStack } from "../imported-stack";
import { constructionParts } from "./construction";
import { orderUses } from "../../../ae/crafting/assembler";

export const BRICKED_FURNACE = "gregtech:gt.blockmachines@140";
export const OPEN_SPATIAL_CONSTRUCTION = "fzgtnh:open-spatial-construction";
const BRICKS = "gregtech:gt.blockcasings4@15";
const SHARING_SPAN = 64;
type StructureMachine = MachineNode & BoardMembership;
export const supportsSpatialBuild = (id?: string) => id === BRICKED_FURNACE || id === EBF_ITEM;
export type StructureCell = { x: number; y: number; z: number; key: string; part: number; zone?: "top" | "bottom" };
export type SpatialBuild = { cells: Record<string, string>; group?: string; column?: number; roles?: Record<string, number> };
export type SpatialAction =
  | { kind: "place"; key: string; itemId: string }
  | { kind: "fill"; choices: Record<string, string>; part?: number }
  | { kind: "change-site"; key: string; part: number; itemId: string }
  | { kind: "share"; peer: string; side: -1 | 1 }
  | { kind: "detach" }
  | { kind: "swap-sites"; first: string; second: string };

const shapes = {
  [BRICKED_FURNACE]: [["c~c", "clc", "ccc"], ["ccc", "clc", "ccc"], ["ccc", "ccc", "ccc"], ["ccc", "c-c", "ccc"]],
  [EBF_ITEM]: [["b~b", "bbb", "bbb"], ["CCC", "C-C", "CCC"], ["CCC", "C-C", "CCC"], ["fff", "fmf", "fff"]],
};
const ebfParts: Record<string, number> = { "0,0,0": 2, "0,0,1": 4, "2,0,1": 5, "0,0,2": 6, "2,0,2": 7, "1,3,0": 3 };
const templates = Object.fromEntries(Object.entries(shapes).map(([id, layers]) => [id,
  layers.flatMap((layer, y) => layer.flatMap((row, z) => Array.from(row, (marker, x): StructureCell => {
    const key = [x, y, z].join(",");
    return { x, y, z, key, part: marker === "~" ? -1 : marker === "C" ? 1 :
      marker === "m" ? 8 : marker === "-" || marker === "l" ? -2 : ebfParts[id === EBF_ITEM ? key : ""] ?? 0,
      ...(marker === "b" ? { zone: "bottom" as const } : marker === "f" ? { zone: "top" as const } : {}) };
  }))).filter(({ part }) => part !== -2),
]));

const geometry = (id?: string): StructureCell[] => templates[id ?? ""] ?? [];
const own = (object: object, key: string) => Object.hasOwn(object, key);
export function structureCells(id?: string, state?: SpatialBuild) {
  const cells = geometry(id);
  return state?.roles ? cells.map((cell) => own(state.roles!, cell.key) ? { ...cell, part: state.roles![cell.key] } : cell) : cells;
}

const allowsRole = (cell: StructureCell, part: number) => cell.zone === "top" ? part === 0 || part === 3
  : cell.zone === "bottom" ? part === 0 || Number.isInteger(part) && part >= 2 && part <= 7 : cell.part === part;
const meetsMinimums = (layout: StructureCell[]) =>
  [2, 4, 5, 6, 7].every((part) => layout.some((cell) => cell.zone === "bottom" && cell.part === part)) &&
  layout.some((cell) => cell.zone === "top" && cell.part === 3) &&
  layout.filter((cell) => cell.part === 6).length === 1;

export function replaceableRoles(layout: StructureCell[], cell: StructureCell) {
  if (!cell.zone) return [];
  return [0, 2, 3, 4, 5, 6, 7].filter((part) => part !== cell.part && allowsRole(cell, part) &&
    meetsMinimums(layout.map((entry) => entry.key === cell.key ? { ...entry, part } : entry)));
}

export function spatialSnapshot(node: MachineNode): SpatialBuild {
  if (node.data.spatialBuild) return node.data.spatialBuild;
  const parts = constructionParts(node.data.machineItemId) ?? [];
  const progress = node.data.pendingConstruction;
  const paid = { ...(typeof progress === "object" ? progress : node.data.paidParts) };
  const cells: SpatialBuild["cells"] = {};
  for (const cell of geometry(node.data.machineItemId)) {
    const part = parts[cell.part];
    if (!part) continue;
    const id = [part, ...(part.options ?? [])].find((entry) => (paid[entry.id] ?? 0) > 0)?.id;
    if (id) {
      cells[cell.key] = id;
      paid[id]--;
    }
  }
  return { cells };
}

export function validSpatialBuild(state: unknown, id?: string) {
  if (!state || typeof state !== "object" || Array.isArray(state) || !supportsSpatialBuild(id)) return false;
  const { cells, roles, group, column } = state as SpatialBuild;
  if (!cells || typeof cells !== "object" || Array.isArray(cells)) return false;
  if (group !== undefined ? id !== BRICKED_FURNACE || typeof group !== "string" || !group || group.length > 200 ||
    !Number.isInteger(column) || Math.abs(column!) > SHARING_SPAN || column! % 2 !== 0 : column !== undefined) return false;
  if (roles !== undefined && (id !== EBF_ITEM || !roles || typeof roles !== "object" || Array.isArray(roles))) return false;
  const base = geometry(id);
  if (roles && Object.entries(roles).some(([key, part]) => {
    const cell = base.find((entry) => entry.key === key);
    return !cell?.zone || !allowsRole(cell, part);
  })) return false;
  const layout = structureCells(id, state as SpatialBuild);
  const parts = constructionParts(id) ?? [];
  if (id === EBF_ITEM && !meetsMinimums(layout)) return false;
  const installed = new Map<number, string>();
  return Object.entries(cells).every(([key, item]) => {
    const index = layout.find((cell) => cell.key === key)?.part;
    const part = index === undefined ? undefined : parts[index];
    if (!part || (part.id !== item && !part.options?.some((option) => option.id === item))) return false;
    const previous = installed.get(index!);
    installed.set(index!, item);
    return previous === undefined || previous === item;
  });
}

export function validSpatialProgress(state: SpatialBuild, progress: unknown, id?: string) {
  const counts: Record<string, number> = {};
  for (const item of Object.values(state.cells)) counts[item] = (counts[item] ?? 0) + 1;
  const installed = Object.keys(state.cells).length;
  if (progress === undefined) return installed === geometry(id).length - 1;
  if (installed >= geometry(id).length - 1) return false;
  if (progress === true) return installed === 0;
  if (!progress || typeof progress !== "object" || Array.isArray(progress)) return false;
  const entries = Object.entries(progress);
  return entries.length === Object.keys(counts).length && entries.every(([item, count]) => counts[item] === count);
}

const worldKey = (state: SpatialBuild, cell: StructureCell) => [cell.x + (state.column ?? 0), cell.y, cell.z].join(",");
const occupiedWall = (state: SpatialBuild, cell: StructureCell) => state.cells[cell.key] === BRICKS;
const brickKey = (state: SpatialBuild, cell: StructureCell) => JSON.stringify([state.group, worldKey(state, cell)]);
export function sharedBrickCoordinates(node: BoardNode) {
  if (node.type !== "machine" || node.data.machineItemId !== BRICKED_FURNACE || !node.data.spatialBuild?.group) return [];
  const state = node.data.spatialBuild;
  return geometry(BRICKED_FURNACE).filter((cell) => occupiedWall(state, cell))
    .map((cell) => brickKey(state, cell));
}

export function sharingPreview(node: StructureMachine, peer: StructureMachine, side: -1 | 1, all: readonly BoardNode[]) {
  if (node.id === peer.id || node.data.machineItemId !== BRICKED_FURNACE || peer.data.machineItemId !== BRICKED_FURNACE ||
    (node.board ?? "main") !== (peer.board ?? "main") || !node.data.pendingConstruction ||
    Object.keys(spatialSnapshot(node).cells).length || peer.data.pendingConstruction || peer.data.awaitingDevice ||
    (peer.data.aePatterns?.copies ?? 1) !== 1 || peer.data.sharedRecipes || (side !== -1 && side !== 1)) return;
  const target = spatialSnapshot(peer);
  if (Object.keys(target.cells).length !== 32) return;
  const group = target.group ?? peer.id;
  const column = (target.column ?? 0) + side * 2;
  if (Math.abs(column) > SHARING_SPAN || all.some((candidate) => candidate.type === "machine" &&
    (candidate.board ?? "main") === (node.board ?? "main") && candidate.data.spatialBuild?.group === group &&
    candidate.data.spatialBuild.column === column)) return;
  const present = new Set(all.flatMap(sharedBrickCoordinates));
  const state = { group, column };
  const cells = Object.fromEntries(geometry(BRICKED_FURNACE)
    .filter((cell) => cell.part >= 0 && (cell.x === (side === 1 ? 0 : 2) ||
      present.has(brickKey({ ...state, cells: {} }, cell))))
    .map((cell) => [cell.key, BRICKS]));
  return { state: { group, column, cells }, peerState: { ...target, group, column: target.column ?? 0 } };
}

function setConstruction(node: StructureMachine, state: SpatialBuild, completed: boolean): StructureMachine {
  const parts = constructionParts(node.data.machineItemId) ?? [];
  const paidParts: Record<string, number> = {};
  const installedStructure: Record<string, string> = {};
  for (const cell of structureCells(node.data.machineItemId, state)) {
    const item = state.cells[cell.key];
    if (!item) continue;
    paidParts[item] = (paidParts[item] ?? 0) + 1;
    installedStructure[parts[cell.part].id] = item;
  }
  return { ...node, data: activateImportedStack({
    ...node.data, spatialBuild: state, paidParts,
    pendingConstruction: completed ? undefined : Object.keys(paidParts).length ? paidParts : true,
    installedStructure: completed ? installedStructure : undefined,
    blastCoilId: completed && node.data.machineItemId === EBF_ITEM ? installedStructure[parts[1].id] : undefined,
  }) };
}

export function applySpatialAction(node: StructureMachine, all: readonly BoardNode[], bag: Inventory, action: SpatialAction) {
  const itemId = node.data.machineItemId;
  if (!supportsSpatialBuild(itemId) || node.data.awaitingDevice || (node.data.importedCopies ?? node.data.aePatterns?.copies ?? 1) !== 1 ||
    node.data.sharedRecipes || !action || typeof action !== "object") return "该机器无法使用三维搭建";
  const current = spatialSnapshot(node);
  const state: SpatialBuild = { ...current, cells: { ...current.cells } };
  if (action.kind === "share") {
    const peer = all.find((entry): entry is StructureMachine => entry.type === "machine" && entry.id === action.peer);
    const preview = peer && sharingPreview(node, peer, action.side, all);
    if (!preview || !peer) return "选中的炉墙无法共用";
    return { nodes: [setConstruction(node, preview.state, false),
      { ...peer, data: { ...peer.data, spatialBuild: preview.peerState } }], inventory: bag };
  }
  if (action.kind === "detach") {
    const retained = new Set(all.filter((entry) => entry.id !== node.id).flatMap(sharedBrickCoordinates));
    if (!node.data.pendingConstruction || !state.group ||
      sharedBrickCoordinates(node).some((key) => !retained.has(key))) return "已提交独占材料，无法解除共壁";
    return { nodes: [setConstruction(node, { cells: {} }, false)], inventory: bag };
  }
  const layout = structureCells(itemId, state);
  if (!node.data.pendingConstruction && (!node.data.spatialBuild && Object.keys(state.cells).length !== layout.length - 1 ||
    node.data.machineRecipe?.processing || all.some((entry) => entry.type === "ae" &&
      entry.data.ae.orders?.some((order) => orderUses(order, node.id)))))
    return "请等机器完成加工和订单，旧结构需有完整材料记录";
  const parts = constructionParts(itemId)!;
  if (action.kind === "swap-sites") {
    const first = layout.find((cell) => cell.key === action.first);
    const second = layout.find((cell) => cell.key === action.second);
    if (!first?.zone || !second?.zone || first.key === second.key ||
      !allowsRole(first, second.part) || !allowsRole(second, first.part)) return "这两个位置无法交换";
    state.roles = { ...state.roles, [first.key]: second.part, [second.key]: first.part };
    if (!meetsMinimums(structureCells(itemId, state))) return "交换后无法满足最低仓室数量";
    const a = state.cells[first.key], b = state.cells[second.key];
    if (b) state.cells[first.key] = b; else delete state.cells[first.key];
    if (a) state.cells[second.key] = a; else delete state.cells[second.key];
    return { nodes: [setConstruction(node, state, !node.data.pendingConstruction)], inventory: bag };
  }
  if (action.kind === "change-site") {
    const cell = layout.find((entry) => entry.key === action.key);
    if (!cell || !replaceableRoles(layout, cell).includes(action.part)) return "该位置无法更换，或原部件已达最低数量";
    const part = parts[action.part];
    if (action.itemId !== part.id && !part.options?.some(({ id }) => id === action.itemId)) return "不支持该部件型号";
    if (layout.some((entry) => entry.part === action.part && state.cells[entry.key] && state.cells[entry.key] !== action.itemId))
      return "同类部件须使用相同型号";
    let slots = bag.slots;
    const old = state.cells[cell.key];
    if (old) {
      const index = slots.findIndex((stack) => stack?.resource.id === action.itemId);
      const stock = slots[index];
      if (!stock) return "背包缺少替换部件";
      slots = slots.slice();
      slots[index] = stock.count === 1 ? null : { ...stock, count: stock.count - 1 };
      const refund = putInto(slots, { resource: { id: old, kind: "item", recipeCount: 0 }, count: 1 });
      if (refund.rest) return "背包空间不足，无法返还旧部件";
      slots = refund.slots;
      state.cells[cell.key] = action.itemId;
    }
    state.roles = { ...state.roles, [cell.key]: action.part };
    return { nodes: [setConstruction(node, state, !node.data.pendingConstruction)], inventory: { ...bag, slots } };
  }
  if (action.kind !== "place" && action.kind !== "fill") return "无效的搭建操作";
  if (!node.data.pendingConstruction) return "请通过调整结构更换已安装的部件";
  if (action.kind === "fill" && (!action.choices || typeof action.choices !== "object")) return "无效的搭建材料";
  const slots = bag.slots.slice();
  let changed = false;
  for (const cell of layout) {
    if (cell.part < 0 || state.cells[cell.key] || (action.kind === "place"
      ? action.key !== cell.key : action.part !== undefined && action.part !== cell.part)) continue;
    const part = parts[cell.part];
    const installed = layout.find((other) => other.part === cell.part && state.cells[other.key]);
    const selected = action.kind === "place" ? action.itemId : installed ? state.cells[installed.key] : action.choices[part.id] ?? part.id;
    if (typeof selected !== "string" || (part.id !== selected && !part.options?.some((option) => option.id === selected)) ||
      installed && state.cells[installed.key] !== selected) continue;
    const index = slots.findIndex((stack) => stack?.resource.id === selected);
    const hand = bag.held?.resource.id === selected && action.kind === "place" ? bag.held : null;
    const stack = hand ?? slots[index];
    if (!stack) continue;
    const rest = stack.count === 1 ? null : { ...stack, count: stack.count - 1 };
    if (hand) {
      return { nodes: [setConstruction(node, { ...state, cells: { ...state.cells, [cell.key]: selected } },
        Object.keys(state.cells).length + 1 === layout.length - 1)], inventory: { ...bag, held: rest } };
    }
    slots[index] = rest;
    state.cells[cell.key] = selected;
    changed = true;
  }
  if (!changed) return "背包里没有适合该位置的材料";
  return { nodes: [setConstruction(node, state, Object.keys(state.cells).length === layout.length - 1)], inventory: { ...bag, slots } };
}
