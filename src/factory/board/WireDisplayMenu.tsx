import { useState } from "react";
import { MenuPortal, anchorOf, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { WIRE_CATEGORIES, setBoardDisplay, useBoardDisplay } from "./display-settings";

export function WireDisplayMenu() {
  const [anchor, setAnchor] = useState<MenuAnchor>();
  const { hiddenWires } = useBoardDisplay();
  return <>
    <button type="button" className="mb-key" data-menu-anchor=""
      aria-haspopup="menu" aria-expanded={!!anchor}
      data-off={hiddenWires.length > 0 || undefined}
      onClick={(event) => setAnchor(anchor ? undefined : anchorOf(event.currentTarget))}>
      连线 ▾
    </button>
    {anchor && <MenuPortal anchor={anchor} width={136} maxHeight={160} label="连线显示"
      className="cm-actions cm-board" onClose={() => setAnchor(undefined)}>
      {WIRE_CATEGORIES.map(([kind, label]) => {
        const visible = !hiddenWires.includes(kind);
        return <button key={kind} type="button" className="cm-row" role="menuitemcheckbox"
          aria-checked={visible} data-checked={visible || undefined}
          onClick={() => setBoardDisplay({ hiddenWires: visible
            ? [...hiddenWires, kind] : hiddenWires.filter((entry) => entry !== kind) })}>
          <span>{label}</span>
          {visible && <span aria-hidden className="cm-tick" />}
        </button>;
      })}
    </MenuPortal>}
  </>;
}
