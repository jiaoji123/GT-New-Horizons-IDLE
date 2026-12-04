import type { Node, XYPosition } from "@xyflow/react";
import type { BoardNode } from "../node-types";
import type { FactoryNodeColorTag } from "../annotations/annotation-types";
import type { Wire } from "../../wires/model";
import { GT_NODE_COLORS } from "../annotations/node-colors";
import { BOARD_GRID } from "../../../original/board-grid";

export type GroupNode = Node<{
  title: string;
  color: FactoryNodeColorTag;
  collapsed: boolean;
  width: number;
  height: number;
}, "group-frame">;

const pad = 10;
export const groupStrip = 20;
export const groupSummaryWidth = 320;
export const groupMinimum = { width: 160, height: 80 };
export const groupInput = "group:in";
export const groupOutput = "group:out";
const groupColors = ["light_blue", "lime", "orange", "magenta", "yellow", "cyan", "pink", "purple",
  "scarlet", "emerald", "azure", "amber"] as const;

export const isGroup = (node: BoardNode): node is GroupNode & BoardNode => node.type === "group-frame";
export const groupSwatch = (color: FactoryNodeColorTag) => GT_NODE_COLORS[color]?.swatch ?? GT_NODE_COLORS.light_blue.swatch;
export const boardId = (node: Pick<BoardNode, "board">) => node.board ?? "main";
export const isRoutingObstacle = (node: BoardNode) =>
  !node.hidden && node.type !== "annotation" && (!isGroup(node) || node.data.collapsed);

export function groupMembers(nodes: readonly BoardNode[], ids: Iterable<string>) {
  const family = new Set(ids);
  const children = new Map<string, string[]>();
  for (const node of nodes) {
    if (!node.groupId) continue;
    const list = children.get(node.groupId) ?? [];
    list.push(node.id);
    children.set(node.groupId, list);
  }
  const queue = [...family];
  for (const parent of queue) {
    for (const child of children.get(parent) ?? []) {
      if (family.has(child)) continue;
      family.add(child);
      queue.push(child);
    }
  }
  return family;
}

export function groupParents(node: BoardNode, lookup: ReadonlyMap<string, BoardNode>) {
  const ancestors: Array<GroupNode & BoardNode> = [];
  const seen = new Set([node.id]);
  let parent = node.groupId;
  while (parent && !seen.has(parent)) {
    seen.add(parent);
    const group = lookup.get(parent);
    if (!group || !isGroup(group) || boardId(group) !== boardId(node)) break;
    ancestors.push(group);
    parent = group.groupId;
  }
  return ancestors;
}

export function nodeSize(node: BoardNode) {
  if (isGroup(node)) return node.data.collapsed
    ? { width: groupSummaryWidth, height: node.measured?.width === groupSummaryWidth ? node.measured.height ?? 60 : 60 }
    : { width: node.data.width, height: node.data.height };
  if (node.type === "annotation") return node.data.annotation.size;
  return { width: node.measured?.width ?? 300, height: node.measured?.height ?? 180 };
}

function frameFor(members: readonly BoardNode[]) {
  const left = Math.min(...members.map((node) => node.position.x)) - pad;
  const top = Math.min(...members.map((node) => node.position.y)) - pad - groupStrip;
  const right = Math.max(...members.map((node) => node.position.x + nodeSize(node).width)) + pad;
  const bottom = Math.max(...members.map((node) => node.position.y + nodeSize(node).height)) + pad;
  return { left, top, right, bottom };
}

export function fitGroups(nodes: BoardNode[]) {
  const groups = nodes.filter(isGroup);
  if (!groups.length) return nodes;
  const lookup = new Map(nodes.map((node) => [node.id, node]));
  const children = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.groupId) {
      const list = children.get(node.groupId) ?? [];
      list.push(node.id);
      children.set(node.groupId, list);
    }
  }
  const depths = new Map(groups.map((group) => [group.id, groupParents(group, lookup).length]));
  let changed = false;
  for (const original of groups.sort((a, b) => depths.get(b.id)! - depths.get(a.id)!)) {
    const members = (children.get(original.id) ?? []).map((id) => lookup.get(id)!);
    if (!members.length || original.data.collapsed) continue;
    const box = frameFor(members);
    const { x, y } = original.position;
    const left = Math.min(x, box.left), top = Math.min(y, box.top);
    const width = Math.ceil(Math.max(x + original.data.width, box.right) - left);
    const height = Math.ceil(Math.max(y + original.data.height, box.bottom) - top);
    if (x === left && y === top && width === original.data.width && height === original.data.height) continue;
    lookup.set(original.id, { ...original, position: { x: left, y: top }, data: { ...original.data, width, height } });
    changed = true;
  }
  return changed ? nodes.map((node) => lookup.get(node.id)!) : nodes;
}

