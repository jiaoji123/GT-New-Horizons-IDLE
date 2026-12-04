import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { isEditableKeyboardTarget } from "../../../original/keyboard";
import type { BoardNode } from "../node-types";

function isDecoration(node: BoardNode): node is Extract<BoardNode, { type?: "annotation" | "group-frame" }> {
  return node.type === "annotation" || node.type === "group-frame";
}

type Snapshot = {
  decorations: BoardNode[];
  cards: Map<string, Pick<BoardNode, "position" | "groupId">>;
};

function snapshot(nodes: readonly BoardNode[]): Snapshot {
  const decorations: BoardNode[] = [], cards: Snapshot["cards"] = new Map();
  for (const node of nodes) {
    if (isDecoration(node)) decorations.push(node);
    else cards.set(node.id, { position: node.position, groupId: node.groupId });
  }
  return { decorations, cards };
}

function positionEquals(a: BoardNode["position"], b: BoardNode["position"]) {
  return a.x === b.x && a.y === b.y;
}

function sameLayout(a: Snapshot, b: Snapshot) {
  if (a.decorations.length !== b.decorations.length || a.decorations.some((node, index) => {
    const other = b.decorations[index];
    return node.id !== other.id || node.data !== other.data || node.groupId !== other.groupId ||
      !positionEquals(node.position, other.position);
  })) return false;
  for (const [id, card] of a.cards) {
    const other = b.cards.get(id);
    if (other && (card.groupId !== other.groupId || (card.groupId && !positionEquals(card.position, other.position)))) return false;
  }
  return true;
}

/** Canvas-only history. Machine creation/deletion and inventory operations stay owned by the game. */
export function useDecorationHistory(nodes: readonly BoardNode[], board: string, blocked: boolean, dragging: boolean,
  setNodes: Dispatch<SetStateAction<BoardNode[]>>) {
  const history = useRef<{ board: string; latest?: Snapshot; past: Snapshot[]; future: Snapshot[]; applying: boolean }>({
    board, past: [], future: [], applying: false,
  });
  useEffect(() => {
    const state = history.current;
    if (board !== state.board) history.current = { board, past: [], future: [], applying: false };
    if (blocked || dragging) return;
    const current = history.current;
    const next = snapshot(nodes);
    const previous = current.latest;
    current.latest = next;
    if (current.applying) { current.applying = false; return; }
    if (!previous) return;
    if (previous.cards.size !== next.cards.size || [...previous.cards.keys()].some((id) => !next.cards.has(id))) {
      current.past = [];
      current.future = [];
    } else if (!sameLayout(previous, next)) {
      current.past = [...current.past.slice(-39), previous];
      current.future = [];
    }
  }, [nodes, board, blocked, dragging]);

  useEffect(() => {
    if (blocked || dragging) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey) ||
          isEditableKeyboardTarget(event.target) || document.querySelector('[role="dialog"]')) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const undo = key === "z" && !event.shiftKey;
      const current = history.current;
      const source = undo ? current.past : current.future;
      const destination = undo ? current.future : current.past;
      const target = source.pop();
      if (!target || !current.latest) return;
      event.preventDefault();
      event.stopPropagation();
      const from = current.latest;
      destination.push(from);
      current.applying = true;
      setNodes((nodes) => {
        const next = nodes.flatMap((node) => {
          if ((node.board ?? "main") !== board) return [node];
          if (isDecoration(node)) return [];
          const after = target.cards.get(node.id), before = from.cards.get(node.id);
          if (!after || !before || (!after.groupId && !before.groupId)) return [node];
          return [{ ...node, position: after.position, groupId: after.groupId }];
        });
        return [...next, ...target.decorations];
      });
    };
    window.addEventListener("keydown", keydown, true);
    return () => window.removeEventListener("keydown", keydown, true);
  }, [board, blocked, dragging, setNodes]);
}
