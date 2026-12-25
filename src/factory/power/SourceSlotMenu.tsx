import { useState, type MouseEvent } from "react";
import { MenuPortal, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { heldInventoryItem } from "../../inventory/store";

export function useSourceSlotMenu<T>() {
  const [menu, setMenu] = useState<{ anchor: MenuAnchor; slot: T }>();
  return {
    menu,
    close: () => setMenu(undefined),
    open: (event: MouseEvent, slot: T) => {
      if (heldInventoryItem()) return false;
      setMenu({ anchor: { left: event.clientX, top: event.clientY, bottom: event.clientY }, slot });
      return true;
    },
  };
}

export function SourceSlotMenu({ anchor, close, clear }: {
  anchor: MenuAnchor; close: () => void; clear: () => void;
}) {
  return <MenuPortal anchor={anchor} width={138} maxHeight={80} label="发电设备槽位" onClose={close}>
    <button type="button" className="cm-row" role="menuitem" onClick={() => {
      if (!heldInventoryItem()) clear();
      close();
    }}>清空缓存</button>
  </MenuPortal>;
}