export function createGroup(nodes: BoardNode[], ids: ReadonlySet<string>, id: string) {
  const lookup = new Map(nodes.map((node) => [node.id, node]));
  const selected = nodes.filter((node) => ids.has(node.id) && !groupParents(node, lookup).some((parent) => ids.has(parent.id)));
  if (!selected.length || selected.some((node) => boardId(node) !== boardId(selected[0]))) return nodes;
  const picked = new Set(selected.map((node) => node.id));
  const groups = nodes.filter((node) => isGroup(node) && boardId(node) === boardId(selected[0])).filter(isGroup);
  const parent = selected[0].groupId;
  const box = frameFor(selected);
  const x = Math.floor(box.left / BOARD_GRID) * BOARD_GRID, y = Math.floor(box.top / BOARD_GRID) * BOARD_GRID;
  const color = groupColors.find((tag) => groups.every((group) => group.data.color !== tag)) ?? groupColors[0];
  const group: BoardNode = { id, type: "group-frame", position: { x, y }, selected: true,
    board: selected[0].board, groupId: selected.every((node) => node.groupId === parent) ? parent : undefined,
    data: { title: "分组 " + (groups.length + 1), color, collapsed: false,
      width: Math.max(groupMinimum.width, Math.ceil(box.right - x)),
      height: Math.max(groupMinimum.height, Math.ceil(box.bottom - y)) } };
  return fitGroups([...nodes.map((node) => picked.has(node.id) ? { ...node, groupId: id, selected: false }
    : node.selected ? { ...node, selected: false } : node), group]);
}

export function groupUnder(node: BoardNode, position: XYPosition, nodes: readonly BoardNode[]) {
  const { width, height } = nodeSize(node);
  const x = position.x + width / 2, y = position.y + height / 2;
  const lookup = new Map(nodes.map((entry) => [entry.id, entry]));
  const hit = nodes.filter(isGroup).flatMap((group) => {
    if (boardId(group) !== boardId(node) || group.data.collapsed || group.id === node.id ||
        x < group.position.x || x > group.position.x + group.data.width ||
        y < group.position.y + groupStrip || y > group.position.y + group.data.height) return [];
    const parents = groupParents(group, lookup);
    if (parents.some((parent) => parent.data.collapsed || parent.id === node.id)) return [];
    return [{ group, depth: parents.length }];
  }).sort((a, b) => b.depth - a.depth || a.group.data.width * a.group.data.height - b.group.data.width * b.group.data.height);
  return hit[0]?.group.id;
}

export function collapsedOwners(nodes: readonly BoardNode[]) {
  const owners = new Map<string, string>();
  if (!nodes.some((node) => isGroup(node) && node.data.collapsed)) return owners;
  const lookup = new Map(nodes.map((node) => [node.id, node]));
  for (const node of nodes) {
    const parent = groupParents(node, lookup).filter((group) => group.data.collapsed).at(-1);
    if (parent) owners.set(node.id, parent.id);
  }
  return owners;
}

export function projectGroupWires(edges: readonly Wire[], owners: ReadonlyMap<string, string>) {
  return edges.flatMap((edge): Wire[] => {
    const source = owners.get(edge.source), target = owners.get(edge.target);
    if (!source && !target) return [edge];
    if ((source ?? edge.source) === (target ?? edge.target)) return [];
    return [{ ...edge, source: source ?? edge.source, target: target ?? edge.target,
      sourceHandle: source ? groupOutput : edge.sourceHandle, targetHandle: target ? groupInput : edge.targetHandle,
      reconnectable: false }];
  });
}

export function keepGroupMembersTogether(previous: BoardNode[], next: BoardNode[], moved: ReadonlySet<string>) {
  if (!moved.size || !previous.some((node) => isGroup(node) && moved.has(node.id))) return next;
  const before = new Map(previous.map((node) => [node.id, node]));
  const after = new Map(next.map((node) => [node.id, node]));
  return next.map((node) => {
    if (moved.has(node.id)) return node;
    const owner = groupParents(node, before).find((group) => moved.has(group.id));
    const newOwner = owner && after.get(owner.id);
    if (!owner || !newOwner) return node;
    const dx = newOwner.position.x - owner.position.x, dy = newOwner.position.y - owner.position.y;
    return dx || dy ? { ...node, position: { x: node.position.x + dx, y: node.position.y + dy } } : node;
  });
}
