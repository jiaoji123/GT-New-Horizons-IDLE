import { useEffect, useRef, useState } from "react";
import { validRecipeCopyLimit } from "./machine-recipes";

export function RecipeCopyLimitInput({ used, total, limit, onCommit }: {
  used: number; total: number; limit?: number; onCommit: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const cancel = useRef(false);
  const root = useRef<HTMLSpanElement>(null);
  const current = useRef({ used, total, limit, draft, onCommit });
  current.current = { used, total, limit, draft, onCommit };
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY) return;
      event.preventDefault(); event.stopPropagation();
      const state = current.current;
      const parsed = state.draft === undefined || !/^\d+$/.test(state.draft) ? NaN : Number(state.draft);
      const base = validRecipeCopyLimit(parsed) ? parsed : state.limit ?? state.total;
      const next = Math.max(0, Math.min(state.total, base + (event.deltaY < 0 ? 1 : -1)));
      if (state.draft !== undefined) {
        current.current.draft = String(next);
        setDraft(String(next));
      } else {
        current.current.limit = next;
        state.onCommit(next);
      }
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);
  const title = `实际占用 ${used}/${total} 台 · 分配上限 ${limit === undefined ? "AUTO" : limit}\n左键输入数量（0 禁止新加工） · 滚轮增减 · 右键恢复 AUTO`;
  return <span ref={root} className="machine-shared-copy-limit nodrag nopan nowheel" title={title}
    onContextMenu={event => {
      event.preventDefault(); event.stopPropagation(); cancel.current = true;
      setDraft(undefined); onCommit(null);
    }}>
    {draft === undefined ? <button type="button" aria-label="设置配方机器分配上限"
      onClick={event => { event.stopPropagation(); cancel.current = false; setDraft(String(limit ?? total)); }}>
      ×{used}{limit !== undefined ? `/${limit}` : ""}
    </button> : <input autoFocus type="text" inputMode="numeric" aria-label="配方机器分配上限"
      value={draft} onFocus={event => event.currentTarget.select()}
      onChange={event => setDraft(event.currentTarget.value)}
      onBlur={event => {
        const text = event.currentTarget.value.trim();
        const value = /^\d+$/.test(text) ? Number(text) : NaN;
        if (!cancel.current && validRecipeCopyLimit(value)) onCommit(Math.min(total, value));
        cancel.current = false; setDraft(undefined);
      }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Enter" || event.key === "Escape") {
          event.preventDefault(); cancel.current = event.key === "Escape"; event.currentTarget.blur();
        }
      }} />}
  </span>;
}
