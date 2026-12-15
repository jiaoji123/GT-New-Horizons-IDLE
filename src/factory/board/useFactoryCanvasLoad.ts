import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Viewport } from "@xyflow/react";
import type { BoardNode } from "./node-types";

type LoadPlan = { ranks: Map<string, number>; cards: number };
const INITIAL_CARD_BATCH = 24;
const MAX_CARD_BATCH = 120;

function cardLoadPlan(nodes: BoardNode[], board: HTMLElement | null, view: Viewport): LoadPlan {
  const left = -view.x / view.zoom;
  const top = -view.y / view.zoom;
  const right = left + (board?.clientWidth ?? 0) / view.zoom;
  const bottom = top + (board?.clientHeight ?? 0) / view.zoom;
  const priority = (node: BoardNode) => {
    const { x, y } = node.position;
    const onscreen = x <= right && x + (node.measured?.width ?? 320) >= left &&
      y <= bottom && y + (node.measured?.height ?? 200) >= top;
    return (onscreen ? 0 : 2) + (node.type === "machine" ? 0 : 1);
  };
  const buckets: BoardNode[][] = [[], [], [], []];
  for (const node of nodes) buckets[priority(node)].push(node);
  const ordered = buckets.flat();
  return {
    ranks: new Map(ordered.map((node, index) => [node.id, index])),
    cards: nodes.length,
  };
}

export function useCanvasKeyboardLock(running: boolean) {
  useLayoutEffect(() => {
    if (!running) return;
    const block = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", block, true);
    window.addEventListener("keyup", block, true);
    return () => {
      window.removeEventListener("keydown", block, true);
      window.removeEventListener("keyup", block, true);
    };
  }, [running]);
}

export function useFactoryCanvasLoad(
  enabled: boolean,
  nodes: BoardNode[],
  board: RefObject<HTMLDivElement | null>,
  view: Viewport,
) {
  const [needsLoad] = useState(() => enabled && nodes.length > 0);
  const [plan, setPlan] = useState<LoadPlan>();
  const [completed, setCompleted] = useState(0);
  const running = needsLoad && (!plan || completed < plan.cards);
  const previousBatch = useRef<{ started: number; size: number }>(undefined);
  const inputs = useRef({ nodes, view });
  inputs.current = { nodes, view };

  useEffect(() => {
    if (!running) return;
    const frame = requestAnimationFrame(() => {
      const { nodes, view } = inputs.current;
      const currentPlan = plan ?? cardLoadPlan(nodes, board.current, view);
      if (!plan) setPlan(currentPlan);
      const started = performance.now();
      const previous = previousBatch.current;
      const size = previous
        ? Math.max(1, Math.min(MAX_CARD_BATCH, Math.round(previous.size * Math.max(0.5, Math.min(1.5, 22 / (started - previous.started))))))
        : INITIAL_CARD_BATCH;
      previousBatch.current = { started, size };
      setCompleted(Math.min(currentPlan.cards, completed + size));
    });
    return () => cancelAnimationFrame(frame);
  }, [running, plan, completed, board]);

  const renderedNodes = useMemo(() => running
    ? nodes.filter((node) => (plan?.ranks.get(node.id) ?? Infinity) < completed)
    : nodes, [running, nodes, plan, completed]);
  return {
    running,
    renderedNodes,
    completed,
    total: plan?.cards ?? nodes.length,
  };
}
