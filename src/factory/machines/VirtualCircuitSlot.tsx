import { useState } from "react";
import { X } from "lucide-react";
import { anchorOf, MenuPortal, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { McFloatingTip } from "../../items/nei/McTip";
import { MAX_CIRCUIT } from "./virtual-circuit";
import "./virtual-circuit.css";

function CircuitArt({ value }: { value: number }) {
  return <img src={value ? `/machine-gui/circuits/${value}.png` : "/machine-gui/virtual-circuit.png"}
    data-empty={!value || undefined} alt="" draggable={false} />;
}

export function VirtualCircuitSlot({ value = 0, onChange }: { value?: number; onChange?: (value: number) => void }) {
  const [anchor, setAnchor] = useState<MenuAnchor>();
  const [hover, setHover] = useState<{ x: number; y: number }>();
  const cycle = (delta: number) => onChange?.((value + delta + MAX_CIRCUIT + 1) % (MAX_CIRCUIT + 1));
  const locked = !onChange;
  const current = value || "无";
  return <>
    <button type="button" className="virtual-circuit-slot virtual-circuit-trigger nodrag nopan nowheel"
      aria-label={`虚拟电路板槽，配置 ${current}`}
      aria-disabled={locked || undefined}
      onPointerMove={(event) => setHover({ x: event.clientX, y: event.clientY })}
      onPointerLeave={() => setHover(undefined)}
      onClick={(event) => {
        event.stopPropagation();
        if (locked) return;
        if (event.shiftKey) {
          setAnchor(anchorOf(event.currentTarget));
          setHover(undefined);
        } else cycle(1);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (event.shiftKey) onChange?.(0);
        else cycle(-1);
      }}
      onWheel={(event) => {
        event.stopPropagation();
        if (event.deltaY) cycle(event.deltaY < 0 ? 1 : -1);
      }}>
      <CircuitArt value={value} />
    </button>
    {hover && (locked || !anchor) && <McFloatingTip x={hover.x} y={hover.y} lines={[
      { text: "虚拟电路板槽", tone: "name" },
      { text: `配置  ${current}` },
      ...(locked ? [{ text: "编号由当前配方锁定" }] : [{ text: "左键／右键／滚轮切换" },
      { text: "Shift＋左键打开配置" },
      { text: "Shift＋右键清空" }]),
    ]} />}
    {anchor && onChange && <MenuPortal anchor={anchor} width={306} maxHeight={230} label="配置电路"
      onClose={() => setAnchor(undefined)} className="virtual-circuit-menu">
      <div className="virtual-circuit-title"><strong>配置电路</strong>
        <button type="button" className="virtual-circuit-close" aria-label="关闭" onClick={() => setAnchor(undefined)}><X size={14} /></button>
      </div>
      <div className="virtual-circuit-current">
        <span>当前</span>
        <button type="button" className="virtual-circuit-slot" title="清空配置" aria-label="清空配置"
          onClick={() => { onChange(0); setAnchor(undefined); }}><CircuitArt value={value} /></button>
      </div>
      <div className="virtual-circuit-grid">
        {Array.from({ length: MAX_CIRCUIT }, (_, i) => i + 1).map((number) => <button key={number} type="button"
          className="virtual-circuit-slot" role="menuitemradio" aria-checked={value === number}
          aria-label={`电路配置 ${number}`} title={`电路配置 ${number}`}
          onClick={() => { onChange(number); setAnchor(undefined); }}><CircuitArt value={number} /></button>)}
      </div>
    </MenuPortal>}
  </>;
}
