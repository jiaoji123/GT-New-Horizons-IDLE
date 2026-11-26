import type { MachinePayments } from "../../machines/machine-payments";
import { anchorOf, type MenuAnchor } from "../../../items/board-menu/MenuPortal";
import { LanGuestActions } from "../../../lan/guest-actions";
import { SourceSettings } from "../../power/SourceSettings";
import { setPlannerSetting } from "../../power/source-settings";
import { memo, useContext, useEffect, useState } from "react";
import { useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { openCardActions } from "../../board/BoardContextMenu";
import { loadResource } from "../../machines/useMachinePicture";
import { ResourceArt } from "../../../items/ResourceArt";
import { getFallbackFluidColor } from "../../../original/clean/fluid-colors";
import type { IndexedResource } from "../../../items/types";
import { LookupRow, type LookupHandlers } from "../../../recipes/browser/LookupRow";
import { portId } from "../../wires/model";
import {
  WATER_ID,
  WATER_SETTINGS,
  waterRate,
  WATER_SLOT_CAPACITY,
  isWaterFull,
  type WaterState,
} from "./water-core";
import "../../../original/clean/clean.css";
import "./water.css";

export type WaterNode = Node<{ title: string; paidDevices?: MachinePayments; water: WaterState }, "water">;

const outputHandlers: LookupHandlers = {
  onBrowseResource: () => {},
  onHoverSlot: () => {},
  onChipMenu: (event) => {
    event.preventDefault();
    event.stopPropagation();
  },
};

/**
 * A water tank: no inputs and no fuel, it fills its one output slot with water while the slot has room. The card is
 * laid out like the oil field, without a collect button.
 */
export const WaterCard = memo(function WaterCard({ id, data, selected }: NodeProps<WaterNode>) {
  const [settings, setSettings] = useState<MenuAnchor>();
  const { getNode, updateNodeData } = useReactFlow<WaterNode>();
  const guest = useContext(LanGuestActions);
  const rate = waterRate(data.water);
  const [resource, setResource] = useState<IndexedResource>({
    id: WATER_ID,
    kind: "fluid",
    displayName: "水",
    recipeCount: 0,
  });
  const [artFailed, setArtFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void loadResource("fluid", WATER_ID).then(
      (loaded) => {
        if (active) setResource(loaded);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, []);
  const stored = Math.floor(data.water.buffer);
  const full = isWaterFull(data.water);
  return (
    <div
      className="cc-card base-empty-card water-card"
      data-node-glance-root=""
      data-selected={selected ? "" : undefined}
    >
      <div className="cc-head card-drag">
        <button
          className="cc-key nodrag"
          data-glyph="menu"
          aria-label="集水器操作"
          onClick={(e) => openCardActions(id, e.currentTarget)}
        />
        <button type="button" className="cc-key nodrag" data-glyph="gear" aria-label="机器设置"
          data-menu-anchor="" aria-expanded={!!settings}
          onClick={(event) => setSettings(settings ? undefined : anchorOf(event.currentTarget))} />
        <div className="cc-name">{data.title}</div>
      </div>
      <div className="cc-pic">
        {artFailed ? (
          <span className="cc-machine base-machine-art">
            <ResourceArt resource={resource} iconPixelSize={109} />
          </span>
        ) : (
          <img
            className="cc-art"
            src="/power-art/water-tank.png"
            alt=""
            draggable={false}
            onError={() => setArtFailed(true)}
          />
        )}
        <div className="cc-count base-machine-count water-count" data-run={stored.toLocaleString()}>
          <span>缓存 L</span>
        </div>
      </div>
      <div className="cc-rail" data-side="output">
        <div className="nodrag">
          <LookupRow
            side="output"
            resource={{ ...resource, amount: 1 }}
            amount={{ text: stored.toLocaleString(), unit: "L" }}
            tip={`输出缓存 ${stored.toLocaleString()} / ${WATER_SLOT_CAPACITY.toLocaleString()} L · 自动产水 ${rate.toLocaleString()} L/s`}
            handleId={portId("output", WATER_ID)}
            keyboardBrowseOnly
            handlers={outputHandlers}
          />
        </div>
      </div>
      <div className="water-status nodrag">
        <span>
          自动产水 · {rate.toLocaleString()} L/s ·{" "}
          {data.water.paused ? "已关闭" : full ? "输出槽已满" : rate ? "产水中" : "停止产水"}
        </span>
      </div>
      {settings && <SourceSettings anchor={settings} info={{ ...WATER_SETTINGS, settings: data.water.settings }}
        onClose={() => setSettings(undefined)} onChange={(key, value) => {
          if (guest) {
            guest({ type: "nonrecipe-setting", id, key, value });
            return;
          }
          const current = getNode(id);
          if (!current) return;
          const next = setPlannerSetting({ ...WATER_SETTINGS, settings: current.data.water.settings }, key, value);
          if (next) updateNodeData(id, { water: { ...current.data.water, settings: next.settings } });
        }} />}
      <div
        className="cc-glance"
        data-node-detail="glance"
        data-count={stored.toLocaleString()}
        data-name={data.title}
        aria-hidden
        style={
          artFailed
            ? { background: resource.dominantColor ?? getFallbackFluidColor(WATER_ID) }
            : { backgroundImage: "url(/power-art/water-tank.png)" }
        }
      />
    </div>
  );
});
