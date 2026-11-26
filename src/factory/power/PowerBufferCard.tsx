import type { Node, NodeProps } from "@xyflow/react";
import { ENERGY_SLOT, VOLTAGES } from "../energy/model";
import { PixelBolt } from "../../items/chrome/pixel-icons";
import { PortHandle } from "../wires/PortHandle";
import { portId } from "../wires/model";
import "../../original/drawer.css";
import "../containers/fluids/fluids.css";
import "./power-buffer.css";

export type PowerBufferNode = Node<
  {
    title: string;
    /** Voltage tier; the card is created at LV and holds 64 times that tier's voltage. */
    tier: number;
    stored: number;
  },
  "power"
>;

export const powerCapacity = (tier: number) => VOLTAGES[tier] * 64;

/** A power container: the fluid container's drawer skin in yellow, holding EU instead of L. */
export function PowerBufferCard({ data, selected }: NodeProps<PowerBufferNode>) {
  const capacity = powerCapacity(data.tier),
    percent = Math.min(100, (100 * data.stored) / capacity),
    shown = Math.floor(data.stored).toLocaleString();
  return (
    <div className="cd-wrap wire-tank power-tank">
      <div
        className="cd"
        data-node-glance-root=""
        data-kind="power"
        data-selected={selected || undefined}
      >
        <div className="cd-edge" aria-hidden data-rate={shown} data-zero={data.stored <= 0 ? "" : undefined} />
        <span
          className="buffer-glance-count"
          data-node-detail="glance"
          data-zero={data.stored <= 0 ? "" : undefined}
        >
          {shown}
        </span>
        <div className="cd-fill" aria-hidden>
          <span className="tank-level" style={{ height: `${percent}%` }} />
          <div className="cd-bar" />
        </div>
        <span className="cd-icon">
          <PixelBolt className="power-tank-bolt" />
        </span>
        <div className="cd-body" title={`电量容器 · ${shown} / ${capacity.toLocaleString()} EU`}>
          <span className="cd-num" data-small={data.stored >= 10000 || undefined}>
            {shown}
          </span>
          <span className="cd-name">电量 EU</span>
          <span className="buffer-capacity">
            Lv{data.tier} · {capacity.toLocaleString()} EU
          </span>
          <PortHandle id={portId("input", ENERGY_SLOT)} side="input" />
          <PortHandle id={portId("output", ENERGY_SLOT)} side="output" />
        </div>
      </div>
    </div>
  );
}
