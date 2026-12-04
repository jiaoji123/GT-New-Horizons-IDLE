import { useContext } from "react";
import { LanGuestActions } from "../../lan/guest-actions";
import { powerText, useBoardDisplay } from "../board/display-settings";
import { type NodeProps, useReactFlow } from "@xyflow/react";
import type { MachineNode } from "../machines/MachineCard";
import { openCardActions } from "../board/BoardContextMenu";
import { CardTitle } from "../board/CardTitle";
import { PortHandle } from "../wires/PortHandle";
import { portId } from "../wires/model";
import { ENERGY_SLOT, TIER_NAMES, VOLTAGES } from "./model";
import "./energy.css";
export function DebugPowerCard({ id, data, selected }: NodeProps<MachineNode>) {
  const guest = useContext(LanGuestActions);
  const { powerUnit } = useBoardDisplay();
  const { updateNodeData } = useReactFlow<MachineNode>();
  const source = data.debugPower!;
  const update = (patch: Partial<typeof source>) =>
    guest ? guest({ type: "debug-power", id, patch }) : updateNodeData(id, { debugPower: { ...source, ...patch } });
  return (
    <div className="debug-power-card" data-selected={selected || undefined}>
      <div className="cc-head card-drag">
        <button
          className="cc-key nodrag"
          data-glyph="menu"
          aria-label="电源操作"
          onClick={(e) => openCardActions(id, e.currentTarget)}
        />
        <CardTitle id={id}>{data.title}</CardTitle>
      </div>
      <div className="debug-power-settings nodrag nopan nowheel">
        <label>
          电压
          <select
            aria-label="DEBUG电源电压"
            value={source.tier}
            onChange={(e) => update({ tier: Number(e.target.value) })}
          >
            {TIER_NAMES.map((name, i) => (
              <option key={name} value={i}>
                {name} · {VOLTAGES[i]} V
              </option>
            ))}
          </select>
        </label>
        <label>
          最大电流
          <select
            aria-label="DEBUG电源电流"
            value={source.amps}
            onChange={(e) => update({ amps: Number(e.target.value) })}
          >
            {[1, 2, 4, 8, 16].map((a) => (
              <option key={a} value={a}>
                {a} A
              </option>
            ))}
          </select>
        </label>
        <button onClick={() => update({ enabled: !source.enabled })}>
          {source.enabled ? "关闭电源" : "启动电源"}
        </button>
        <button
          aria-pressed={source.enabled && !!source.globalSupply}
          onClick={() => update(source.enabled && source.globalSupply
            ? { globalSupply: false }
            : { enabled: true, globalSupply: true })}
        >
          全局供电
        </button>
      </div>
      <div
        className="cc-row debug-power-output nodrag"
        data-side="output"
        data-port=""
        title="拖动连接机器底部电量缓存条"
      >
        ⚡ {source.enabled ? "供电中" : "已关闭"} · 上限{" "}
        {powerText(VOLTAGES[source.tier] * source.amps, powerUnit, source.tier)}
        <PortHandle side="output" id={portId("output", ENERGY_SLOT)} />
      </div>
    </div>
  );
}
