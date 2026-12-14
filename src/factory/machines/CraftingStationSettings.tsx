import { createContext, useContext, useState } from "react";
import { ModPick } from "../../items/chrome/ModPick";
import { MachineSettingRow, MachineSettings } from "./MachineSettings";
import type { MenuAnchor } from "../../items/board-menu/MenuPortal";
import { stationShortcutKeys, type StationAccess } from "./crafting-station-access";

export const StationAccessSettings = createContext<{
  configure: (id: string, access: StationAccess, complete: (error?: string) => void) => void;
} | null>(null);

const keyOptions = [{ value: "", label: "未绑定" }, ...stationShortcutKeys.map(key => ({ value: key, label: key }))];

export function CraftingStationSettings({ id, access, anchor, close }: {
  id: string; access?: StationAccess; anchor: MenuAnchor; close: () => void;
}) {
  const station = useContext(StationAccessSettings);
  const [error, setError] = useState<string>();
  return <MachineSettings anchor={anchor} onClose={close} label="合成站设置" settingsOnly
    controls={[]} pins={[]} togglePin={() => {}} message={error}
    extraAction={<>
      <MachineSettingRow setting={{
        id: "station-shortcut", label: "绑定到快捷键",
        control: <ModPick nested label="绑定到快捷键" value={access?.key ?? ""} options={keyOptions}
          onChange={key => station?.configure(id, { ...access, key: key || undefined }, setError)} />,
      }} />
      <MachineSettingRow setting={{
        id: "station-backpack", label: "绑定到背包",
        control: <label className="machine-settings-action">
          <input type="checkbox" aria-label="绑定到背包" checked={!!access?.backpack}
            onChange={event => station?.configure(id, { ...access, backpack: event.target.checked }, setError)} />
        </label>,
      }} />
    </>} />;
}
