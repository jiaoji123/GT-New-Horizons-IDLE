import { useEffect, useRef, useState } from "react";
import { wheelChangesValues } from "../../original/device-settings";
import { validRecipePriority } from "./machine-recipes";

function parsePriority(text: string) {
  const clean = text.trim();
  const value = clean === "" ? 0 : /^[-+]?\d+$/.test(clean) ? Number(clean) : NaN;
  return validRecipePriority(value) ? value : undefined;
}

/** Like the original count control: a bare reading, a temporary editor, and
 * native wheel steps that never reach the camera when value-wheel is enabled. */
export function RecipePriorityInput({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<string>();
  const root = useRef<HTMLDivElement>(null);
  const cancelled = useRef(false);
  const latest = useRef({ value, wheelValue: value, draft, onCommit });
  if (latest.current.value !== value) {
    latest.current.value = value;
    latest.current.wheelValue = value;
  }
  latest.current.draft = draft;
  latest.current.onCommit = onCommit;
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY || !wheelChangesValues()) return;
      event.preventDefault();
      event.stopPropagation();
      const state = latest.current;
      const editing = state.draft !== undefined;
      const before = editing ? parsePriority(state.draft!) ?? state.value : state.wheelValue;
      const step = event.deltaY < 0 ? 1 : -1;
      const next = Math.max(Number.MIN_SAFE_INTEGER, Math.min(Number.MAX_SAFE_INTEGER, before + step));
      if (editing) {
        state.draft = String(next);
        setDraft(state.draft);
      } else if (next !== before) {
        state.wheelValue = next;
        state.onCommit(next);
      }
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);

  return <div ref={root} className="machine-shared-priority nodrag nopan nowheel"
    data-wheel-value="" title="优先级：点击填写，滚轮上增下减；数值越大优先度越高，同值从上到下。"
    onContextMenu={event => event.stopPropagation()}>
    <span>优先级</span>
    {draft === undefined ? <button type="button" className="machine-shared-priority-value"
      aria-label={`配方优先级 ${value}，点击编辑`}
      onClick={event => {
        event.stopPropagation();
        cancelled.current = false;
        setDraft(String(value));
      }}>{value}</button> :
      <input autoFocus type="text" inputMode="numeric" size={1} aria-label="配方优先级" value={draft}
        style={{ width: `calc(${Math.max(3, draft.length + 1)}ch + 8px)` }}
        onFocus={event => event.currentTarget.select()}
        onPointerDown={event => event.stopPropagation()}
        onClick={event => event.stopPropagation()}
        onChange={event => setDraft(event.currentTarget.value)}
        onBlur={event => {
          const next = parsePriority(event.currentTarget.value);
          if (!cancelled.current && next !== undefined && next !== value) {
            latest.current.wheelValue = next;
            onCommit(next);
          }
          cancelled.current = false;
          setDraft(undefined);
        }}
        onKeyDown={event => {
          event.stopPropagation();
          if (event.key === "Enter" || event.key === "Escape") {
            event.preventDefault();
            cancelled.current = event.key === "Escape";
            event.currentTarget.blur();
          }
        }} />}
  </div>;
}
