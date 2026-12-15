import { useBatchedNodeInternals } from "../../../original/virtual/batched-node-internals";
import { useCardFluidSlot } from "../../wires/use-card-fluid-slot";
import { LanGuestActions } from "../../../lan/guest-actions";
import { memo, useContext, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import type { BoardNode } from "../../board/node-types";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import { loadResource } from "../../machines/useMachinePicture";
import { getInventory, heldInventoryItem, setInventory, useHeldResource } from "../../../inventory/store";
import { getFallbackFluidColor } from "../../../original/clean/fluid-colors";
import { ResourceArt } from "../../../items/ResourceArt";
import { ModPick } from "../../../items/chrome/ModPick";
import { resourceLabel, type IndexedResource } from "../../../items/types";
import { LookupRow, type LookupHandlers } from "../../../recipes/browser/LookupRow";
import { portId } from "../../wires/model";
import { PortHandle } from "../../wires/PortHandle";
import {
  OIL_SLOT_CAPACITY,
  canCollect,
  oilFluidId,
  selectOilFluid,
  type OilState,
} from "./oil-core";
import { pumpDevice } from "./pumps";
import { boundMining } from "../veins/bound-vein";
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
  const fluid = oilFluidId(data.oil);
  const fluidName = data.oil.field?.sources.find((source) => source.id === fluid)?.name ?? "石油";
  const [loadedResource, setResource] = useState<IndexedResource>();
  const resource: IndexedResource = loadedResource?.id === fluid ? loadedResource
    : { id: fluid, kind: "fluid", displayName: fluidName, recipeCount: 0 };
  useEffect(() => {
    let active = true;
    void loadResource("fluid", fluid).then(
      (loaded) => {
        if (active) setResource(loaded);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [fluid]);
  useLayoutEffect(() => {
    updateInternals(id);
  }, [id, fluid, data.oil.pump?.resource.id, updateInternals]);
  const change = (action: (oil: OilState) => OilState) =>
    setNodes((nodes) =>
      nodes.map((node) => {
        if (node.id !== id || node.type !== "oil") return node;
        const oil = action(node.data.oil);
        return oil === node.data.oil ? node : { ...node, data: { ...node.data, oil } };
      }),
    );
  const collect = () => {
    if (guest) return guest({ type: "special-action", id, action: "produce" });
    const node = getNode(id);
    if (node?.type !== "oil") return;
    const bag = getInventory();
    const stock = boundMining(bag.expedition);
    const oil = stock.applyFluid(node.data.oil);
    if (oil !== node.data.oil) updateNodeData(id, { oil });
    if (stock.world !== bag.expedition) setInventory({ ...bag, expedition: stock.world });
  };
  const installPump = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest(".oil-pump-switch")) return;
    const held = heldInventoryItem();
    if (!held) return;
    const upgrade = pumpDevice(held.resource),
      node = getNode(id);
    if (!node || node.type !== "oil" || node.data.oil.field) return;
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
      data-pump-ready={!data.oil.field && heldDevice && (!device || heldDevice.tier > device.tier) ? "" : undefined}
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
          aria-label={data.oil.field ? "流体卡操作" : "油田操作"}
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
          <span>剩余{fluidName} L</span>
        </div>
      </div>
      <div className="cc-rail" data-side="output">
        {data.oil.field && data.oil.field.sources.length > 1 && <div className="nodrag">
          <ModPick label="选择开采流体" value={fluid}
            options={data.oil.field.sources.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(next) => {
              if (guest) guest({ type: "special-action", id, action: "output", choice: next });
              else change((oil) => selectOilFluid(oil, next));
            }} />
        </div>}
        <div className="nodrag oil-output-slot">
          <LookupRow
            side="output"
            resource={{ ...resource, amount: 1 }}
            amount={{ text: stored.toLocaleString(), unit: "L" }}
            tip={`输出缓存 ${stored.toLocaleString()} / ${OIL_SLOT_CAPACITY.toLocaleString()} L · 储量 ${remaining.toLocaleString()} L`}
            handleId={portId("output", fluid)}
            onSlotTransfer={(right) => transferFluid("outputs", fluid, right)}
            keyboardBrowseOnly
            handlers={outputHandlers}
          />
          {data.oil.field?.sources.filter((source) => source.id !== fluid).map((source) =>
            <span className="oil-inactive-handle" key={source.id}>
              <PortHandle id={portId("output", source.id)} side="output" disabled />
            </span>)}
        </div>
        <button
          className="oil-collect nodrag"
          onClick={collect}
          disabled={!canCollect(data.oil)}
          title={`手动采集一次：+1,000 L ${fluidName}${full ? "，输出槽已满" : drained ? "，流体已采尽" : ""}`}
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
                    ? "流体已采尽"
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
          <span>{data.oil.field ? "手动采集" : "手动采集 · 从背包拖入泵安装"}</span>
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
            : { background: resource.dominantColor ?? getFallbackFluidColor(fluid) }
        }
      />
    </div>
  );
});
