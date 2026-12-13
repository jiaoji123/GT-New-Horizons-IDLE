import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { ResourceArt } from "../../../items/ResourceArt";
import { resourceLabel } from "../../../items/types";
import { McFloatingTip, itemTipLines } from "../../../items/nei/McTip";
import { openRecipeBrowser, useRecipeBrowser } from "../../../recipes/browser/browser-state";
import { isEditableKeyboardTarget } from "../../../original/keyboard";
import { isWiringConnection } from "../../../original/connection-drag";
import { useMachinePicture } from "../useMachinePicture";

export function ConstructionPartRow({
  id,
  label,
  remaining,
  owned,
  total,
  options,
  locked,
  onSelect,
  quantityControl,
  fixedLabel,
}: {
  id: string;
  label: string;
  remaining: number;
  owned: number;
  total?: number;
  options?: ReadonlyArray<{ id: string; label: string }>;
  locked: boolean;
  onSelect: (id: string) => void;
  quantityControl?: ReactNode;
  fixedLabel?: boolean;
}) {
  const resource = useMachinePicture(id);
  const { open: browserOpen } = useRecipeBrowser();
  const [hover, setHover] = useState<{ x: number; y: number }>();
  const hovering = hover !== undefined;
  useEffect(() => {
    if (!hovering || browserOpen) return;
    const browse = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (
        (key !== "r" && key !== "u") ||
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isEditableKeyboardTarget(event.target) ||
        isWiringConnection() ||
        document.querySelector('[role="dialog"], [role="menu"]')
      )
        return;
      event.preventDefault();
      setHover(undefined);
      openRecipeBrowser(
        resource ?? { id, kind: "item", displayName: label, recipeCount: 0 },
        key === "r" ? "recipes" : "uses",
      );
    };
    window.addEventListener("keydown", browse);
    return () => window.removeEventListener("keydown", browse);
  }, [hovering, browserOpen, resource, id, label]);
  const missing = Math.max(0, remaining - owned);
  return (
    <div className="construction-row" data-missing={missing ? "" : undefined}>
      <span
        className="construction-part-icon"
        onPointerEnter={(event) => setHover({ x: event.clientX, y: event.clientY })}
        onPointerMove={(event) => setHover({ x: event.clientX, y: event.clientY })}
        onPointerLeave={() => setHover(undefined)}
      >
        {resource && <ResourceArt resource={resource} iconPixelSize={26} />}
      </span>
      {fixedLabel ? <span className="construction-part-label" title={label}>{label}</span> : <select
        aria-label={`部件型号：${label}`}
        value={id}
        disabled={!options || locked}
        title={!options ? "固定型号" : locked ? "已提交该部件，型号已锁定" : id}
        onChange={(event) => onSelect(event.target.value)}
      >
        {options ? (
          options.map((option) => (
            <option value={option.id} key={option.id}>
              {option.label}
            </option>
          ))
        ) : (
          <option value={id}>{resource ? resourceLabel(resource) : label}</option>
        )}
      </select>}
      {quantityControl}
      <span title={total === undefined ? undefined : `结构共需 ${total} 个`}>
        {owned} / {remaining}{total === undefined ? "" : ` · 共 ${total}`}
      </span>
      {hover && !browserOpen && (
        <McFloatingTip
          x={hover.x}
          y={hover.y}
          lines={itemTipLines({
            name: resource ? resourceLabel(resource) : label,
            id,
            tooltip: resource?.tooltip,
            extra: [id, "R 查看配方 · U 查看用途"],
          })}
        />
      )}
    </div>
  );
}
