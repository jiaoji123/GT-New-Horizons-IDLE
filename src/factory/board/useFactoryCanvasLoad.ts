import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useNodesInitialized, type Viewport } from "@xyflow/react";
import type { BoardNode } from "./node-types";

type LoadPlan = { ranks: Map<string, number>; machines: number; cards: number; wires: number };
type Progress = { cards: number; wires: number };

function cardLoadPlan(nodes: BoardNode[], wires: number, board: HTMLElement | null, view: Viewport): LoadPlan {
  const left = -view.x / view.zoom;
  const top = -view.y / view.zoom;
  const right = left + (board?.clientWidth ?? 0) / view.zoom;
  const bottom = top + (board?.clientHeight ?? 0) / view.zoom;
  const priority = (node: BoardNode) => {
    const { x, y } = node.position;
    const onscreen = x <= right && x + (node.measured?.width ?? 320) >= left &&
      y <= bottom && y + (node.measured?.height ?? 200) >= top;
    return (node.type === "machine" ? 0 : 2) + (onscreen ? 0 : 1);
  };
  const buckets: BoardNode[][] = [[], [], [], []];
  for (const node of nodes) buckets[priority(node)].push(node);
  const ordered = buckets.flat();
  return {
    ranks: new Map(ordered.map((node, index) => [node.id, index])),
    machines: nodes.filter((node) => node.type === "machine").length,
    cards: nodes.length,
    wires,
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
  wires: number,
  board: RefObject<HTMLDivElement | null>,
  view: Viewport,
) {
  const [running, setRunning] = useState(() => enabled && (nodes.length > 0 || wires > 0));
  const [plan, setPlan] = useState<LoadPlan>();
  const [progress, setProgress] = useState<Progress>({ cards: 0, wires: 0 });
  const mountsReady = useNodesInitialized();
  const [allowEstimatedRoutes, setAllowEstimatedRoutes] = useState(false);
  const previousBatch = useRef<{ started: number; size: number; stage: "cards" | "wires" }>(undefined);
  const inputs = useRef({ nodes, wires, view });
  inputs.current = { nodes, wires, view };

  useEffect(() => {
    if (!running) return;
    if (plan && progress.cards === plan.cards && plan.wires && progress.wires === 0 &&
      !mountsReady && !allowEstimatedRoutes) {
      // A card without a measured box can still use the router's default estimate.
      const fallback = window.setTimeout(() => setAllowEstimatedRoutes(true), 200);
      return () => window.clearTimeout(fallback);
    }
    const frame = requestAnimationFrame(() => {
      if (!plan) {
        const { nodes, wires, view } = inputs.current;
        setPlan(cardLoadPlan(nodes, wires, board.current, view));
        return;
      }
      const stage = progress.cards < plan.cards ? "cards" : "wires";
      const limit = stage === "cards"
        ? progress.cards < plan.machines ? plan.machines : plan.cards
        : plan.wires;
      if (progress[stage] >= limit) {
        setRunning(false);
        return;
      }
      const started = performance.now();
      const previous = previousBatch.current;
      const initial = stage === "cards" ? 12 : 16;
      const max = stage === "cards" ? 36 : 64;
      const frameBudget = stage === "cards" ? 22 : 32;
      const size = previous?.stage === stage
        ? Math.max(1, Math.min(max, Math.round(previous.size * Math.max(0.5, Math.min(1.5, frameBudget / (started - previous.started))))))
        : initial;
      previousBatch.current = { started, size, stage };
      setProgress({ ...progress, [stage]: Math.min(limit, progress[stage] + size) });
    });
    return () => cancelAnimationFrame(frame);
  }, [running, plan, progress, mountsReady, allowEstimatedRoutes, board]);

  const renderedNodes = useMemo(() => running
    ? nodes.filter((node) => (plan?.ranks.get(node.id) ?? Infinity) < progress.cards)
    : nodes, [running, nodes, plan, progress.cards]);
  const machines = !!plan && plan.machines > 0 && (progress.cards < plan.machines || plan.cards === plan.machines && !plan.wires);
  const cards = !!plan && (progress.cards < plan.cards || !plan.wires);
  const stage = !plan ? "准备画布" : machines ? "机器卡" : cards ? "容器与其他卡片" : "连线";
  return {
    running,
    renderedNodes,
    wireLimit: running ? progress.wires : Infinity,
    stage,
    stageCompleted: !plan ? 0 : machines ? progress.cards
      : cards ? progress.cards - plan.machines : progress.wires,
    stageTotal: !plan ? 1 : machines ? plan.machines
      : cards ? plan.cards - plan.machines : plan.wires,
    completed: progress.cards + progress.wires,
    total: plan ? plan.cards + plan.wires : nodes.length + wires,
  };
}
