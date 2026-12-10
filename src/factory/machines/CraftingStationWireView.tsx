import { createContext } from "react";
import "./crafting-station-wire-view.css";

export const CraftingStationWireView = createContext({
  hidden: false,
  disabled: true,
  toggle: (_id: string) => {},
});

export function StationWireToggle({ hidden, disabled, onToggle }: {
  hidden: boolean; disabled?: boolean; onToggle: () => void;
}) {
  const label = (hidden ? "显示" : "隐藏") + "合成站连线";
  return <button type="button" className="cc-key nodrag nopan station-wire-view-key"
    aria-label={label} title={label} aria-pressed={hidden} disabled={disabled}
    onPointerDown={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}
    onClick={(event) => { event.stopPropagation(); onToggle(); }}>
    <span className="cc-key-glyph" aria-hidden />
  </button>;
}
