import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getInventory, setInventory, useSyncTimeVialLedger } from "../../inventory/store";
import { McFloatingTip } from "../../items/nei/McTip";
import { formatVialTime, grantTimeVialMinutes, timeVialBalance, timeVialLedger } from "./time-vial";

import "./time-vial.css";

function TimeVialDebugDialog({ availableMs, close }: { availableMs: number; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);
  return createPortal(
    <dialog ref={dialog} className="wire-rate-dialog time-vial-dialog ui-zoom" aria-label="设置时间之瓶可用时长"
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <form onSubmit={(event) => {
        event.preventDefault();
        const bag = getInventory();
        const ledger = grantTimeVialMinutes(bag.timeVial, /^\d+$/.test(value.trim()) ? Number(value) : 0);
        if (!ledger) { setError("请输入有效的正整数分钟数"); return; }
        setInventory({ ...bag, timeVial: ledger });
        close();
      }}>
        <header>设置时间之瓶可用时长<button type="button" onClick={close} aria-label="关闭">×</button></header>
        <p>当前可用时长 · {formatVialTime(availableMs)}</p>
        <label>增加时长（分钟） <input autoFocus type="text" inputMode="numeric" value={value}
          onChange={(event) => { setValue(event.target.value); setError(""); }} /></label>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={close}>取消</button>
          <button type="submit" disabled={!value.trim()}>确认增加</button>
        </footer>
      </form>
    </dialog>, document.body);
}

export function TimeVialButton({ held, toggle, debug, cancelHeld }: {
  held: boolean; toggle: () => void; debug: boolean; cancelHeld: () => void;
}) {
  const saved = useSyncTimeVialLedger();
  const [hover, setHover] = useState<{ x: number; y: number }>();
  const cursor = useRef<HTMLSpanElement>(null);
  const [debugOpen, setDebugOpen] = useState(false);
  const holdTimer = useRef<number>();
  const suppressClick = useRef(false);
  function stopHold() {
    window.clearTimeout(holdTimer.current);
    holdTimer.current = undefined;
  }
  useEffect(() => {
    if (!debug) setDebugOpen(false);
    window.addEventListener("blur", stopHold);
    return () => {
      stopHold();
      window.removeEventListener("blur", stopHold);
    };
  }, [debug]);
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
      onPointerDown={(event) => {
        suppressClick.current = false;
        if (!debug || event.button !== 0) return;
        stopHold();
        holdTimer.current = window.setTimeout(() => {
          holdTimer.current = undefined;
          suppressClick.current = true;
          setHover(undefined);
          cancelHeld();
          setDebugOpen(true);
        }, 10_000);
      }}
      onPointerUp={stopHold} onPointerCancel={stopHold}
      onPointerLeave={() => { setHover(undefined); stopHold(); }} onClick={(event) => {
        if (suppressClick.current) { suppressClick.current = false; return; }
        position.current = { x: event.clientX, y: event.clientY };
        setHover(undefined);
        if (!getInventory().held) toggle();
      }}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor"
        strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 1.5h4M6.5 1.5v3L4.2 6.8a2 2 0 0 0-.6 1.4v4.3a1.5 1.5 0 0 0 1.5 1.5h5.8a1.5 1.5 0 0 0 1.5-1.5V8.2a2 2 0 0 0-.6-1.4L9.5 4.5v-3M8 8v2l1.4 1" />
      </svg>
    </button>
    {debug && debugOpen && <TimeVialDebugDialog availableMs={availableMs} close={() => setDebugOpen(false)} />}
    {hover && <McFloatingTip x={hover.x} y={hover.y} lines={[
      { text: "时间之瓶", tone: "name" },
      { text: "每次使用消耗 1 分钟，刷新 30 秒加速" },
      { text: `存档累计在线 · ${formatVialTime(ledger.onlineMs)}` },
      { text: `可用时长 · ${formatVialTime(availableMs)}` },
      { text: `今日赠送剩余 · ${formatVialTime(dailyMs)}／2 小时` },
    ]} />}
    {held && createPortal(<span ref={cursor} className="time-vial-cursor" aria-hidden style={{
      transform: `translate(${position.current.x + 13}px, ${position.current.y + 13}px)`,
      backgroundImage: `url(${import.meta.env.BASE_URL}power-art/time-vial.png)`,
    }} />, document.body)}
  </>;
}
