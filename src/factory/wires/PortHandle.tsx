import type { MouseEventHandler } from "react";
import { Handle, Position, useNodeId } from "@xyflow/react";
import { useHasHeldItem } from "../../inventory/store";
export function PortHandle({ id, side, disabled = false, endOnly = false, onClick }: {
  id: string; side: "input" | "output"; disabled?: boolean; endOnly?: boolean;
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
      className="resource-slot-handle nodrag nopan"
      isConnectableStart={!disabled && !endOnly && !held}
      isConnectableEnd={!disabled && !held}
      onClick={onClick}
      aria-label={`${side === "input" ? "输入" : "输出"}：拖动连线，点击转移物品`}
    />
  );
}
