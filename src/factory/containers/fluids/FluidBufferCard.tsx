import { changeManagedTankUpgrade } from "../../wires/drawer-manager";
import { useCardFluidSlot } from "../../wires/use-card-fluid-slot";
import { formatStoredLitres } from "../../../items/fluid-amount";
import { LanGuestActions } from "../../../lan/guest-actions";
import { useContext, useEffect, useRef, useState, type PointerEvent, type CSSProperties } from "react";
import { useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory, heldInventoryItem, useHeldResource } from "../../../inventory/store";
import { tankCapacity, tankLevel, tankUpgrade } from "./tank-upgrades";
import type { IndexedResource } from "../../../items/types";
import { resourceLabel } from "../../../items/types";
import { loadResource } from "../../machines/useMachinePicture";
import { ResourceArt } from "../../../items/ResourceArt";
import type { ResourceAmount } from "../../../recipes/types";
import { openRecipeBrowser, useRecipeBrowser } from "../../../recipes/browser/browser-state";
import { isEditableKeyboardTarget } from "../../../original/keyboard";
import { PortHandle } from "../../wires/PortHandle";
import { UnassignedSmelteryDrawer } from "../../smeltery/UnassignedSmelteryDrawer";
import { drawerResourceKey, isSmelteryDrawerKey } from "../../smeltery/ports";
import { portId } from "../../wires/model";
import "../../../original/drawer.css";
import "./fluids.css";

export type TankNode = Node<
  {
    title: string;
    resource: ResourceAmount;
    /** L in the container. */
    count: number;
    smelteryDrawerKey?: string;
    debugUnlimited?: boolean;
    voidOverflow?: boolean;
    upgrade?: { resource: IndexedResource };
    upgradeSlots?: (IndexedResource | null)[];
  },
  "tank"
>;

/**
 * A fluid container: the item container's drawer skin in two blues, holding one fluid in L and widened by fluid tanks.
 * Handheld containers and wires share the stored volume.
 */
export function FluidBufferCard(props: NodeProps<TankNode>) {
  return isSmelteryDrawerKey(props.data.resource.id)
    ? <UnassignedSmelteryDrawer id={props.id} resource={props.data.resource} selected={props.selected} />
    : <ConfiguredDrawer {...props} />;
}

function ConfiguredDrawer({ id, data, selected }: NodeProps<TankNode>) {
  const transferFluid = useCardFluidSlot(id);
  const { getNode, updateNodeData } = useReactFlow<TankNode>();
  const heldResource = useHeldResource();
  const guest = useContext(LanGuestActions);
  const [message, setMessage] = useState("");
  // The wire only knows the fluid's id, so the container reads its own name and artwork from the local index.
  const [loaded, setLoaded] = useState<IndexedResource>();
  useEffect(() => {
    let active = true;
    const fluidId = data.resource.id;
    void loadResource("fluid", fluidId).then(
      (found) => {
        if (active) setLoaded(found);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [data.resource.id]);
  const resource = loaded ? { ...data.resource, ...loaded } : data.resource;
  // R over a hovered container opens the fluid's recipes, U its uses, like the item container and every other card.
  const { open } = useRecipeBrowser();
  const hover = useRef(false);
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
  const capacity = tankCapacity(data.upgrade?.resource, data.debugUnlimited),
    level = tankLevel(data.upgrade?.resource),
    upgrade = tankUpgrade(data.upgrade?.resource);
  const heldUpgrade = tankUpgrade(heldResource);
  const upgradedAt = useRef(0);
  const installTank = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const held = heldInventoryItem(),
      node = getNode(id);
    if (!held || !node) return;
    const incoming = tankUpgrade(held.resource);
    if (!incoming) return;
    event.preventDefault();
    event.stopPropagation();
    upgradedAt.current = Date.now();
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    if (node.data.upgradeSlots) {
      const index = node.data.upgradeSlots.indexOf(null);
      if (index < 0) { setMessage("储罐升级槽已满"); return; }
      if (guest) { guest({ type: "drawer-manager-tank-upgrade", id, index, shift: false }); return; }
      const result = changeManagedTankUpgrade(node, getInventory(), index);
      if (result) {
        updateNodeData(id, result.node.data);
        setInventory(result.inventory);
      }
      return;
    }
    if (guest) {
      guest({ type: "special-action", id, action: "upgrade" });
      return;
    }
    if (incoming.level <= tankLevel(node.data.upgrade?.resource)) {
      setMessage("需要更高等级的流体容器，未消耗物品");
      return;
    }
    updateNodeData(id, { upgrade: { resource: structuredClone(held.resource) } });
    setInventory((value) => ({
      ...value,
      held: held.count > 1 ? { ...held, count: held.count - 1 } : null,
    }));
    setMessage(`已升级为${incoming.label}，容量 ${tankCapacity(held.resource).toLocaleString()} L`);
  };
  const shown = data.debugUnlimited ? "∞" : formatStoredLitres(data.count),
    digits = shown.length;
  return (
    <div
      className="cd-wrap wire-tank"
      data-upgrade-ready={heldUpgrade && heldUpgrade.level > level ? "" : undefined}
      onPointerUpCapture={installTank}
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
        data-kind="fluid"
        data-selected={selected || undefined}
      >
        <div
          className="cd-edge"
          aria-hidden
          data-rate={shown}
          data-zero={!data.debugUnlimited && data.count <= 0 ? "" : undefined}
          style={{ "--cd-chars": digits } as CSSProperties}
        />
        <span
          className="buffer-glance-count"
          data-node-detail="glance"
          data-zero={!data.debugUnlimited && data.count <= 0 ? "" : undefined}
          style={{ "--cd-chars": digits } as CSSProperties}
        >
          {shown}
        </span>
        <div className="cd-fill" aria-hidden>
          <span
            className="tank-level"
            style={{ height: `${data.debugUnlimited ? 100 : Math.min(100, (100 * data.count) / capacity)}%` }}
          />
          <div className="cd-bar" />
        </div>
        <span className="cd-icon">
          <ResourceArt resource={resource} iconPixelSize={40} />
        </span>
        <div
          className="cd-body"
          onClick={(event) => {
            if (!getInventory().held || (event.target as HTMLElement).closest(".resource-slot-handle")) return;
            event.stopPropagation();
            transferFluid("inputs", data.resource.id, false);
          }}
          onContextMenu={(event) => {
            if (!getInventory().held) return;
            event.preventDefault();
            event.stopPropagation();
            transferFluid("inputs", data.resource.id, true);
          }}
          onMouseEnter={() => {
            hover.current = true;
          }}
          onMouseLeave={() => {
            hover.current = false;
          }}
          title={[
            resourceLabel(resource),
            `${shown} / ${capacity.toLocaleString()} L`,
            upgrade ? `${upgrade.label} · Lv${level}` : "基础流体容器 · 拖入储罐升级",
            message,
          ]
            .filter(Boolean)
            .join(" · ")}
        >
          <span className="cd-num" data-small={data.count >= 10000 || undefined}>
            {shown}
          </span>
          <span className="cd-name">{resourceLabel(resource)} L</span>
          <span className="buffer-capacity">
            {level ? `Lv${level} · ` : ""}
            {capacity.toLocaleString()} L
          </span>
          <PortHandle id={portId("input", drawerResourceKey(data))} side="input" />
          <PortHandle id={portId("output", drawerResourceKey(data))} side="output" />
        </div>
      </div>
    </div>
  );
}
