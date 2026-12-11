import type { MouseEventHandler } from "react";
import { Handle, Position, useNodeId } from "@xyflow/react";
import { useHasHeldItem } from "../../inventory/store";
export function PortHandle({ id, side, disabled = false, endOnly = false, anchorOnly = false, onClick }: {
  id: string; side: "input" | "output"; disabled?: boolean; endOnly?: boolean; anchorOnly?: boolean;
  onClick?: MouseEventHandler<HTMLDivElement>;
}) {
  const nodeId = useNodeId();
  const held = useHasHeldItem();
  if (!nodeId) return null;
  return (
    <Handle
      id={id}
      type={side === "input" ? "target" : "source"}
      position={side === "input" ? Position.Left : Position.Right}
      className={`resource-slot-handle nodrag nopan${anchorOnly ? " resource-slot-anchor" : ""}`}
      style={anchorOnly ? { pointerEvents: "none" } : undefined}
      isConnectableStart={!disabled && !anchorOnly && !endOnly && !held}
      isConnectableEnd={!disabled && !anchorOnly && !held}
      onClick={onClick}
      aria-label={`${side === "input" ? "输入" : "输出"}：拖动连线，点击转移物品`}
    />
  );
}
