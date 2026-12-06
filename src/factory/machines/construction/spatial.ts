import type { BoardMembership, BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import type { Inventory } from "../../../inventory/model";
import { EBF_ITEM } from "../../energy/model";
import { putInto } from "../../containers/chests/chest-transfer";
import { activateImportedStack } from "../imported-stack";
import { constructionParts } from "./construction";
import { orderUses } from "../../../ae/crafting/assembler";

export const DISTILLATION_TOWER = "gregtech:gt.blockmachines@1126";
export const BRICKED_FURNACE = "gregtech:gt.blockmachines@140";
export const OPEN_SPATIAL_CONSTRUCTION = "fzgtnh:open-spatial-construction";
const SHARING_SPAN = 64;
type StructureMachine = MachineNode & BoardMembership;
export const supportsSpatialBuild = (id?: string) => id === BRICKED_FURNACE || id === EBF_ITEM || id === DISTILLATION_TOWER;
export type StructureCell = { x: number; y: number; z: number; key: string; part: number; zone?: "top" | "bottom" | "tower-base" | "tower-output" };
export type SpatialVector = [number, number, number];
export type SpatialPose = { offset: SpatialVector; turns: SpatialVector };
export type SpatialBuild = { cells: Record<string, string>; group?: string; column?: number; roles?: Record<string, number>; pose?: SpatialPose; brickLayout?: 2; height?: number };
export type SpatialAction =
  | { kind: "place"; key: string; itemId: string }
  | { kind: "fill"; choices: Record<string, string>; part?: number }
  | { kind: "change-site"; key: string; part: number; itemId: string }
  | { kind: "height"; height: number }
  | { kind: "pose"; pose: SpatialPose }
  | { kind: "swap-sites"; first: string; second: string };

const shapes = {
  [BRICKED_FURNACE]: [["ccc", "ccc", "ccc"], ["c~c", "clc", "ccc"], ["ccc", "clc", "ccc"], ["ccc", "c-c", "ccc"]],
  [EBF_ITEM]: [["b~b", "bbb", "bbb"], ["CCC", "C-C", "CCC"], ["CCC", "C-C", "CCC"], ["fff", "fmf", "fff"]],
};
const ebfParts: Record<string, number> = { "0,0,0": 2, "0,0,1": 4, "2,0,1": 5, "0,0,2": 6, "2,0,2": 7, "1,3,0": 3 };
const templates = Object.fromEntries(Object.entries(shapes).map(([id, layers]) => [id,
  layers.flatMap((layer, y) => layer.flatMap((row, z) => Array.from(row, (marker, x): StructureCell => {
    const key = [x, y, z].join(",");
    return { x, y, z, key, part: marker === "~" ? -1 : marker === "C" ? 1 :
      marker === "m" ? 8 : marker === "-" || marker === "l" ? -2 : ebfParts[id === EBF_ITEM ? key : ""] ?? 0,
      ...(marker === "b" ? { zone: "bottom" as const } : marker === "f" ? { zone: "top" as const } : {}) };
  }))),
]));

const towerSizes = Array.from({ length: 10 }, (_, index) => {
  const height = index + 3;
  return Array.from({ length: height * 9 }, (_, i): StructureCell => {
    const x = i % 3, y = Math.floor(i / 9), z = Math.floor(i / 3) % 3;
    const key = [x, y, z].join(",");
    if (!y) return { x, y, z, key, zone: "tower-base",
      part: [1, -1, 2, 0, 0, 0, 4, 0, 5][i] };
    if (x === 1 && z === 1) return { x, y, z, key, part: y === height - 1 ? 0 : -2 };
    return { x, y, z, key, zone: "tower-output", part: x === 0 && z === 0 ? 3 : 0 };
  });
});
const validTowerHeight = (height: number) => Number.isInteger(height) && height >= 3 && height <= 12;
const template = (id?: string, state?: SpatialBuild) => id === DISTILLATION_TOWER
  ? towerSizes[(state?.height ?? 3) - 3] ?? [] : templates[id ?? ""] ?? [];
const geometry = (id?: string, state?: SpatialBuild) => template(id, state).filter(({ part }) => part !== -2);
const own = (object: object, key: string) => Object.hasOwn(object, key);
export function structureCells(id?: string, state?: SpatialBuild) {
  const cells = geometry(id, state);
  return state?.roles ? cells.map((cell) => own(state.roles!, cell.key) ? { ...cell, part: state.roles![cell.key] } : cell) : cells;
}

function roleOptions(cell: StructureCell) {
  switch (cell.zone) {
    case "tower-base": return [0, 1, 2, 4, 5, 6];
    case "tower-output": return [0, 3, 4, 5];
    case "top": return [0, 3];
    case "bottom": return [0, 2, 3, 4, 5, 6, 7];
    default: return [cell.part];
  }
}
const allowsRole = (cell: StructureCell, part: number) => cell.part !== -1 && roleOptions(cell).includes(part);
function towerMinimums(layout: StructureCell[]) {
  const height = 1 + Math.max(...layout.map(({ y }) => y));
  return layout.filter(({ part }) => part === 0).length >= 7 * height - 5 &&
    layout.some(({ part }) => part === 1) && layout.some(({ part }) => part === 5) &&
    layout.filter(({ part }) => part === 4).length === 1 &&
    Array.from({ length: height - 1 }, (_, i) => i + 1).every((level) =>
      layout.some(({ y, part }) => y === level && part === 3));
}
// GT5U checkMachine requires energy, maintenance and any input/output.
const meetsMinimums = (layout: StructureCell[]) =>
  layout.some(({ part }) => part === 7) &&
  layout.some(({ part }) => part === 2 || part === 4) &&
  layout.some(({ part }) => part === 3 || part === 5) &&
  layout.filter(({ part }) => part === 6).length === 1;

export function replaceableRoles(layout: StructureCell[], cell: StructureCell) {
  if (!cell.zone) return [];
  if (cell.part < 0) return [];
  const valid = cell.zone.startsWith("tower") ? towerMinimums : meetsMinimums;
  return roleOptions(cell).filter((part) => part !== cell.part &&
    valid(layout.map((entry) => entry.key === cell.key ? { ...entry, part } : entry)));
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
  return { cells, ...(node.data.machineItemId === BRICKED_FURNACE ? { brickLayout: 2 as const } : {}) };
}

export function migrateBrickSpatialLayout(node: MachineNode): MachineNode {
  const state = node.data.spatialBuild;
  if (node.data.machineItemId !== BRICKED_FURNACE || !state || state.brickLayout !== undefined ||
      !state.cells || typeof state.cells !== "object" || Array.isArray(state.cells)) return node;
  const cells = { ...state.cells };
  // The old model put the controller one layer too low and filled the wrong cavity.
  const moves = [["1,1,0", "1,0,0"], ["1,2,1", "1,0,1"]];
  for (const [from, to] of moves) {
    if (!own(cells, from) || own(cells, to)) continue;
    cells[to] = cells[from];
    delete cells[from];
  }
  return { ...node, data: { ...node.data, spatialBuild: { ...state, cells, brickLayout: 2 } } };
}

export function validSpatialBuild(state: unknown, id?: string) {
  if (!state || typeof state !== "object" || Array.isArray(state) || !supportsSpatialBuild(id)) return false;
  const { cells, roles, group, column, pose, brickLayout, height } = state as SpatialBuild;
  if (!cells || typeof cells !== "object" || Array.isArray(cells)) return false;
  if (height !== undefined && (id !== DISTILLATION_TOWER || !validTowerHeight(height))) return false;
  if (brickLayout !== undefined && (id !== BRICKED_FURNACE || brickLayout !== 2)) return false;
  if (group !== undefined && (typeof group !== "string" || !group || group.length > 200)) return false;
  if (pose !== undefined && (!group || column !== undefined || !validPose(pose))) return false;
  if (pose === undefined && (group ? id !== BRICKED_FURNACE || !Number.isInteger(column) ||
    Math.abs(column!) > SHARING_SPAN || column! % 2 !== 0 : column !== undefined)) return false;
  if (roles !== undefined && (id !== EBF_ITEM && id !== DISTILLATION_TOWER || !roles || typeof roles !== "object" || Array.isArray(roles))) return false;
  const base = geometry(id, state as SpatialBuild);
  if (roles && Object.entries(roles).some(([key, part]) => {
    const cell = base.find((entry) => entry.key === key);
    return !cell?.zone || !allowsRole(cell, part);
  })) return false;
  const layout = structureCells(id, state as SpatialBuild);
  const parts = constructionParts(id) ?? [];
  if (id === DISTILLATION_TOWER && !towerMinimums(layout)) return false;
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
  if (progress === undefined) return installed === geometry(id, state).length - 1;
  if (installed >= geometry(id, state).length - 1) return false;
  if (progress === true) return installed === 0;
  if (!progress || typeof progress !== "object" || Array.isArray(progress)) return false;
  const entries = Object.entries(progress);
  return entries.length === Object.keys(counts).length && entries.every(([item, count]) => counts[item] === count);
}

function validPose(pose: SpatialPose) {
  const vector = (value: SpatialVector, min: number, max: number) =>
    Array.isArray(value) && value.length === 3 && value.every((n) => Number.isInteger(n) && n >= min && n <= max);
  return !!pose && vector(pose.offset, -SHARING_SPAN, SHARING_SPAN) && vector(pose.turns, 0, 3);
}

export function spatialPose(state: SpatialBuild): SpatialPose {
  return state.pose ?? { offset: [state.column ?? 0, 0, 0], turns: [0, 0, 0] };
}

export function rotateSpatialVector([x, y, z]: SpatialVector, turns: SpatialVector): SpatialVector {
  for (let n = 0; n < turns[0]; n++) [y, z] = [-z, y];
  for (let n = 0; n < turns[1]; n++) [x, z] = [z, -x];
  for (let n = 0; n < turns[2]; n++) [x, y] = [-y, x];
  return [x, y, z];
}

export function rotateSpatialTurns(turns: SpatialVector, axis: number): SpatialVector {
  const next: SpatialVector = [0, 0, 0];
  next[axis] = 1;
  const basis: SpatialVector[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const expected = basis.map((vector) => rotateSpatialVector(rotateSpatialVector(vector, turns), next));
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 4; z++) {
    const candidate: SpatialVector = [x, y, z];
    if (basis.every((vector, index) =>
      rotateSpatialVector(vector, candidate).every((component, i) => component === expected[index][i]))) return candidate;
  }
  return turns;
}

export function spatialPosition({ x, y, z }: Pick<StructureCell, "x" | "y" | "z">, state: SpatialBuild): SpatialVector {
  const { offset, turns } = spatialPose(state);
  const point = rotateSpatialVector([x - 1, y, z], turns);
  return [point[0] + 1 + offset[0], point[1] + offset[1], point[2] + offset[2]];
}

const sameBoard = (a: StructureMachine, b: StructureMachine) => (a.board ?? "main") === (b.board ?? "main");
const worldKey = (cell: Pick<StructureCell, "x" | "y" | "z">, state: SpatialBuild) => spatialPosition(cell, state).join(",");

export function spatialNeighbors(node: StructureMachine, all: readonly BoardNode[]) {
  const group = node.data.spatialBuild?.group;
  return group ? all.filter((peer): peer is StructureMachine => peer.type === "machine" && peer.id !== node.id &&
    sameBoard(node, peer) && peer.data.spatialBuild?.group === group) : [];
}

// Machine definitions opt in passive roles. Ports and controllers own runtime state.
const sharedRoles: Record<string, readonly number[]> = {
  [BRICKED_FURNACE]: [0],
  [EBF_ITEM]: [0, 1],
  [DISTILLATION_TOWER]: [0],
};
const shareable = (id: string | undefined, cell: StructureCell) => sharedRoles[id ?? ""]?.includes(cell.part) ?? false;
const blockKey = (node: StructureMachine, state: SpatialBuild, cell: StructureCell, item: string) =>
  JSON.stringify([node.board ?? "main", state.group, worldKey(cell, state), item]);

export function groupedStructureBlocks(node: BoardNode) {
  if (node.type !== "machine" || !node.data.spatialBuild?.group) return [];
  const state = node.data.spatialBuild;
  return structureCells(node.data.machineItemId, state).flatMap((cell) => {
    const item = state.cells[cell.key];
    return item && shareable(node.data.machineItemId, cell) ? [{ key: blockKey(node, state, cell, item), item, part: cell.part }] : [];
  });
}

export function sharedInstalledPart(node: StructureMachine, part: number, all: readonly BoardNode[]) {
  const installed = new Set(groupedStructureBlocks(node).filter((block) => block.part === part).map(({ key }) => key));
  return installed.size > 0 &&
    spatialNeighbors(node, all).some((peer) => groupedStructureBlocks(peer).some(({ key }) => installed.has(key)));
}

function ruleCells(id: string | undefined, state: SpatialBuild) {
  return [...structureCells(id, state), ...template(id, state).filter(({ part }) => part === -2)];
}

export function spatialOverlap(node: StructureMachine, state: SpatialBuild, all: readonly BoardNode[], requestedCoil?: string) {
  const shared: Record<string, string> = {};
  const blocked = new Set<string>();
  let cavityConflict = false;
  const neighbors = spatialNeighbors(node, all);
  if (!neighbors.length) return { shared, blocked, cavityConflict };
  const layout = ruleCells(node.data.machineItemId, state);
  const parts = constructionParts(node.data.machineItemId) ?? [];
  const installedCoil = node.data.machineItemId === EBF_ITEM ? layout.map((cell) => cell.part === 1 ? state.cells[cell.key] : undefined).find(Boolean) : undefined;
  const occupied = new Map<string, Array<{ cell: StructureCell; item?: string; shareable: boolean }>>();
  for (const peer of neighbors) {
    const peerState = spatialSnapshot(peer);
    if (peer.data.pendingConstruction && !Object.keys(peerState.cells).length) continue;
    for (const cell of ruleCells(peer.data.machineItemId, peerState)) {
      const key = worldKey(cell, peerState);
      const claim = { cell, item: peerState.cells[cell.key], shareable: shareable(peer.data.machineItemId, cell) };
      const entries = occupied.get(key);
      if (entries) entries.push(claim);
      else occupied.set(key, [claim]);
    }
  }
  const coilMatches = new Map<string, string>();
  for (const cell of layout) {
    const claims = occupied.get(worldKey(cell, state));
    if (!claims) continue;
    if (cell.part === -2) {
      // Neither current template plans a solid or fluid item in its cavity.
      if (claims.some((claim) => claim.cell.part !== -2)) cavityConflict = true;
      continue;
    }
    const part = parts[cell.part];
    const item = claims[0].item;
    if (!part || !shareable(node.data.machineItemId, cell) || !item ||
        (part.id !== item && !part.options?.some((option) => option.id === item)) ||
        (state.cells[cell.key] && state.cells[cell.key] !== item) ||
        claims.some((claim) => !claim.shareable || claim.item !== item)) {
      blocked.add(cell.key);
      continue;
    }
    if (node.data.machineItemId === EBF_ITEM && cell.part === 1) coilMatches.set(cell.key, item);
    else shared[cell.key] = item;
  }
  const coilKinds = new Set(coilMatches.values());
  const coil = installedCoil ?? requestedCoil;
  for (const [key, item] of coilMatches) {
    if (coilKinds.size > 1 || (coil && coil !== item)) blocked.add(key);
    else shared[key] = item;
  }
  return { shared, blocked, cavityConflict };
}

export function attachSpatialMachine(node: StructureMachine, peer: BoardNode | undefined, all: readonly BoardNode[]) {
  if (peer?.type !== "machine" || !node.data.pendingConstruction || !supportsSpatialBuild(node.data.machineItemId) ||
    node.data.machineItemId !== peer.data.machineItemId || !sameBoard(node, peer) || peer.data.pendingConstruction ||
    peer.data.awaitingDevice || peer.data.sharedRecipes || (peer.data.aePatterns?.copies ?? 1) !== 1) return;
  const target = spatialSnapshot(peer);
  if (!validSpatialProgress(target, undefined, peer.data.machineItemId)) return;
  const group = target.group ?? peer.id;
  const attached = { ...peer, data: { ...peer.data, spatialBuild: target.group ? target :
    { ...target, group, pose: spatialPose(target) } } };
  const world = all.map((entry) => entry.id === peer.id ? attached : entry);
  const origin = spatialPose(target);
  const candidates: SpatialVector[] = [[2, 0, 0], [-2, 0, 0], [0, 0, 2], [0, 0, -2], [0, 3, 0], [0, -3, 0],
    [3, 0, 0], [-3, 0, 0], [0, 0, 3], [0, 0, -3], [0, 4, 0], [0, -4, 0]];
  for (const [x, y, z] of candidates) {
    const pose: SpatialPose = { turns: [...origin.turns], offset: [origin.offset[0] + x, origin.offset[1] + y, origin.offset[2] + z] };
    if (!validPose(pose)) continue;
    const state: SpatialBuild = { cells: {}, group, pose,
      ...(node.data.machineItemId === DISTILLATION_TOWER ? { height: target.height ?? 3 } : {}),
      ...(node.data.machineItemId === BRICKED_FURNACE ? { brickLayout: 2 } : {}) };
    const next = setConstruction(node, state, false);
    const overlap = spatialOverlap(next, state, world);
    if (!overlap.blocked.size && !overlap.cavityConflict) return { node: next, peer: attached };
  }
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
  if (action.kind === "height") {
    if (itemId !== DISTILLATION_TOWER || !node.data.pendingConstruction || Object.keys(state.cells).length ||
        !validTowerHeight(action.height)) return "只能在提交前调整蒸馏塔高度";
    return { nodes: [setConstruction(node, { ...state, height: action.height, roles: undefined }, false)], inventory: bag };
  }
  if (action.kind === "pose") {
    if (itemId === DISTILLATION_TOWER && validPose(action.pose) &&
        rotateSpatialVector([0, 1, 0], action.pose.turns)[1] !== 1) return "蒸馏塔必须直立";

    if (!node.data.pendingConstruction || !state.group || Object.keys(state.cells).length || !validPose(action.pose))
      return "已提交材料后无法移动，或超出搭建范围";
    return { nodes: [setConstruction(node, { ...state, column: undefined, pose: action.pose }, false)], inventory: bag };
  }
  const layout = structureCells(itemId, state);
  const parts = constructionParts(itemId)!;
  const requestedCoil = action.kind === "fill" ? action.choices?.[parts[1]?.id] :
    action.kind === "place" && layout.some((cell) => cell.key === action.key && cell.part === 1) ? action.itemId : undefined;
  const overlap = spatialOverlap(node, state, all, requestedCoil);
  if (overlap.blocked.size || overlap.cavityConflict) return "结构与相邻机器冲突，请先移动或旋转";
  if (!node.data.pendingConstruction && (!node.data.spatialBuild && Object.keys(state.cells).length !== layout.length - 1 ||
    node.data.machineRecipe?.processing || all.some((entry) => entry.type === "ae" &&
      entry.data.ae.orders?.some((order) => orderUses(order, node.id)))))
    return "请等机器完成加工和订单，旧结构需有完整材料记录";
  const isShared = (cell: StructureCell) => Object.hasOwn(overlap.shared, cell.key);

  if (action.kind === "swap-sites") {
    const first = layout.find((cell) => cell.key === action.first);
    const second = layout.find((cell) => cell.key === action.second);
    if (!first?.zone || !second?.zone || first.key === second.key || isShared(first) || isShared(second) ||
      !allowsRole(first, second.part) || !allowsRole(second, first.part)) return "这两个位置无法交换";
    state.roles = { ...state.roles, [first.key]: second.part, [second.key]: first.part };
    const valid = itemId === DISTILLATION_TOWER ? towerMinimums : meetsMinimums;
    if (!valid(structureCells(itemId, state))) return "交换后无法满足最低仓室数量";
    const a = state.cells[first.key], b = state.cells[second.key];
    if (b) state.cells[first.key] = b; else delete state.cells[first.key];
    if (a) state.cells[second.key] = a; else delete state.cells[second.key];
    return { nodes: [setConstruction(node, state, !node.data.pendingConstruction)], inventory: bag };
  }
  if (action.kind === "change-site") {
    const cell = layout.find((entry) => entry.key === action.key);
    if (!cell || isShared(cell) || !replaceableRoles(layout, cell).includes(action.part)) return "该位置无法更换，或原部件已达最低数量";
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
  for (const [key, item] of Object.entries(overlap.shared)) {
    if (!state.cells[key]) { state.cells[key] = item; changed = true; }
  }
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
