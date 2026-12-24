import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getUiScale } from "../../original/ui-scale";
import ruleHelp from "./source-rule-help.json";
import "./source-settings.css";

type RuleHelp = { name: string; rule: string; canvas?: string };

export function SourceRuleHelp({ sourceId, followUp }: { sourceId: string; followUp?: string }) {
  const help = (ruleHelp as Record<string, RuleHelp>)[sourceId];
  const tipId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const open = !!help && (hovered || focused);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      if (!button.current || !tip.current) return;
      const scale = getUiScale();
      const anchor = button.current.getBoundingClientRect();
      tip.current.style.width = `${Math.min(320, (window.innerWidth - 16) / scale)}px`;
      const { width, height } = tip.current.getBoundingClientRect();
      const left = Math.min(anchor.left, window.innerWidth - width - 8);
      const top = anchor.bottom + height + 8 <= window.innerHeight ? anchor.bottom + 5 : anchor.top - height - 5;
      tip.current.style.left = `${Math.max(8, left) / scale}px`;
      tip.current.style.top = `${Math.max(8, top) / scale}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, help, followUp]);

  if (!help) return null;
  return <>
    <button ref={button} className="source-rule-help-button" type="button" aria-label="查看发电规则"
      aria-describedby={open ? tipId : undefined}
      onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        setHovered(false);
        setFocused(false);
      }}>?</button>
    {open && createPortal(
      <div id={tipId} ref={tip} className="ui-zoom cm source-rule-help-tip" role="tooltip">
        <strong>{help.name}</strong>
        <p>{help.rule}</p>
        {(followUp ?? help.canvas) && <p className="source-rule-help-canvas">画布玩法　{followUp ?? help.canvas}</p>}
      </div>, document.body)}
  </>;
}
