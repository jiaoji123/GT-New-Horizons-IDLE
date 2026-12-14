import { createContext, useContext, useState } from "react";
import { MachineSettings } from "./MachineSettings";
import type { MenuAnchor } from "../../items/board-menu/MenuPortal";
import { stationShortcutKeys, type StationAccess } from "./crafting-station-access";

export const StationAccessSettings = createContext<{
  configure: (id: string, access: StationAccess, complete: (error?: string) => void) => void;
} | null>(null);

export function CraftingStationSettings({ id, access, anchor, close }: {
  id: string; access?: StationAccess; anchor: MenuAnchor; close: () => void;
}) {
  const station = useContext(StationAccessSettings);
  const [error, setError] = useState<string>();
  return <MachineSettings anchor={anchor} onClose={close} label="合成站设置" settingsOnly
    controls={[]} pins={[]} togglePin={() => {}} message={error}
    extraAction={<>
      <label className="source-setting-fact"><span>绑定到快捷键</span>
        <select aria-label="绑定到快捷键" value={access?.key ?? ""}
          onChange={event => station?.configure(id, { ...access, key: event.target.value || undefined }, setError)}>
          <option value="">未绑定</option>
          {stationShortcutKeys.map(key => <option key={key} value={key}>{key}</option>)}
        </select>
      </label>
      <label className="source-setting-fact"><span>绑定到背包</span>
        <input type="checkbox" checked={!!access?.backpack}
          onChange={event => station?.configure(id, { ...access, backpack: event.target.checked }, setError)} />
      </label>
    </>} />;
}
