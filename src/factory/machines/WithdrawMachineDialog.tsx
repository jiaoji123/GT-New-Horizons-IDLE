import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function WithdrawMachineDialog({ title, maximum, onClose, onConfirm }: {
  title: string; maximum: number; onClose: () => void;
  onConfirm: (amount: number, done: (ok: boolean) => void) => void;
}) {
  const [value, setValue] = useState("1");
  const [pending, setPending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); input.current?.select(); }, []);
  const amount = /^\d+$/.test(value.trim()) ? Number(value) : 0;
  const valid = Number.isSafeInteger(amount) && amount >= 1 && amount <= maximum;
  return createPortal(
    <div className="wire-rate-backdrop" onPointerDown={() => { if (!pending) onClose(); }}>
      <form className="wire-rate-dialog ui-zoom" role="dialog" aria-modal="true" aria-label="取出堆叠机器"
        onPointerDown={event => event.stopPropagation()}
        onKeyDown={event => {
          if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (!pending) onClose(); }
          if (event.key === "Tab") {
            const fields = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("input:not(:disabled),button:not(:disabled)"));
            if (event.shiftKey && document.activeElement === fields[0]) { event.preventDefault(); fields.at(-1)?.focus(); }
            else if (!event.shiftKey && document.activeElement === fields.at(-1)) { event.preventDefault(); fields[0]?.focus(); }
          }
        }}
        onSubmit={event => {
          event.preventDefault();
          if (!valid || pending) return;
          setPending(true);
          onConfirm(amount, ok => { setPending(false); if (ok) onClose(); });
        }}>
        <header>取出堆叠机器<button type="button" disabled={pending} onClick={onClose} aria-label="关闭">×</button></header>
        <p>{title} · 最多可取出 {maximum} 台，至少保留1台。</p>
        <label>取出数量 <input ref={input} type="text" inputMode="numeric" value={value}
          disabled={pending} onChange={event => setValue(event.target.value)} /></label>
        <p>正在加工的机器不能取出，超出新容量的电量会清除。</p>
        <footer>
          <button type="button" disabled={pending} onClick={onClose}>取消</button>
          <button type="submit" disabled={!valid || pending}>确认</button>
        </footer>
      </form>
    </div>, document.body);
}
