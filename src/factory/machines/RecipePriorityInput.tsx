import { useRef, useState } from "react";
import { validRecipePriority } from "./machine-recipes";

/** Draft stays local while typing; a completed edit changes the current section,
 * not the in-flight batch or the visual ordering. */
export function RecipePriorityInput({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<string>();
  const cancelled = useRef(false);
  return <label className="machine-shared-priority nodrag nopan nowheel"
    title="数值越大优先度越高；相同则从上到下。当前批次不会被中断。"
    onContextMenu={event => event.stopPropagation()}>
    <span>优先级</span>
    <input type="text" inputMode="numeric" aria-label="配方优先级" value={draft ?? String(value)}
      onFocus={event => { cancelled.current = false; setDraft(String(value)); event.currentTarget.select(); }}
      onChange={event => setDraft(event.currentTarget.value)}
      onBlur={event => {
        const text = event.currentTarget.value.trim();
        const number = text === "" ? 0 : /^[-+]?\d+$/.test(text) ? Number(text) : NaN;
        if (!cancelled.current && validRecipePriority(number) && number !== value) onCommit(number);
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
      }} />
  </label>;
}
