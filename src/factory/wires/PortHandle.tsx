import { Handle, Position, useNodeId } from "@xyflow/react";
import { useInventory } from "../../inventory/store";
export function PortHandle({ id, side, disabled = false }: { id: string; side: "input" | "output"; disabled?: boolean }) {
  const nodeId = useNodeId();
  const { inventory } = useInventory();
  if (!nodeId) return null;
  return (
    <Handle
      id={id}
      type={side === "input" ? "target" : "source"}
      position={side === "input" ? Position.Left : Position.Right}
      className="resource-slot-handle nodrag nopan"
      isConnectableStart={!disabled && !inventory.held}
      isConnectableEnd={!disabled && !inventory.held}
      aria-label={`${side === "input" ? "输入" : "输出"}：拖动连线，点击转移物品`}
    />
  );
}
