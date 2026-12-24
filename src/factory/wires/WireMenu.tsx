import { LASER_TUNNEL } from "../power/laser-tunnel";
import { WireSettings } from "./WireSettings";
import { useContext, useEffect, useRef, useState } from "react";
import { isCropFieldWire } from "../agriculture/breeding/crop-manager";
import { LanGuestActions } from "../../lan/guest-actions";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import { BoardMenu, MenuLine, MenuRow } from "../../items/board-menu/BoardMenu";
import type { BoardNode } from "../board/node-types";
import { isAccessWire, rateFactors, readPort, wireMaterialKind, wireRateLimit, type RateUnit, type Wire } from "./model";
import { useDebugMode } from "../board/debug-mode";
import { MAX_WIRE_VOLTAGE, MAX_WIRE_AMPS, validWirePower } from "./transport-devices";
export type WireMenuTarget = { id: string; x: number; y: number };
export function WireMenu({
  target,
  actualEdge,
  onClose,
  onInsert,
  onSetHidden,
}: {
  target: WireMenuTarget;
  actualEdge?: Wire;
  onClose: () => void;
  onSetHidden: (id: string, hidden: boolean) => void;
  onInsert: (edge: Wire, point: { x: number; y: number }) => void;
}) {
  const { deleteElements, getEdge, getNode, setEdges, updateEdgeData } = useReactFlow<BoardNode, Wire>();
  const guest = useContext(LanGuestActions);
  const [editing, setEditing] = useState(false);
  const [settings, setSettings] = useState(false);
  const debug = useDebugMode();
  const edge = actualEdge ?? getEdge(target.id);
  if (!edge) return null;
  const kind = readPort(getNode(edge.source), edge.sourceHandle)?.resource.kind;
  const laser = edge.data?.sourceRecipe.startsWith(LASER_TUNNEL);
  const accessLink = isCropFieldWire(edge) || isAccessWire(edge);
  const materialKind = wireMaterialKind(edge, getNode);
  if (settings && materialKind && edge.data) return <WireSettings edge={edge} kind={materialKind} onClose={onClose} />;
  if (editing && debug && !laser) return kind === "power" ? <PowerDialog edge={edge} onClose={onClose} /> : <SpeedDialog edge={edge} onClose={onClose} />;
  return (
    <BoardMenu x={target.x} y={target.y} label="连线菜单" onClose={onClose}>
      <MenuRow
        label="在此添加容器"
        disabled={
          accessLink || laser || !["item", "fluid", "power"].includes(
            readPort(getNode(edge.source), edge.sourceHandle)?.resource.kind ?? "",
          )
        }
        onClick={() => {
          onInsert(edge, target);
          onClose();
        }}
      />
      <MenuRow label={edge.data?.hidden ? "显示连线" : "隐藏连线"} disabled={!edge.data}
        onClick={() => {
          const hidden = !edge.data?.hidden;
          if (guest) guest({ type: "wire-hide", id: edge.id, hidden });
          else onSetHidden(edge.id, hidden);
          onClose();
        }} />
      {materialKind && <MenuRow label="连线设置" onClick={() => setSettings(true)} />}
      {(materialKind || laser) && <MenuRow
        label={edge.data?.paused ? "打开传输" : "关闭传输"}
        onClick={() => {
          const paused = !edge.data?.paused;
          if (guest) guest({ type: "wire-pause", id: edge.id, paused });
          else updateEdgeData(edge.id, { paused });
          onClose();
        }}
      />}
      <MenuRow label={kind === "power" ? "调整传输电压、电流" : "调整传输速度"} disabled={!debug || accessLink || laser} onClick={() => setEditing(true)} />
      <MenuRow
        label="清除路径控制点"
        disabled={!edge.data?.waypoints?.length}
        onClick={() => {
          if (guest) {
            guest({ type: "wire-clear-path", id: edge.id });
            onClose();
            return;
          }
          setEdges((edges) =>
            edges.map((wire) =>
              wire.id === edge.id ? { ...wire, data: { ...wire.data!, waypoints: [] } } : wire,
            ),
          );
          onClose();
        }}
      />
      <MenuLine />
      <MenuRow
        label="删除连线"
        danger
        onClick={() => {
          void deleteElements({ edges: [edge] });
          onClose();
        }}
      />
    </BoardMenu>
  );
}
function SpeedDialog({ edge, onClose }: { edge: Wire; onClose: () => void }) {
  const guest = useContext(LanGuestActions);
  const debug = useDebugMode();
  const { updateEdgeData, getEdge, getNode } = useReactFlow<BoardNode, Wire>();
  const [unit, setUnit] = useState<RateUnit>(edge.data?.unit || "/s");
  const [value, setValue] = useState(String((edge.data?.rate ?? 0) / rateFactors[unit]));
  // Unit changes repaint the input only; never recalculate the stored limit from rounded display text.
  const [rate, setRate] = useState(edge.data?.rate ?? 0);
  const input = useRef<HTMLInputElement>(null);
  const kind = readPort(getNode(edge.source), edge.sourceHandle)?.resource.kind;
  const noun = kind === "power" ? "EU" : kind === "fluid" ? "L" : "个";
  const previousFocus = useRef(document.activeElement);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
    return () => {
      if (previousFocus.current instanceof HTMLElement) previousFocus.current.focus();
    };
  }, []);
  const valid =
    value.trim() !== "" && Number.isFinite(rate) && rate >= 0 && rate <= wireRateLimit(edge, kind);
  return createPortal(
    <div className="wire-rate-backdrop" onPointerDown={onClose}>
      <form
        className="wire-rate-dialog ui-zoom"
        role="dialog"
        aria-modal="true"
        aria-label="调整传输速度"
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
          if (event.key === "Tab") {
            const fields = [
              ...event.currentTarget.querySelectorAll<HTMLElement>("input,select,button"),
            ];
            if (event.shiftKey && document.activeElement === fields[0]) {
              event.preventDefault();
              fields.at(-1)?.focus();
            } else if (!event.shiftKey && document.activeElement === fields.at(-1)) {
              event.preventDefault();
              fields[0]?.focus();
            }
          }
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (debug && valid && getEdge(edge.id)) {
            if (guest) guest({ type: "wire-rate", id: edge.id, rate, unit });
            else updateEdgeData(edge.id, { rate, unit });
            onClose();
          }
        }}
      >
        <header>
          调整传输速度
          <button type="button" onClick={onClose} aria-label="关闭速度设置">
            ×
          </button>
        </header>
        <label>
          传输上限{" "}
          <input
            ref={input}
            type="number"
            min={0}
            max={wireRateLimit(edge, kind) / rateFactors[unit]}
            step="any"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setRate(Number(event.target.value) * rateFactors[unit]);
            }}
          />
        </label>
        <select
          aria-label="传输速度单位"
          value={unit}
          onChange={(event) => {
            const next = event.target.value as RateUnit;
            if (value.trim() !== "" && Number.isFinite(rate))
              setValue(String(rate / rateFactors[next]));
            setUnit(next);
          }}
        >
          <option value="/t">每 tick（20 tick/秒）</option>
          <option value="/s">每秒</option>
          <option value="/min">每分钟</option>
          <option value="/hr">每小时</option>
        </select>
        <p>
          {valid
            ? kind === "power"
              ? `上限 ${(rate / 20).toLocaleString("zh-CN", { maximumFractionDigits: 6 })} EU/t，设为 0 暂停`
              : `每秒最多 ${Number(rate.toPrecision(8))} ${noun}，设为 0 暂停`
            : kind === "power"
              ? `请输入有效速度，上限 ${(wireRateLimit(edge, kind) / 20).toLocaleString()} EU/t`
              : "请输入有效速度，每秒上限 " + wireRateLimit(edge, kind).toLocaleString() + " " + noun}
        </p>
        <footer>
          <button type="button" onClick={onClose}>
            取消
          </button>
          <button type="submit" disabled={!valid}>
            确定
          </button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}
