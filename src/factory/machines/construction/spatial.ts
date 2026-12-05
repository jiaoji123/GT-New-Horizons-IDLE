import type { BoardMembership, BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import type { Inventory } from "../../../inventory/model";
import { EBF_ITEM } from "../../energy/model";
import { putInto } from "../../containers/chests/chest-transfer";
import { activateImportedStack } from "../imported-stack";
import { constructionParts } from "./construction";

export const BRICKED_FURNACE = "gregtech:gt.blockmachines@140";
const BRICKS = "gregtech:gt.blockcasings4@15";
const SHARING_SPAN = 64;
type StructureMachine = MachineNode & BoardMembership;
export const supportsSpatialBuild = (id?: string) => id === BRICKED_FURNACE || id === EBF_ITEM;
export type StructureCell = { x: number; y: number; z: number; key: string; part: number; zone?: "top" | "bottom" };
export type SpatialBuild = { cells: Record<string, string>; group?: string; column?: number; roles?: Record<string, number> };
export type SpatialAction =
  | { kind: "place"; key: string; itemId: string }
  | { kind: "fill"; choices: Record<string, string> }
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
    const zone = base.find((cell) => cell.key === key)?.zone;
    return !zone || !base.some((cell) => cell.zone === zone && cell.part === part);
  })) return false;
  const layout = structureCells(id, state as SpatialBuild);
  const parts = constructionParts(id) ?? [];
  if (parts.some((part, index) => layout.filter((cell) => cell.part === index).length !== part.count)) return false;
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
  if (action.kind === "swap-sites") {
    const first = layout.find((cell) => cell.key === action.first);
    const second = layout.find((cell) => cell.key === action.second);
    if (!node.data.pendingConstruction || !first?.zone || first.zone !== second?.zone ||
      state.cells[first.key] || state.cells[second.key]) return "只能交换同一区域的两个空位";
    state.roles = { ...state.roles, [first.key]: second.part, [second.key]: first.part };
    return { nodes: [setConstruction(node, state, false)], inventory: bag };
  }
  if (action.kind !== "place" && action.kind !== "fill") return "无效的搭建操作";
  if (!node.data.pendingConstruction) return "请通过调整结构更换已安装的部件";
  if (action.kind === "fill" && (!action.choices || typeof action.choices !== "object")) return "无效的搭建材料";
  const parts = constructionParts(itemId)!;
  const slots = bag.slots.slice();
  let changed = false;
  for (const cell of layout) {
    if (cell.part < 0 || state.cells[cell.key] || action.kind === "place" && action.key !== cell.key) continue;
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
