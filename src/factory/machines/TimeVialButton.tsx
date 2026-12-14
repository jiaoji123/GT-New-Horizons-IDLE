import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FlaskConical } from "lucide-react";
import { getInventory, useSyncTimeVialLedger } from "../../inventory/store";
import { McFloatingTip } from "../../items/nei/McTip";
import { formatVialTime, timeVialBalance, timeVialLedger } from "./time-vial";

export function TimeVialButton({ held, toggle }: { held: boolean; toggle: () => void }) {
  const saved = useSyncTimeVialLedger();
  const [hover, setHover] = useState<{ x: number; y: number }>();
  const cursor = useRef<HTMLSpanElement>(null);
  const position = useRef({ x: -100, y: -100 });
  useEffect(() => {
    if (!held) return;
    const move = (event: PointerEvent) => {
      position.current = { x: event.clientX, y: event.clientY };
      if (cursor.current) cursor.current.style.transform = `translate(${event.clientX + 13}px, ${event.clientY + 13}px)`;
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [held]);
  const ledger = timeVialLedger(saved);
  const { dailyMs, availableMs } = timeVialBalance(ledger);
  return <>
    <button type="button" className="mb-key nodrag nopan" data-icon data-open={held || undefined}
      aria-label="时间之瓶" aria-pressed={held} onPointerMove={(event) => setHover({ x: event.clientX, y: event.clientY })}
      onPointerLeave={() => setHover(undefined)} onClick={(event) => {
        position.current = { x: event.clientX, y: event.clientY };
        setHover(undefined);
        if (!getInventory().held) toggle();
      }}>
      <FlaskConical size={16} aria-hidden />
    </button>
    {hover && <McFloatingTip x={hover.x} y={hover.y} lines={[
      { text: "时间之瓶", tone: "name" },
      { text: "每次使用消耗 1 分钟，刷新 30 秒加速" },
      { text: `存档累计在线 · ${formatVialTime(ledger.onlineMs)}` },
      { text: `可用时长 · ${formatVialTime(availableMs)}` },
      { text: `今日赠送剩余 · ${formatVialTime(dailyMs)}／2 小时` },
    ]} />}
    {held && createPortal(<span ref={cursor} aria-hidden style={{
      position: "fixed", left: 0, top: 0, transform: `translate(${position.current.x + 13}px, ${position.current.y + 13}px)`,
      color: "#9bd9ff", filter: "drop-shadow(1px 2px 2px #000)", zIndex: 9999, pointerEvents: "none",
    }}><FlaskConical size={26} fill="#254d73" /></span>, document.body)}
  </>;
}
