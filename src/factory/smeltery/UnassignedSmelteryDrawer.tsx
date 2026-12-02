import { McTipLayer } from "../../items/nei/McTip";
import { isAutoOutputDrawer } from "../machines/automatic-drawers";
import { FURNACE_OUTPUT_DRAWER } from "../machines/furnace/furnace-fuels";
import { useContext, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import { ResourcePicker } from "../../recipes/browser/ResourcePicker";
import type { IndexedResource } from "../../items/types";
import { getInventory, setInventory } from "../../inventory/store";
import { wasRecentWireDrop } from "../../original/connection-drag";
import { fillEmptySmelteryDrawer } from "./drawer-deposit";
import type { ResourceAmount } from "../../recipes/types";
import { LanGuestActions } from "../../lan/guest-actions";
import type { BoardNode } from "../board/node-types";
import { PortHandle } from "../wires/PortHandle";
import { portId } from "../wires/model";
import { smelteryDrawerAccepts } from "./ports";

const resourceDragType = "application/x-fzgtnh-recipe-resource";

export function UnassignedSmelteryDrawer({ id, resource, selected }: {
  id: string; resource: ResourceAmount; selected?: boolean;
}) {
  const [picker, setPicker] = useState(false);
  const [message, setMessage] = useState("");
  const guest = useContext(LanGuestActions);
  const { getNode, updateNodeData } = useReactFlow<BoardNode>();
  const fluid = resource.kind === "fluid";
  const kind = fluid ? "fluid" : "item";
  const selectResource = (chosen: IndexedResource) => {
    if (!chosen || typeof chosen.id !== "string" || !smelteryDrawerAccepts(resource.id, chosen)) {
      setMessage(fluid ? "流体抽屉只接受流体" : "物品抽屉只接受物品");
      return false;
    }
    const node = getNode(id);
    if ((node?.type !== "buffer" && node?.type !== "tank") || node.data.count ||
        node.data.resource.id !== resource.id) return false;
    if (guest) guest({ type: "smeltery-drawer-select", id, kind, resourceId: chosen.id });
    else updateNodeData(id, { resource: { ...chosen, amount: 1 }, smelteryDrawerKey: resource.id });
  };

  return <div className={"cd-wrap " + (fluid ? "wire-tank" : "wire-buffer")}>
    <div className="cd smeltery-drawer-empty" data-kind={fluid ? "fluid" : "buffer"} data-selected={selected || undefined}>
      <div className="cd-edge" aria-hidden="true" />
      <div className="cd-fill" aria-hidden="true"><div className="cd-bar" /></div>
      <div className="cd-body">
        <button
          type="button"
          className="nodrag nopan smeltery-drawer-pick"
          aria-label={fluid ? "选择流体" : "选择物品"}
          onClick={(event) => {
            event.stopPropagation();
            if (wasRecentWireDrop()) return;
            setMessage("");
            const inventory = getInventory();
            if (!inventory.held) {
              setPicker(true);
              return;
            }
            const transfer = fillEmptySmelteryDrawer(getNode(id), inventory);
            if (!transfer) {
              setMessage(fluid
                ? "请手持装有流体的容器，并为返还的容器留出空间"
                : "无法存入手持物品");
              return;
            }
            window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
            if (guest) guest({ type: "smeltery-drawer-deposit", id });
            else {
              updateNodeData(id, transfer.patch);
              setInventory(transfer.inventory);
            }
          }}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes(resourceDragType)) return;
            event.preventDefault();
            event.stopPropagation();
            event.dataTransfer.dropEffect = "copy";
          }}
          onDrop={(event) => {
            const payload = event.dataTransfer.getData(resourceDragType);
            if (!payload) return;
            event.preventDefault();
            event.stopPropagation();
            setMessage("");
            try {
              selectResource(JSON.parse(payload));
            } catch {
              setMessage("无法识别拖入的资源");
            }
          }}
        ><span aria-hidden="true">＋</span></button>
        {(resource.id === FURNACE_OUTPUT_DRAWER || isAutoOutputDrawer(resource.id)) && <PortHandle id={portId("input", resource.id)} side="input" />}
        <PortHandle id={portId("output", resource.id)} side="output" />
      </div>
    </div>
    {(picker || message) && createPortal(<>
      {picker && <McTipLayer.Provider value={10041}><div className="smeltery-drawer-picker">
        <ResourcePicker role="takes" resourceKind={kind} onClose={() => {
          setPicker(false);
          setMessage("");
        }} onPick={selectResource} />
      </div></McTipLayer.Provider>}
      {message && <div className="smeltery-drawer-message" role="status">{message}</div>}
    </>, document.body)}
  </div>;
}
