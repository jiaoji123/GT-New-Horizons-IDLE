import { useState, type CSSProperties, type ReactNode } from "react";
import { McFloatingTip, type McTipLine } from "../../items/nei/McTip";
import {
  energyCapacity,
  energyAmps,
  TIER_NAMES,
  VOLTAGES,
  type EnergyState,
} from "./model";
import "./energy.css";
export function EnergyBar({ energy, inputAmps = energyAmps(energy), outputAmps, capacity = energyCapacity(energy), recipeDraw, outputVoltage, notes, children }: {
  energy: EnergyState; inputAmps?: number; outputAmps?: number; capacity?: number; recipeDraw?: number | null; outputVoltage?: number; notes?: readonly string[]; children?: ReactNode;
}) {
  const [hover, setHover] = useState<{ x: number; y: number }>();
  const info = `${TIER_NAMES[energy.tier]} ${outputVoltage ?? VOLTAGES[energy.tier]} V · 最大${outputAmps === undefined ? "输入" : "输出"} ${outputAmps ?? inputAmps} A`;
  const stored = `${Math.floor(energy.stored).toLocaleString()} / ${capacity.toLocaleString()} EU`;
  const showTip = outputAmps !== undefined || recipeDraw !== undefined || !!notes?.length;
  const lines: McTipLine[] = [{ text: "电量缓存", tone: "name" }, { text: info }, { text: stored }];
  if (outputAmps === undefined && recipeDraw !== undefined)
    lines.push({ text: recipeDraw == null ? "当前配方耗电 · 等待加工" : `当前配方耗电 · ${recipeDraw.toLocaleString()} EU/t` });
  if (notes) lines.push(...notes.map((text) => ({ text })));
  const percent = capacity > 0 ? Math.min(100, (energy.stored / capacity) * 100) : 0;
  return (
    <div
      className="cc-foot cc-row energy-bar nodrag"
      data-node-energy=""
      data-side={outputAmps === undefined ? "input" : undefined}
      data-port={outputAmps === undefined ? "" : undefined}
      role="progressbar"
      aria-label="电量缓存"
      aria-valuemin={0}
      aria-valuemax={capacity}
      aria-valuenow={energy.stored}
      title={showTip ? undefined : `${info}\n${stored}\n拖动整条缓存条连接电源，电源须为同电压等级`}
      onPointerMove={!showTip ? undefined : (event) => {
        if (event.buttons === 0) setHover({ x: event.clientX, y: event.clientY });
      }}
      onPointerLeave={() => setHover(undefined)}
      onPointerDown={() => setHover(undefined)}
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
      {showTip && hover && <McFloatingTip lines={lines} x={hover.x} y={hover.y} />}
    </div>
  );
}
