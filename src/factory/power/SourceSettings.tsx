import { Pin } from "lucide-react";
import type { ReactNode } from "react";
import { solidFuelByName } from "./solid-fuels";
import { MenuPortal, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { ModPick } from "../../items/chrome/ModPick";
import type { NonRecipeInfo } from "../machines/MachineCard";
import { plannerModel } from "./source-settings";
import { resolvePowerResource } from "./planner/planner-data";
import { chineseResourceName } from "../../localization/resource-names";
import type { PowerSetting } from "./planner/types";
import "./source-settings.css";

const labels: Record<string, string> = {
  fuel: "燃料", solidFuel: "固体燃料", liquidFuel: "液体燃料", waterKind: "供水", tier: "等级", rotor: "转子", rotorMaterial: "转子材料", rotorSize: "转子尺寸",
  flow: "流量", flowMode: "流量模式", boost: "增压", humidity: "生物群系湿度", sky: "天气",
  coolant: "冷却液", oxygen: "氧气", efficiency: "效率",
  fitting: "转子配合", grade: "蒸汽类型", customFlow: "自定义流量",
};
const caption = (setting: PowerSetting) =>
  setting.label === "Oxygen boost" ? "氧气增压" :
    setting.label === "Rotor size" ? "转子尺寸" : labels[setting.id] ?? setting.label;

const statLabels: Record<string, string> = {
  Steam: "蒸汽产量", "One item burns": "单件燃烧时间", Firebox: "燃烧模式",
  Efficiency: "效率", "EU per L": "每升发电量", "Optimal flow": "最佳流量", "Rotor lifespan": "转子寿命",
};
const statValues: Record<string, string> = {
  "Dual fuel: 100%": "双燃料：100%", "Single fuel: 80%": "单燃料：80%",
};
const warningLabels: Record<string, string> = {
  "Pick a fuel to make steam.": "请选择燃料以生产蒸汽。",
};
const steamLabels: Record<string, string> = {
  Steam: "蒸汽", "SH Steam": "过热蒸汽", "SC Steam": "超临界蒸汽",
  "Dense Steam": "致密蒸汽", "Dense SH Steam": "致密过热蒸汽", "Dense SC Steam": "致密超临界蒸汽",
};

const optionLabel = (key: string, label: string) => {
  if (key === "None") return "不使用";
  if (key === "Water") return "水";
  if (key === "Distilled Water") return "蒸馏水";
  if (steamLabels[key]) return steamLabels[key];
  const resource = resolvePowerResource(key) ?? solidFuelByName(key)?.resource;
  return (resource && chineseResourceName(resource)) || label;
};

export function SourceSettings({ anchor, info, onChange, onClose, message, powerControl, powerPinned, onTogglePowerPin }: {
  anchor: MenuAnchor;
  info: NonRecipeInfo;
  onChange: (id: string, value: string) => void;
  onClose: () => void;
  message?: string;
  powerControl?: ReactNode;
  powerPinned?: boolean;
  onTogglePowerPin?: () => void;
}) {
  const view = plannerModel(info);
  return <MenuPortal anchor={anchor} width={690} maxHeight={540} label="机器设置"
    onClose={onClose} className={powerControl ? "source-settings machine-settings-sheet" : "source-settings"} keepOpenOn="[data-cm-child]">
    <div className="source-setting-columns">
      <section className="source-setting-column">
        <h3>设置</h3>
        {powerControl && <div className="machine-setting-control" data-setting="power">
          <button type="button" className="machine-setting-pin" aria-pressed={!!powerPinned}
            aria-label={(powerPinned ? "取消固定" : "固定") + "机器开关"} onClick={onTogglePowerPin}><Pin size={13} aria-hidden /></button>
          <span className="machine-setting-label">机器开关</span>{powerControl}
        </div>}
        {view?.source.settings.filter((setting) =>
          (info.sourceId !== "steam-turbine" || setting.id !== "tier") &&
          (info.sourceId !== "solar-boiler" || setting.id === "waterKind") &&
          (info.sourceId !== "railcraft-boiler" || !info.settings?.firebox || setting.id === "fuel")
        ).map((setting) => {
          const label = caption(setting);
          const condition = setting.enabledWhen;
          const dependency = view.source.settings.find((entry) => entry.id === condition?.settingId);
          const value = dependency?.type === "toggle" ? (view.read.on(dependency.id) ? "1" : "0")
            : dependency?.type === "number" ? String(view.read.number(dependency.id))
              : dependency && view.read.select(dependency.id);
          const conditionMet = !condition || value === condition.equals;
          return <div key={setting.id} className="source-setting-tile" title={setting.label}>
            <span>{label}</span>
            {setting.type === "select" ? <ModPick label={label} disabled={!conditionMet}
              searchable={/fuel/i.test(setting.id) || setting.options.length > 9} nested
              value={view.read.select(setting.id)}
              options={setting.options.map((option) => ({
                value: option.key, label: setting.id === "rotor" ? option.label : optionLabel(option.key, option.label),
              }))}
              onChange={(value) => onChange(setting.id, value)} />
            : setting.type === "toggle" ? <ModPick label={label} disabled={!conditionMet} nested
              value={view.read.on(setting.id) ? "1" : "0"}
              options={[{ value: "0", label: "关闭" }, { value: "1", label: "开启" }]}
              onChange={(value) => onChange(setting.id, value)} />
            : <input aria-label={label} type="number" disabled={!conditionMet}
              key={`${setting.id}:${view.read.number(setting.id)}`}
              min={setting.min} max={setting.max} step={setting.step} defaultValue={view.read.number(setting.id)}
              onBlur={(event) => { if (event.target.value !== String(view.read.number(setting.id))) onChange(setting.id, event.target.value); }}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />}
          </div>;
        })}
      </section>
      <section className="source-setting-column source-setting-working">
        <h3>运行数据</h3>
        {view && <>
          <div className="source-setting-fact"><span>预计功率</span><b>{view.model.euPerTick.toLocaleString()} EU/t</b></div>
          {view.model.stats.map((stat, index) => <div key={index} className="source-setting-fact">
            <span>{statLabels[stat.label] ?? stat.label}</span>
            <b>{statValues[stat.value] ?? (stat.label === "One item burns" ? stat.value.replace(/s$/, " 秒") :
              stat.label === "Rotor lifespan" ? stat.value.replace(/h$/, " 小时") : stat.value)}</b>
          </div>)}
          {view.model.warnings?.filter((warning) => warning !== "GTNH turns small boiler automation off. Fuel goes in by hand.")
            .map((warning, index) => <div className="source-setting-warning" key={index}>{warningLabels[warning] ?? warning}</div>)}
        </>}
      </section>
    </div>
    {message && <footer role="status">{message}</footer>}
  </MenuPortal>;
}
