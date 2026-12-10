import { useState } from "react";
import { Link2, ChevronDown } from "lucide-react";
import { MenuPortal, anchorOf, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { WIRE_CATEGORIES, type WireCategory } from "./wire-display";

export function WireDisplayMenu({ hidden, onToggle, disabled }: {
  hidden: readonly WireCategory[]; onToggle: (kind: WireCategory) => void; disabled?: boolean;
}) {
  const [anchor, setAnchor] = useState<MenuAnchor>();
  return <>
    <button type="button" className="mb-key" data-menu-anchor=""
      aria-label="连线显示" title="连线显示" aria-haspopup="menu" aria-expanded={!!anchor}
      data-off={hidden.length > 0 || undefined} disabled={disabled}
      onClick={(event) => setAnchor(anchor ? undefined : anchorOf(event.currentTarget))}>
      <Link2 size={16} aria-hidden /><ChevronDown size={11} aria-hidden />
    </button>
    {anchor && <MenuPortal anchor={anchor} width={156} maxHeight={260} label="连线显示"
      className="cm-actions cm-board" onClose={() => setAnchor(undefined)}>
      {WIRE_CATEGORIES.map(([kind, label]) => {
        const visible = !hidden.includes(kind);
        return <button key={kind} type="button" className="cm-row" role="menuitemcheckbox"
          aria-checked={visible} data-checked={visible || undefined}
          onClick={() => onToggle(kind)}>
          <span>{label}</span>
          {visible && <span aria-hidden className="cm-tick" />}
        </button>;
      })}
    </MenuPortal>}
  </>;
}
