import { useCardFluidSlot } from "../wires/use-card-fluid-slot";
import { LanGuestActions } from "../../lan/guest-actions";
import { displayRate, powerText, useBoardDisplay } from "../board/display-settings";
import { packPowerSide } from "./factory-energy";
import "../energy/energy.css";
import { memo, useContext, useEffect, useState, type CSSProperties } from "react";
import { useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { openCardActions } from "../board/BoardContextMenu";
import { CardTitle } from "../board/CardTitle";
import { loadResource, useMachinePicture } from "../machines/useMachinePicture";
import { ENERGY_SLOT } from "../energy/model";
import { ResourceArt } from "../../items/ResourceArt";
import type { IndexedResource } from "../../items/types";
import { LookupRow, type LookupHandlers } from "../../recipes/browser/LookupRow";
import { PortHandle } from "../wires/PortHandle";
import { portId } from "../wires/model";
import { flowKey, type PackState } from "./pack-core";
import "../../original/clean/clean.css";
import "./packs.css";

export type PackNode = Node<{ title: string; pack: PackState }, "pack">;

const rowHandlers: LookupHandlers = {
  onBrowseResource: () => {},
  onHoverSlot: () => {},
  onChipMenu: (event) => {
    event.preventDefault();
    event.stopPropagation();
  },
};

const formatRate = (rate: number) => {
  const rounded = rate >= 100 ? Math.round(rate) : Math.round(rate * 100) / 100;
  return rounded.toLocaleString();
};

/**
 * A packed factory: its net inputs on the left, its net outputs on the right, both as rates rather than stored
 * counts, and the furnace picture standing in for the whole. Double-click opens the sub-canvas holding its cards.
 */
export const PackCard = memo(function PackCard({ id, data, selected }: NodeProps<PackNode>) {
  const transferFluid = useCardFluidSlot(id);
  const guest = useContext(LanGuestActions);
  const { rateUnit } = useBoardDisplay();
  const powerSide = packPowerSide(data.pack);
  const picture = useMachinePicture("minecraft:furnace");
  const { getNode, updateNodeData } = useReactFlow<PackNode>();
  const [panel, setPanel] = useState(false);
  const [draftTitle, setDraftTitle] = useState<string>();
  // The factory card falls back to the furnace picture if its local art is missing.
  const [artFailed, setArtFailed] = useState(false);
  const rename = (value: string) => {
    if (guest) {
      guest({ type: "pack-rename", id, title: value });
      return;
    }
    const node = getNode(id);
    if (!node) return;
    // The card's head and the pack data share one name; the overview reads the card's title.
    updateNodeData(id, { title: value, pack: { ...node.data.pack, title: value } });
  };
  const pack = data.pack;
  const [resources, setResources] = useState<Record<string, IndexedResource>>({});
  useEffect(() => {
    let active = true;
    for (const flow of pack.flows) {
      const key = flowKey(flow.resourceKind, flow.resourceId);
      void loadResource(flow.resourceKind, flow.resourceId).then(
        (resource) => {
          if (active) setResources((current) => ({ ...current, [key]: resource }));
        },
        () => {},
      );
    }
    return () => {
      active = false;
    };
  }, [pack.flows]);
  const resourceOf = (kind: "item" | "fluid", itemId: string): IndexedResource =>
    resources[flowKey(kind, itemId)] || { id: itemId, kind, displayName: itemId, recipeCount: 0 };
  const inputs = pack.flows.filter((flow) => flow.direction === "input"),
    outputs = pack.flows.filter((flow) => flow.direction === "output");
  return (
    <div
      className="cc-card base-empty-card pack-card"
      data-node-glance-root=""
      data-selected={selected ? "" : undefined}
      onDoubleClick={() =>
        window.dispatchEvent(new CustomEvent("fzgtnh-base:enter-pack", { detail: { id } }))
      }
    >
      <div className="cc-head card-drag">
        <button
          className="cc-key nodrag"
          data-glyph="menu"
          aria-label="打包卡操作"
          onClick={(e) => openCardActions(id, e.currentTarget)}
        />
        <button
          className="cc-key nodrag"
          data-glyph="gear"
          aria-label="工厂设置"
          aria-expanded={panel}
          onClick={() => setPanel((open) => !open)}
        />
        <CardTitle id={id}>{data.title}</CardTitle>
      </div>
      <div className="cc-rail" data-side="input">
        {inputs.map((flow) => (
          <div className="nodrag" key={`in:${flowKey(flow.resourceKind, flow.resourceId)}`}>
            <LookupRow
              side="input"
              resource={{ ...resourceOf(flow.resourceKind, flow.resourceId), amount: 1 }}
              amount={displayRate(flow.rate, rateUnit, flow.resourceKind === "fluid")}
              tip={`打包卡需要的输入 ${formatRate(flow.rate)} ${flow.resourceKind === "fluid" ? "L" : "个"}/s · 已缓存 ${Math.floor(pack.inputs[flowKey(flow.resourceKind, flow.resourceId)] ?? 0).toLocaleString()}`}
              handleId={portId("input", flow.resourceId)}
              onSlotTransfer={flow.resourceKind === "fluid" ? (right) => transferFluid("inputs", flow.resourceId, right) : undefined}
              keyboardBrowseOnly
              handlers={rowHandlers}
            />
          </div>
        ))}
      </div>
      <div className="cc-pic">
        {artFailed ? (
          picture && (
            <span className="cc-machine base-machine-art">
              <ResourceArt resource={picture} iconPixelSize={109} />
            </span>
          )
        ) : (
          <img
            className="cc-art"
            src="/power-art/factory-pack.png"
            alt=""
            draggable={false}
            onError={() => setArtFailed(true)}
          />
        )}
        <div className="cc-count base-machine-count" data-run="×1" />
        <div className="pack-settings nodrag">
          <span>{pack.machines} 台机器</span>
          <span>耗电 {powerText(pack.euT, 0)}</span>
          <span>双击进入内部</span>
        </div>
      </div>
      <div className="cc-rail" data-side="output">
        {outputs.map((flow) => (
          <div className="nodrag" key={`out:${flowKey(flow.resourceKind, flow.resourceId)}`}>
            <LookupRow
              side="output"
              resource={{ ...resourceOf(flow.resourceKind, flow.resourceId), amount: 1 }}
              amount={displayRate(flow.rate, rateUnit, flow.resourceKind === "fluid")}
              tip={`打包卡产出的 ${formatRate(flow.rate)} ${flow.resourceKind === "fluid" ? "L" : "个"}/s · 已缓存 ${Math.floor(pack.outputs[flowKey(flow.resourceKind, flow.resourceId)] ?? 0).toLocaleString()}`}
              handleId={portId("output", flow.resourceId)}
              onSlotTransfer={flow.resourceKind === "fluid" ? (right) => transferFluid("outputs", flow.resourceId, right) : undefined}
              keyboardBrowseOnly
              handlers={rowHandlers}
            />
          </div>
        ))}
      </div>
      <div className="pack-status" title="显示固定配方的额定净速率。接入 AE 的机器仍由真实节点加工。">
        {inputs.length || outputs.length ? "内部配方统计" : "暂无净输入或输出"}
      </div>
      {powerSide && (
        <div
          className="cc-foot cc-row energy-bar pack-energy nodrag"
          data-node-energy=""
          role="progressbar"
          aria-label="工厂共享电量"
          aria-valuemin={0}
          aria-valuemax={Math.max(1, pack.energyCapacity)}
          aria-valuenow={pack.energy}
          title="内部机器缺电时使用共享缓存"
          style={{ "--fill": `calc((100% - 4px) * ${pack.energyCapacity ? pack.energy / pack.energyCapacity : 0})` } as CSSProperties}
        >
          <span>⚡ 共享缓存</span>
          <span>{Math.floor(pack.energy).toLocaleString()} / {pack.energyCapacity.toLocaleString()} EU</span>
          <PortHandle
            side={powerSide}
            id={portId(powerSide, ENERGY_SLOT)}
          />
        </div>
      )}
      {panel && (
        <div className="base-card-panel nodrag nopan nowheel">
          <label>
            工厂名称
            <input
              value={draftTitle ?? data.title}
              maxLength={40}
              onChange={(event) => guest ? setDraftTitle(event.target.value) : rename(event.target.value)}
              onBlur={() => {
                if (guest && draftTitle !== undefined && draftTitle !== data.title) rename(draftTitle);
                setDraftTitle(undefined);
              }}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
            />
          </label>
          <button type="button" onClick={() => setPanel(false)}>
            关闭
          </button>
        </div>
      )}
      <div
        className="cc-glance"
        data-node-detail="glance"
        data-count={`${pack.machines} 台`}
        data-name={data.title}
        aria-hidden
        style={
          artFailed
            ? picture?.iconPath
              ? { backgroundImage: `url(${picture.iconPath})` }
              : undefined
            : { backgroundImage: "url(/power-art/factory-pack.png)" }
        }
      />
    </div>
  );
});
