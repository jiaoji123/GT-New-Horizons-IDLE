import { useContext, useEffect, useRef, useState, type PointerEvent, type CSSProperties } from "react";
import { LanGuestActions } from "../../lan/guest-actions";
import { useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { setInventory, heldInventoryItem, useInventory } from "../../inventory/store";
import { bufferCapacity, bufferCountAfterDeposit, bufferInputRoom, chestLevel } from "./buffer-upgrades";
import type { IndexedResource } from "../../items/types";
import { resourceLabel } from "../../items/types";
import { ResourceArt } from "../../items/ResourceArt";
import type { ResourceAmount } from "../../recipes/types";
import { openRecipeBrowser, useRecipeBrowser } from "../../recipes/browser/browser-state";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { wasRecentWireDrop } from "../../original/connection-drag";
import { useMachinePicture, loadItemResource } from "../machines/useMachinePicture";
import { PortHandle } from "./PortHandle";
import { batteryCharge } from "../energy/battery-data";
import { UnassignedSmelteryDrawer } from "../smeltery/UnassignedSmelteryDrawer";
import { drawerResourceKey, isSmelteryDrawerKey } from "../smeltery/ports";
import { portId } from "./model";
import "../../original/drawer.css";
export type BufferNode = Node<
  {
    title: string;
    resource: ResourceAmount;
    count: number;
    smelteryDrawerKey?: string;
    debugUnlimited?: boolean;
    voidOverflow?: boolean;
    upgrade?: { resource: IndexedResource };
  },
  "buffer"
>;
// The original drawer skin holds one concrete resource; chest upgrades expand its physical capacity.
export function BufferCard(props: NodeProps<BufferNode>) {
  return isSmelteryDrawerKey(props.data.resource.id)
    ? <UnassignedSmelteryDrawer id={props.id} resource={props.data.resource} selected={props.selected} />
    : <ConfiguredDrawer {...props} />;
}

function ConfiguredDrawer({ id, data, selected }: NodeProps<BufferNode>) {
  const guest = useContext(LanGuestActions);
  const picture = useMachinePicture(data.resource.id);
  const resource = picture ? { ...data.resource, ...picture } : data.resource;
  const { getNode, updateNodeData } = useReactFlow<BufferNode>();
  const { open } = useRecipeBrowser();
  const { inventory } = useInventory();
  const capacity = bufferCapacity(data.upgrade?.resource, data.debugUnlimited),
    level = chestLevel(data.upgrade?.resource);
  const heldLevel = chestLevel(inventory.held?.resource);
  const upgradedAt = useRef(0);
  const installChest = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const held = heldInventoryItem(),
      node = getNode(id);
    if (!held || !node) return;
    const incoming = chestLevel(held.resource);
    if (!incoming) return;
    event.preventDefault();
    event.stopPropagation();
    upgradedAt.current = Date.now();
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    if (incoming <= chestLevel(node.data.upgrade?.resource)) {
      setTransferError("需要更高等级箱子，未消耗物品");
      return;
    }
    if (guest) {
      guest({ type: "buffer-upgrade", id });
      return;
    }
    updateNodeData(id, { upgrade: { resource: structuredClone(held.resource) } });
    setInventory((value) => ({
      ...value,
      held: held.count > 1 ? { ...held, count: held.count - 1 } : null,
    }));
    setTransferError(
      `已升级为 Lv${incoming}，容量 ${bufferCapacity(held.resource).toLocaleString()}，消耗1个箱子`,
    );
  };
  const hover = useRef(false),
    down = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        !hover.current ||
        open ||
        event.defaultPrevented ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isEditableKeyboardTarget(event.target)
      )
        return;
      if (!/^[ru]$/i.test(event.key)) return;
      event.preventDefault();
      hover.current = false;
      openRecipeBrowser(resource, event.key.toLowerCase() === "r" ? "recipes" : "uses");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [resource, open]);
  const pendingTransfer = useRef(false);
  const [transferError, setTransferError] = useState("");
  const transfer = async (right: boolean) => {
    if (pendingTransfer.current || wasRecentWireDrop() || (right && !heldInventoryItem())) return;
    if (guest) {
      guest({ type: "buffer-slot", id, right });
      return;
    }
    pendingTransfer.current = true;
    try {
      const face =
        resource.displayName && resource.iconPath
          ? resource
          : await loadItemResource(data.resource.id);
      const node = getNode(id);
      if (!node || wasRecentWireDrop()) return;
      const held = heldInventoryItem();
      if (right && !held) return;
      if (held && batteryCharge(held) > 0) {
        setTransferError("带电电池请放入电池箱，以保留电量");
        return;
      }
      if (
        held &&
        (held.resource.id !== data.resource.id || held.resource.kind !== data.resource.kind)
      )
        return;
      const amount = held
        ? Math.min(
            right ? 1 : held.count,
            bufferInputRoom(node.data),
          )
        : node.data.debugUnlimited ? 64 : Math.min(node.data.count, 64);
      if (amount <= 0) return;
      const fullResource = { ...node.data.resource, ...face };
      updateNodeData(id, {
        count: held ? bufferCountAfterDeposit(node.data, amount) :
          node.data.debugUnlimited ? node.data.count : node.data.count - amount,
        resource: fullResource,
      });
      setInventory((value) => ({
        ...value,
        held: held
          ? amount < held.count
            ? { ...held, count: held.count - amount }
            : null
          : { resource: fullResource, count: amount },
      }));
      setTransferError("");
    } catch {
      setTransferError("物品信息读取失败，请稍后重试");
    } finally {
      pendingTransfer.current = false;
    }
  };
  return (
    <div
      className="cd-wrap wire-buffer"
      data-upgrade-ready={heldLevel > level ? "" : undefined}
      onPointerUpCapture={installChest}
      onClickCapture={(event) => {
        if (Date.now() - upgradedAt.current < 500) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <div
        className="cd"
        data-node-glance-root=""
        data-kind="buffer"
        data-selected={selected || undefined}
      >
        <div
          className="cd-edge"
          aria-hidden
          data-rate={(data.debugUnlimited ? "∞" : data.count.toLocaleString())}
          data-zero={!data.debugUnlimited && data.count === 0 ? "" : undefined}
          style={{ "--cd-chars": (data.debugUnlimited ? "∞" : data.count.toLocaleString()).length } as CSSProperties}
        />
        <span
          className="buffer-glance-count"
          data-node-detail="glance"
          data-zero={!data.debugUnlimited && data.count === 0 ? "" : undefined}
          style={{ "--cd-chars": (data.debugUnlimited ? "∞" : data.count.toLocaleString()).length } as CSSProperties}
        >
          {(data.debugUnlimited ? "∞" : data.count.toLocaleString())}
        </span>
        <div className="cd-fill" aria-hidden>
          <div className="cd-bar" />
        </div>
        <span className="cd-icon">
          <ResourceArt resource={resource} iconPixelSize={40} />
        </span>
        <div
          className="cd-body"
          title={[
            resourceLabel(resource),
            ...(data.voidOverflow ? ["溢出销毁已开启"] : []),
            `缓存 ${(data.debugUnlimited ? "∞" : data.count.toLocaleString())}/${capacity.toLocaleString()}`,
            data.upgrade
              ? `${resourceLabel(data.upgrade.resource)} · Lv${level}`
              : "基础容器 · 拖入箱子升级",
            transferError,
          ]
            .filter(Boolean)
            .join(" · ")}
          onMouseEnter={() => {
            hover.current = true;
          }}
          onMouseLeave={() => {
            hover.current = false;
          }}
          onPointerDown={(event) => {
            down.current = { x: event.clientX, y: event.clientY };
          }}
          onClick={(event) => {
            event.stopPropagation();
            if (Math.hypot(event.clientX - down.current.x, event.clientY - down.current.y) < 5)
              transfer(false);
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            transfer(true);
          }}
        >
          <span className="cd-num" data-small={data.count >= 10000 || undefined}>
            {data.debugUnlimited ? "∞" : data.count}
          </span>
          <span className="cd-name">{resourceLabel(resource)}</span>
          <span className="buffer-capacity">
            Lv{level} · {capacity.toLocaleString()}
          </span>
          <PortHandle id={portId("input", drawerResourceKey(data))} side="input" />
          <PortHandle id={portId("output", drawerResourceKey(data))} side="output" />
        </div>
      </div>
    </div>
  );
}
