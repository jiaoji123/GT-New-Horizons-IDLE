import { useState, type ReactNode } from "react";
import { McFloatingTip, type McTipLine } from "../../../items/nei/McTip";
import type { HatchRecipeIssue } from "./hatch-capacity";

export function HatchIssueTooltip({ issue, className, children }: {
  issue?: HatchRecipeIssue; className?: string; children: ReactNode;
}) {
  const [position, setPosition] = useState<{x:number;y:number}>();
  if (!issue) return <span className={className}>{children}</span>;
  const lines: McTipLine[] = [
    { text: "仓室规格不足 · 当前 / 需求", tone: "name" },
    ...issue.rows.map(row => ({
      text: `${row.label}：${row.available} / ${row.required}`,
      tone: row.available < row.required ? "error" as const : "grey" as const,
    })),
    ...issue.capacities.map(row=> ({
      text: `${row.label} · ${row.name}：${row.available.toLocaleString()} / ${row.required.toLocaleString()} ${row.unit}`,
      tone: "error" as const,
    })),
    { text: "请增加或升级对应仓室。", tone: "hint" },
  ];
  return <span className={className} data-hatch-issue="" tabIndex={0}
    aria-label={lines.map(line=>line.text).join("；")}
    onPointerMove={event=>setPosition({x:event.clientX,y:event.clientY})}
    onPointerLeave={()=>setPosition(undefined)}
    onFocus={event=>{const rect=event.currentTarget.getBoundingClientRect();setPosition({x:rect.right,y:rect.top});}}
    onBlur={()=>setPosition(undefined)}>
    {children}
    {position && <McFloatingTip lines={lines} {...position} zIndex={12000} />}
  </span>;
}
