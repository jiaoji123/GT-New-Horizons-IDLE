import { chestById } from "../../factory/containers/chests/chests";
import { isManualWorkbench } from "../../factory/machines/machine-recipes";
import type { BoardNode } from "../../factory/board/node-types";

type PackNode = Extract<BoardNode, { type: "pack" }>;

export function factoryOwners(nodes: readonly BoardNode[]) {
  return new Map(nodes.flatMap((node) =>
    node.type === "pack" ? [[node.data.pack.boardId, node] as const] : [],
  ));
}

// The AE link keeps its real target. Only the canvas endpoint is projected through factory cards.
export function aeCanvasTarget(
  target: BoardNode,
  board: string,
  owners: ReadonlyMap<string, PackNode>,
): BoardNode | undefined {
  if (target.type === "chest" && chestById(target.data.chestId).patternOnly) return;
  if (target.type === "machine" && isManualWorkbench(target.data.machineItemId)) return;
  const seen = new Set<string>();
  let current = target;
  while ((current.board ?? "main") !== board) {
    const childBoard = current.board ?? "main";
    const owner = owners.get(childBoard);
    if (!owner || seen.has(childBoard)) return;
    seen.add(childBoard);
    current = owner;
  }
  return current;
}

export function aeTargetIds(nodes: readonly BoardNode[]) {
  return new Set(nodes.flatMap((node) =>
    node.type === "ae" ? node.data.ae.links.map((link) => link.target) : [],
  ));
}
