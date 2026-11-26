import { useEffect, type RefObject } from "react";
import { useReactFlow } from "@xyflow/react";
import type { BoardNode } from "../board/node-types";
import { readPort, type Wire } from "./model";
import { useBoardDisplay } from "../board/display-settings";

export function PortFlowHighlight({ boardRef }: { boardRef: RefObject<HTMLDivElement | null> }) {
  const { getEdges, getNode } = useReactFlow<BoardNode, Wire>();

  const { hiddenWires } = useBoardDisplay();

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const slotSelector = ".cc-row[data-port]";
    const lit = new Set<Element>();
    const clear = () => {
      for (const element of lit) element.removeAttribute("data-port-flow-lit");
      lit.clear();
    };
    function slot(target: EventTarget | null) {
      return target instanceof Element ? target.closest(slotSelector) : null;
    }
    function enter(event: PointerEvent) {
      const row = slot(event.target);
      if (!row || row === slot(event.relatedTarget)) return;
      clear();
      if (event.buttons) return;
      const nodeId = row.closest(".react-flow__node")?.getAttribute("data-id");
      const handle = row.querySelector(".react-flow__handle")?.getAttribute("data-handleid");
      if (!nodeId || !handle) return;
      const upstream = row.getAttribute("data-side") === "input";
      const edgesByNode = new Map<string, Wire[]>();
      for (const edge of getEdges()) {
        const id = upstream ? edge.target : edge.source;
        const edges = edgesByNode.get(id);
        if (edges) edges.push(edge);
        else edgesByNode.set(id, [edge]);
      }
      const queue = [nodeId];
      const walked = new Set(queue);
      const mark = (element: Element | null) => {
        if (!element) return;
        lit.add(element);
        element.setAttribute("data-port-flow-lit", "");
      };
      // Follow the exact recipe port, then walk through drawers in the same direction.
      for (let index = 0; index < queue.length; index++) {
        for (const edge of edgesByNode.get(queue[index]) ?? []) {
          if (index === 0 && (upstream ? edge.targetHandle : edge.sourceHandle) !== handle) continue;
          if (hiddenWires.length) {
            const kind = readPort(getNode(edge.source), edge.sourceHandle)?.resource.kind
              ?? readPort(getNode(edge.target), edge.targetHandle)?.resource.kind;
            if (hiddenWires.some((entry) => entry === kind)) continue;
          }
          mark(row);
          mark(board.querySelector('.react-flow__edge[data-id="' + CSS.escape(edge.id) + '"]'));
          const farId = upstream ? edge.source : edge.target;
          const farHandle = upstream ? edge.sourceHandle : edge.targetHandle;
          const farNode = board.querySelector('.react-flow__node[data-id="' + CSS.escape(farId) + '"]');
          const farPort = farHandle && farNode?.querySelector(
            '.react-flow__handle[data-handleid="' + CSS.escape(farHandle) + '"]',
          );
          mark((farPort ? farPort.closest(slotSelector) : null) ?? farNode?.querySelector(".cd") ?? null);
          const type = getNode(farId)?.type;
          if ((type === "buffer" || type === "tank") && !walked.has(farId)) {
            walked.add(farId);
            queue.push(farId);
          }
        }
      }
    }
    function leave(event: PointerEvent) {
      if (slot(event.target) !== slot(event.relatedTarget)) clear();
    }
    board.addEventListener("pointerover", enter);
    board.addEventListener("pointerout", leave);
    board.addEventListener("pointerdown", clear);
    return () => {
      clear();
      board.removeEventListener("pointerover", enter);
      board.removeEventListener("pointerout", leave);
      board.removeEventListener("pointerdown", clear);
    };
  }, [boardRef, getEdges, getNode, hiddenWires]);

  return null;
}
