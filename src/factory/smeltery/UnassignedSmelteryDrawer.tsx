import { useContext, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import { ResourcePicker } from "../../recipes/browser/ResourcePicker";
import type { ResourceAmount } from "../../recipes/types";
import { LanGuestActions } from "../../lan/guest-actions";
import type { BoardNode } from "../board/node-types";
import { PortHandle } from "../wires/PortHandle";
import { portId } from "../wires/model";
import { smelteryDrawerAccepts } from "./ports";

export function UnassignedSmelteryDrawer({ id, resource, selected }: {
  id: string; resource: ResourceAmount; selected?: boolean;
}) {
  const [picker, setPicker] = useState(false);
  const [message, setMessage] = useState("");
  const guest = useContext(LanGuestActions);
  const { getNode, updateNodeData } = useReactFlow<BoardNode>();
  const fluid = resource.kind === "fluid";
  return <div className={"cd-wrap " + (fluid ? "wire-tank" : "wire-buffer")}>
    <div className="cd" data-kind={fluid ? "fluid" : "buffer"} data-selected={selected || undefined}>
      <div className="cd-body">
        <button type="button" className="nodrag smeltery-drawer-pick" onClick={(event) => {
          event.stopPropagation();
          setMessage("");
          setPicker(true);
        }}>{fluid ? "＋ 选择燃料" : "＋ 选择物品"}</button>
        <PortHandle id={portId("output", resource.id)} side="output" />
      </div>
    </div>
    {picker && createPortal(<>
      <ResourcePicker role="takes" onClose={() => setPicker(false)} onPick={(chosen) => {
        if (!smelteryDrawerAccepts(resource.id, chosen)) {
          setMessage(fluid ? "请选择冶炼炉可用的流体燃料" : "请选择可熔炼的物品");
          return false;
        }
        const node = getNode(id);
        if ((node?.type !== "buffer" && node?.type !== "tank") || node.data.count ||
            node.data.resource.id !== resource.id) return false;
        if (guest) guest({ type: "smeltery-drawer-select", id, kind: fluid ? "fluid" : "item", resourceId: chosen.id });
        else updateNodeData(id, { resource: { ...chosen, amount: 1 }, smelteryDrawerKey: resource.id });
      }} />
      {message && <div className="smeltery-drawer-message" role="status">{message}</div>}
    </>, document.body)}
  </div>;
}
