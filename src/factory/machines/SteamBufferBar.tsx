import { useState, type CSSProperties } from "react";
import { McFloatingTip, type McTipLine } from "../../items/nei/McTip";
import { wasRecentWireDrop } from "../../original/connection-drag";
import type { MachineNode } from "./MachineCard";
import type { MachineRecipeState } from "./machine-recipes";
import { STEAM_INPUT, isSteamBufferSlot, steamBufferCapacity, steamStored } from "./steam-buffer";
import { PortHandle } from "../wires/PortHandle";
import { portId } from "../wires/model";
import "../energy/energy.css";

export function SteamBufferBar({ data, runtime, transfer }: { data: MachineNode["data"]; runtime?: MachineRecipeState;
  transfer?: (right: boolean) => void }) {
  const [hover, setHover] = useState<{ x: number; y: number }>();
  const stored = steamStored(data), capacity = steamBufferCapacity(data);
  const amount = Math.floor(stored).toLocaleString() + " / " + capacity.toLocaleString() + " L";
  const fuel = runtime?.recipe.inputs.find((slot) => isSteamBufferSlot(runtime.recipe, slot));
  const rate = (fuel && runtime ? fuel.amount / runtime.recipe.durationTicks : 0) * (runtime?.processing?.batches ?? 1);
  const lines: McTipLine[] = [{ text: "蒸汽缓存", tone: "name" }, { text: amount },
    { text: rate > 0 ? "当前配方消耗 · " + rate.toLocaleString() + " L/t" : "当前配方消耗 · 等待加工" },
    { text: "拖动连接蒸汽管道；手持流体容器左键注入、右键取出" }];
  return <div className="cc-foot cc-row energy-bar nodrag" data-node-energy="" data-side="input" data-port={transfer ? "" : undefined}
    role="progressbar" aria-label="蒸汽缓存" aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={stored}
    style={{ "--fill": `calc((100% - 4px) * ${capacity ? Math.min(1, stored / capacity) : 0})`,
      "--tone": "#b1b1b1", "--cc-foot-fill": "#b1b1b1" } as CSSProperties}
    onPointerMove={(event) => { if (!event.buttons) setHover({ x: event.clientX, y: event.clientY }); }}
    onPointerLeave={() => setHover(undefined)} onPointerDown={() => setHover(undefined)}
    onClick={(event) => { if (!transfer || wasRecentWireDrop()) return; event.stopPropagation(); transfer(false); }}
    onContextMenu={(event) => { if (!transfer) return; event.preventDefault(); event.stopPropagation(); transfer(true); }}>
    <span>蒸汽</span><span>{amount}</span>
    {transfer && <PortHandle side="input" id={portId("input", STEAM_INPUT)} />}
    {hover && <McFloatingTip lines={lines} x={hover.x} y={hover.y}/>}
  </div>;
}
