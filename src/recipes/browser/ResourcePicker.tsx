import { useRef } from "react";
import { useDropdownDismiss } from "../../original/hooks/use-dropdown-dismiss";
import { ResourceIndexPane } from "../../items/ResourceIndexPane";
import type { IndexedResource } from "../../items/types";
import type { Role } from "../types";
// Extracted from ItemPickerPopover: the same item pane, anchored above the stencil.
export function ResourcePicker({
  role,
  onPick,
  onClose,
}: {
  role: Role;
  onPick: (r: IndexedResource) => void | boolean;
  onClose: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  useDropdownDismiss(true, {
    refs: [rootRef],
    onClose,
    fade: true,
    insideSelector: "[data-mod-menu], [data-menu-anchor]",
  });
  return (
    <div
      ref={rootRef}
      className="recipe-picker nodrag nowheel"
      role="dialog"
      aria-label="选择物品"
      data-item-picker={role}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <ResourceIndexPane
        open
        onToggle={() => {}}
        pickerMode
        onPick={(resource) => {
          if (onPick(resource) !== false) onClose();
        }}
      />
    </div>
  );
}
