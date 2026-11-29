import { chestById } from "../../factory/containers/chests/chests";
import { isManualWorkbench } from "../../factory/machines/machine-recipes";
import { LanGuestActions } from "../../lan/guest-actions";
import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getSmoothStepPath, Position, useReactFlow, ViewportPortal } from "@xyflow/react";
import type { BoardNode } from "../../factory/board/node-types";
import type { Wire } from "../../factory/wires/model";
import type { AELink } from "../storage/model";
import { aeCanvasTarget, factoryOwners } from "./factory-links";

const START = "fzgtnh-base:ae-cable-start";
type CableStart = { core: string; x: number; y: number; pointerId: number };
export const AE_TARGET_TYPES = ["machine", "pack", "buffer", "chest", "power", "assembler"];
export const aeCableId = (core: string, target: string) => `ae-route:${core}:${target}`;
export function startAECable(detail: CableStart) {
  window.dispatchEvent(new CustomEvent(START, { detail }));
}
/** Display requests share the original router with material wires but never enter material transport or saves. */
export function aeRouteWires(nodes: BoardNode[], board: string): Wire[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const owners = factoryOwners(nodes);
  return nodes.flatMap((core) =>
    core.type !== "ae" || !core.data.ae.showLines || (core.board ?? "main") !== board
      ? []
      : [...new Set(core.data.ae.links.flatMap((link) => {
          const real = byId.get(link.target);
          const target = real && aeCanvasTarget(real, board, owners);
          return target ? [target.id] : [];
        }))].map((target) => ({
            id: aeCableId(core.id, target),
            type: "resource" as const,
            source: core.id,
            target,
            data: { rate: 0, unit: "/s" as const, sourceRecipe: "ae", targetRecipe: "ae" },
          })),
  );
}
export function AECableController() {
  const guest = useContext(LanGuestActions);
  const { getNode, getNodes, updateNodeData, screenToFlowPosition } = useReactFlow<BoardNode>();
  const drag = useRef<CableStart | null>(null);
  const [preview, setPreview] = useState<{
    from: { x: number; y: number };
    to: { x: number; y: number };
  }>();
  const [message, setMessage] = useState("");
  useEffect(() => {
    const begin = (event: Event) => {
      const detail = (event as CustomEvent<CableStart>).detail;
      if (getNode(detail.core)?.type !== "ae") return;
      drag.current = detail;
      const from = screenToFlowPosition({ x: detail.x, y: detail.y });
      setPreview({ from, to: from });
      setMessage("");
    };
    const move = (event: PointerEvent) => {
      if (!drag.current || event.pointerId !== drag.current.pointerId) return;
      const to = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      setPreview((current) => (current ? { ...current, to } : undefined));
    };
    const end = (event: PointerEvent) => {
      const started = drag.current;
      if (!started || event.pointerId !== started.pointerId) return;
      drag.current = null;
      setPreview(undefined);
      const core = getNode(started.core);
      const element = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>(".react-flow__node");
      const target = element?.dataset.id ? getNode(element.dataset.id) : undefined;
      if (
        core?.type !== "ae" ||
        !target ||
        target.id === core.id ||
        !AE_TARGET_TYPES.includes(target.type) ||
        (target.type === "chest" && chestById(target.data.chestId).patternOnly) ||
        (target.type === "machine" && (target.data.pendingConstruction || target.data.sharedRecipes || isManualWorkbench(target.data.machineItemId))) ||
        (target.board ?? "main") !== (core.board ?? "main")
      ) {
        setMessage("请将AE线拖到同一画布的机器、工厂、容器或分子装配室卡片上");
        return;
      }
      if (
        getNodes().some(
          (node) =>
            node.type === "ae" && node.data.ae.links.some((link) => link.target === target.id),
        )
      ) {
        setMessage("设备已连接AE网络，请先在接口终端断开");
        return;
      }
      if (guest) {
        guest({ type: "ae-link-add", id: core.id, target: target.id });
        return;
      }
      const link: AELink = {
        target: target.id,
        supply: false,
        receive: false,
        power: "off",
        batches: 5,
        rate: 64,
        whitelist: [],
      };
      updateNodeData(core.id, { ae: { ...core.data.ae, links: [...core.data.ae.links, link] } });
      setMessage(target.type === "assembler" ? "分子装配室已接入AE网络" : "AE已连接，请双击核心，在接口终端配置供料和收货");
    };
    const cancel = () => {
      drag.current = null;
      setPreview(undefined);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancel();
    };
    window.addEventListener(START, begin);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener(START, begin);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", key);
      drag.current = null;
    };
  }, [guest, getNode, getNodes, updateNodeData, screenToFlowPosition]);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 5000);
    return () => window.clearTimeout(timer);
  }, [message]);
  return (
    <>
      {preview && (
        <ViewportPortal>
          <svg className="ae-cable-preview">
            <path
              d={
                getSmoothStepPath({
                  sourceX: preview.from.x,
                  sourceY: preview.from.y,
                  targetX: preview.to.x,
                  targetY: preview.to.y,
                  sourcePosition: Position.Right,
                  targetPosition: Position.Left,
                })[0]
              }
              fill="none"
              stroke="#b18ae8"
              strokeWidth={4}
              strokeDasharray="9 6"
            />
          </svg>
        </ViewportPortal>
      )}
      {message &&
        createPortal(
          <div className="ae-notice ui-zoom" role="status">
            {message}
          </div>,
          document.body,
        )}
    </>
  );
}
