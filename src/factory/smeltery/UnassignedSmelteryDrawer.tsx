import { useBatchedNodeInternals } from "../../original/virtual/batched-node-internals";
import { McTipLayer } from "../../items/nei/McTip";
import { useContext, useLayoutEffect, useRef, useState } from "react";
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
import { changeDrawerUpgrade, isDrawerUpgrade } from "../wires/buffer-upgrades";

const resourceDragType = "application/x-fzgtnh-recipe-resource";

export function UnassignedSmelteryDrawer({ id, resource, selected, voidInstalled }: {
  id: string; resource: ResourceAmount; selected?: boolean; voidInstalled?: boolean;
}) {
  const pickerButton = useRef<HTMLButtonElement>(null);
  const [picker, setPicker] = useState(false);
  const [message, setMessage] = useState("");
  const guest = useContext(LanGuestActions);
  const { getNode, updateNodeData } = useReactFlow<BoardNode>();
  const updateInternals = useBatchedNodeInternals();
  useLayoutEffect(() => updateInternals(id), [id, resource.id, updateInternals]);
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
      {voidInstalled && <img className="drawer-void-indicator" src="/nei/drawer-void-indicator.png?v=2"
        alt="溢出销毁" draggable={false} />}
      <div className="cd-fill" aria-hidden="true"><div className="cd-bar" /></div>
      <div className="cd-body"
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
      >
        <button
          ref={pickerButton}
          type="button"
          className="nodrag nopan smeltery-drawer-pick"
          aria-label={fluid ? "选择流体" : "选择物品"}
          onContextMenu={fluid ? (event) => {
            if (!getInventory().held) return;
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.click();
          } : undefined}
          onClick={(event) => {
            event.stopPropagation();
            if (wasRecentWireDrop()) return;
            setMessage("");
            const inventory = getInventory();
            const node = getNode(id);
            if (node?.type === "buffer" && inventory.held && isDrawerUpgrade(inventory.held.resource.id)) {
              if (guest) guest({ type: "buffer-upgrade", id, shift: event.shiftKey });
              else {
                const upgraded = changeDrawerUpgrade(node.data, inventory, event.shiftKey);
                if (typeof upgraded === "string") setMessage(upgraded);
                else if (upgraded) {
                  updateNodeData(id, upgraded.patch);
                  setInventory(upgraded.inventory);
                  setMessage("已安装抽屉升级");
                }
              }
              return;
            }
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
        ><span aria-hidden="true">＋</span></button>
        <PortHandle id={portId("input", resource.id)} side="input" endOnly />
        <PortHandle id={portId("output", resource.id)} side="output" onClick={(event) => {
          event.stopPropagation();
          if (!wasRecentWireDrop()) pickerButton.current?.click();
        }} />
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
