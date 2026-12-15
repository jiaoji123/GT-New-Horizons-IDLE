import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Viewport } from "@xyflow/react";
import type { BoardNode } from "./node-types";

type LoadPlan = { ranks: Map<string, number>; cards: number };
const INITIAL_CARD_BATCH = 40;
const MAX_CARD_BATCH = 200;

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
  for (const node of nodes) {
    if (!node.hidden) buckets[priority(node)].push(node);
  }
  const ordered = buckets.flat();
  return {
    ranks: new Map(ordered.map((node, index) => [node.id, index])),
    cards: ordered.length,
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
  const [needsLoad] = useState(() => enabled && nodes.some((node) => !node.hidden));
  const [plan, setPlan] = useState<LoadPlan>();
  const [completed, setCompleted] = useState(0);
  const running = needsLoad && (!plan || completed < plan.cards);
  const previousBatch = useRef<{ started: number; size: number; commitTime?: number }>(undefined);
  const inputs = useRef({ nodes, view });
  inputs.current = { nodes, view };

  useLayoutEffect(() => {
    const batch = previousBatch.current;
    if (batch && completed) batch.commitTime ??= performance.now() - batch.started;
  }, [completed]);

  useEffect(() => {
    if (!running) return;
    const frame = requestAnimationFrame(() => {
      const { nodes, view } = inputs.current;
      const currentPlan = plan ?? cardLoadPlan(nodes, board.current, view);
      if (!plan) setPlan(currentPlan);
      const started = performance.now();
      const previous = previousBatch.current;
      let size = INITIAL_CARD_BATCH;
      if (previous) {
        const frameTime = started - previous.started;
        const commitTime = previous.commitTime ?? frameTime;
        // Fast commits can ramp up without counting the ordinary wait for vsync as render time.
        // A long frame still limits growth, including work done by observers after the commit.
        const scale = Math.min(2, 14 / Math.max(1, commitTime), 28 / Math.max(1, frameTime));
        size = Math.max(1, Math.min(MAX_CARD_BATCH, Math.round(previous.size * Math.max(0.5, scale))));
      }
      previousBatch.current = { started, size };
      setCompleted(Math.min(currentPlan.cards, completed + size));
    });
    return () => cancelAnimationFrame(frame);
  }, [running, plan, completed, board]);

  const renderedNodes = useMemo(() => running
    ? nodes.filter((node) => node.hidden || (plan?.ranks.get(node.id) ?? Infinity) < completed)
    : nodes, [running, nodes, plan, completed]);
  return {
    running,
    renderedNodes,
    completed,
    total: plan?.cards ?? nodes.reduce((total, node) => total + Number(!node.hidden), 0),
  };
}
