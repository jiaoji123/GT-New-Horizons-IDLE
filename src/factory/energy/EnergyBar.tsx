import type { CSSProperties, ReactNode } from "react";
import {
  energyCapacity,
  energyAmps,
  TIER_NAMES,
  VOLTAGES,
  type EnergyState,
} from "./model";
import "./energy.css";
export function EnergyBar({ energy, inputAmps = energyAmps(energy), capacity = energyCapacity(energy), children }: {
  energy: EnergyState; inputAmps?: number; capacity?: number; children?: ReactNode;
}) {
  const percent = Math.min(100, (energy.stored / capacity) * 100);
  return (
    <div
      className="cc-foot cc-row energy-bar nodrag"
      data-node-energy=""
      data-side="input"
      data-port=""
      role="progressbar"
      aria-label="电量缓存"
      aria-valuemin={0}
      aria-valuemax={capacity}
      aria-valuenow={energy.stored}
      title={`${TIER_NAMES[energy.tier]} ${VOLTAGES[energy.tier]} V · 最大输入${inputAmps} A\n${Math.floor(energy.stored).toLocaleString()} / ${capacity.toLocaleString()} EU\n拖动整条缓存条连接电源，电源须为同电压等级`}
      style={{ "--fill": `calc((100% - 4px) * ${percent / 100})` } as CSSProperties}
    >
      <span data-energy-label="tier">
        <span data-energy-label="bolt">⚡</span>{" "}<span data-energy-label="voltage">{TIER_NAMES[energy.tier]}</span>
      </span>
      <span data-energy-label="stored">
        <span data-energy-label="current">{Math.floor(energy.stored).toLocaleString()}</span>{" / "}
        <span data-energy-label="capacity">{capacity.toLocaleString()} EU</span>
      </span>
      {children}
    </div>
  );
}
