import { createContext } from "react";
import { Link2, Unlink2 } from "lucide-react";
import "./crafting-station-wire-view.css";

export const CraftingStationWireView = createContext({
  hidden: false,
  disabled: true,
  toggle: (_id: string) => {},
});

export function StationWireToggle({ hidden, global = false, disabled, onToggle }: {
  hidden: boolean; global?: boolean; disabled?: boolean; onToggle: () => void;
}) {
  const label = (hidden ? "显示" : "隐藏") + (global ? "全部合成站连线" : "合成站连线");
  const Icon = hidden ? Unlink2 : Link2;
  return <button type="button" className={`${global ? "mb-key" : "cc-key nodrag nopan"} station-wire-view-key`}
    aria-label={label} title={label} aria-pressed={hidden} disabled={disabled}
    onPointerDown={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}
    onClick={(event) => { event.stopPropagation(); onToggle(); }}>
    <Icon size={global ? 16 : 14} aria-hidden />
  </button>;
}
