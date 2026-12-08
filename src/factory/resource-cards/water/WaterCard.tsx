import { useCardFluidSlot } from "../../wires/use-card-fluid-slot";
import type { MachinePayments } from "../../machines/machine-payments";
import { memo, useEffect, useState } from "react";
import type { Node, NodeProps } from "@xyflow/react";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import { loadResource } from "../../machines/useMachinePicture";
import { ResourceArt } from "../../../items/ResourceArt";
import { getFallbackFluidColor } from "../../../original/clean/fluid-colors";
import type { IndexedResource } from "../../../items/types";
import { LookupRow, type LookupHandlers } from "../../../recipes/browser/LookupRow";
import { portId } from "../../wires/model";
import {
  WATER_ID,
  WATER_PER_SECOND,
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
  const transferFluid = useCardFluidSlot(id);
  const rate = WATER_PER_SECOND;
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
        <CardTitle id={id}>{data.title}</CardTitle>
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
            onSlotTransfer={(right) => transferFluid("outputs", WATER_ID, right)}
            keyboardBrowseOnly
            handlers={outputHandlers}
          />
        </div>
      </div>
      <div className="water-status nodrag">
        <span>
          自动产水 · {rate.toLocaleString()} L/s ·{" "}
          {data.water.paused ? "已关闭" : full ? "输出槽已满" : "产水中"}
        </span>
      </div>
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