function PowerDialog({ edge, onClose }: { edge: Wire; onClose: () => void }) {
  const guest = useContext(LanGuestActions);
  const debug = useDebugMode();
  const { getEdge, updateEdgeData } = useReactFlow<BoardNode, Wire>();
  const [voltage, setVoltage] = useState(String(edge.data?.powerLimit?.voltage ?? 0));
  const [amps, setAmps] = useState(String(edge.data?.powerLimit?.amps ?? 0));
  const limit = { voltage: Number(voltage), amps: Number(amps) };
  const valid = voltage.trim() !== "" && amps.trim() !== "" && validWirePower(limit);
  return createPortal(
    <div className="wire-rate-backdrop" onPointerDown={onClose}>
      <form className="wire-rate-dialog wire-power-dialog ui-zoom" role="dialog" aria-modal="true" aria-label="调整传输电压、电流"
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") onClose();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (!debug || !valid || !getEdge(edge.id)) return;
          const rate = limit.voltage * limit.amps * 20;
          if (guest) guest({ type: "wire-rate", id: edge.id, rate, unit: "/t", powerLimit: limit });
          else updateEdgeData(edge.id, { rate, unit: "/t", powerLimit: limit });
          onClose();
        }}>
        <header>调整传输电压、电流<button type="button" onClick={onClose}>×</button></header>
        <label>最大电压 V
          <input autoFocus type="number" min={0} max={MAX_WIRE_VOLTAGE} step={1}
            value={voltage} onChange={(event) => setVoltage(event.target.value)} />
        </label>
        <label>最大电流 A
          <input type="number" min={0} max={MAX_WIRE_AMPS} step={1}
            value={amps} onChange={(event) => setAmps(event.target.value)} />
        </label>
        <p>{valid ? "额定上限 " + (limit.voltage * limit.amps).toLocaleString() + " EU/t，设为 0 暂停"
          : "电压上限 " + MAX_WIRE_VOLTAGE.toLocaleString() + "，电流上限 " + MAX_WIRE_AMPS.toLocaleString() + " A"}</p>
        <footer><button type="button" onClick={onClose}>取消</button><button disabled={!valid} type="submit">确定</button></footer>
      </form>
    </div>, document.body,
  );
}
