import { useBatchedNodeInternals } from "../../../original/virtual/batched-node-internals";
import { useCardFluidSlot } from "../../wires/use-card-fluid-slot";
import { LanGuestActions } from "../../../lan/guest-actions";
import { memo, useContext, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import type { BoardNode } from "../../board/node-types";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import { loadResource } from "../../machines/useMachinePicture";
import { heldInventoryItem, setInventory, useHeldResource } from "../../../inventory/store";
import { getFallbackFluidColor } from "../../../original/clean/fluid-colors";
import { ResourceArt } from "../../../items/ResourceArt";
import { resourceLabel, type IndexedResource } from "../../../items/types";
import { LookupRow, type LookupHandlers } from "../../../recipes/browser/LookupRow";
import { portId } from "../../wires/model";
import {
  OIL_ID,
  OIL_SLOT_CAPACITY,
  canCollect,
  collectOil,
  type OilState,
} from "./oil-core";
import { pumpDevice } from "./pumps";
import "../../../original/clean/clean.css";
import "./oil.css";

export type OilNode = Node<{ title: string; oil: OilState }, "oil">;

const outputHandlers: LookupHandlers = {
  onBrowseResource: () => {},
  onHoverSlot: () => {},
  onChipMenu: (event) => {
    event.preventDefault();
    event.stopPropagation();
  },
};

export const OilCard = memo(function OilCard({ id, data, selected }: NodeProps<OilNode>) {
  const transferFluid = useCardFluidSlot(id);
  const { setNodes, getNode, updateNodeData } = useReactFlow<BoardNode>();
  const heldResource = useHeldResource();
  const guest = useContext(LanGuestActions);
  const [message, setMessage] = useState("");
  const installedAt = useRef(0);
  const updateInternals = useBatchedNodeInternals();
  const device = pumpDevice(data.oil.pump?.resource);
  const heldDevice = pumpDevice(heldResource);
  const [resource, setResource] = useState<IndexedResource>({
    id: OIL_ID,
    kind: "fluid",
    displayName: "石油",
    recipeCount: 0,
  });
  useEffect(() => {
    let active = true;
    void loadResource("fluid", OIL_ID).then(
      (loaded) => {
        if (active) setResource(loaded);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, []);
  useLayoutEffect(() => {
    updateInternals(id);
  }, [id, data.oil.pump?.resource.id, updateInternals]);
  const change = (action: (oil: OilState) => OilState) =>
    setNodes((nodes) =>
      nodes.map((node) => {
        if (node.id !== id || node.type !== "oil") return node;
        const oil = action(node.data.oil);
        return oil === node.data.oil ? node : { ...node, data: { ...node.data, oil } };
      }),
    );
  const collect = () => guest ? guest({ type: "special-action", id, action: "produce" }) : change((oil) => collectOil(oil).oil);
  const installPump = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest(".oil-pump-switch")) return;
    const held = heldInventoryItem();
    if (!held) return;
    const upgrade = pumpDevice(held.resource),
      node = getNode(id);
    if (!node || node.type !== "oil") return;
    if (!upgrade) {
      setMessage("请使用泵设备");
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    installedAt.current = Date.now();
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    if (guest) {
      guest({ type: "special-action", id, action: "upgrade" });
      return;
    }
    const current = pumpDevice(node.data.oil.pump?.resource);
    if (current && upgrade.tier <= current.tier) {
      setMessage("需要更高等级的泵，未消耗物品");
      return;
    }
    updateNodeData(id, {
      oil: {
        ...node.data.oil,
        pump: {
          resource: structuredClone(held.resource),
          enabled: node.data.oil.pump?.enabled ?? true,
        },
      },
    });
    setInventory((value) => ({
      ...value,
      held: held.count > 1 ? { ...held, count: held.count - 1 } : null,
    }));
    setMessage(`已安装${upgrade.label}，消耗1台`);
  };
  const remaining = Math.floor(data.oil.remaining),
    stored = Math.floor(data.oil.buffer),
    full = data.oil.buffer >= OIL_SLOT_CAPACITY,
    drained = data.oil.remaining <= 0;
  return (
    <div
      className="cc-card base-empty-card oil-card"
      data-node-glance-root=""
      data-selected={selected ? "" : undefined}
      data-pump-ready={heldDevice && (!device || heldDevice.tier > device.tier) ? "" : undefined}
      onPointerUpCapture={installPump}
      onClickCapture={(event) => {
        if (Date.now() - installedAt.current < 500) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <div className="cc-head card-drag">
        <button
          className="cc-key nodrag"
          data-glyph="menu"
          aria-label="油田操作"
          onClick={(e) => openCardActions(id, e.currentTarget)}
        />
        <CardTitle id={id}>{data.title}</CardTitle>
      </div>
      <div className="cc-pic">
        <span className="cc-machine base-machine-art">
          <ResourceArt resource={resource} iconPixelSize={109} />
        </span>
        <div
          className="cc-count base-machine-count oil-count"
          data-run={remaining.toLocaleString()}
        >
          <span>剩余石油 L</span>
        </div>
      </div>
      <div className="cc-rail" data-side="output">
        <div className="nodrag">
          <LookupRow
            side="output"
            resource={{ ...resource, amount: 1 }}
            amount={{ text: stored.toLocaleString(), unit: "L" }}
            tip={`输出缓存 ${stored.toLocaleString()} / ${OIL_SLOT_CAPACITY.toLocaleString()} L · 油田剩余 ${remaining.toLocaleString()} L`}
            handleId={portId("output", OIL_ID)}
            onSlotTransfer={(right) => transferFluid("outputs", OIL_ID, right)}
            keyboardBrowseOnly
            handlers={outputHandlers}
          />
        </div>
        <button
          className="oil-collect nodrag"
          onClick={collect}
          disabled={!canCollect(data.oil)}
          title={`手动采集一次：+1,000 L 石油${full ? "，输出槽已满" : drained ? "，油田已枯竭" : ""}`}
        >
          采集
        </button>
      </div>
      <div className="oil-pump-status nodrag">
        {data.oil.pump && device ? (
          <>
            <span className="oil-pump-icon">
              <ResourceArt resource={data.oil.pump.resource} iconPixelSize={32} />
            </span>
            <div className="oil-pump-words">
              <span>{resourceLabel(data.oil.pump.resource)}</span>
              <span>
                {device.label} · {device.speed.toLocaleString()} L/s ·{" "}
                {data.oil.pump.enabled === false
                  ? "设备已关闭"
                  : drained
                    ? "油田已枯竭"
                    : full
                      ? "输出槽已满"
                      : "自动抽取"}
              </span>
            </div>
            <button
              className="oil-pump-switch"
              aria-label={data.oil.pump.enabled === false ? "启动抽取设备" : "关闭抽取设备"}
              aria-pressed={data.oil.pump.enabled !== false}
              onClick={() =>
                guest ? guest({ type: "special-action", id, action: "toggle" }) : change((oil) =>
                  oil.pump
                    ? { ...oil, pump: { ...oil.pump, enabled: oil.pump.enabled === false } }
                    : oil,
                )
              }
            >
              {data.oil.pump.enabled === false ? "启动" : "关闭"}
            </button>
          </>
        ) : (
          <span>手动采集 · 从背包拖入泵安装</span>
        )}
        {message && (
          <span className="oil-message" role="status">
            {message}
          </span>
        )}
      </div>
      <div
        className="cc-glance"
        data-node-detail="glance"
        data-count={remaining.toLocaleString()}
        data-name={data.title}
        aria-hidden
        style={
          resource.iconPath
            ? { backgroundImage: `url(${JSON.stringify(resource.iconPath)})` }
            : { background: resource.dominantColor ?? getFallbackFluidColor(OIL_ID) }
        }
      />
    </div>
  );
});
