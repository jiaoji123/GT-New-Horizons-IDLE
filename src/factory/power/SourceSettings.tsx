import type { chemicalDynamo } from "./chemical-dynamo";
import { Pin } from "lucide-react";
import type { ReactNode } from "react";
import { MenuPortal, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { ModPick } from "../../items/chrome/ModPick";
import type { NonRecipeInfo } from "../machines/MachineCard";
import { plannerModel } from "./source-settings";
import { isSingleblockGenerator } from "./planner/sources/singleblocks";
import { sourceOptionLabel, sourceSettingLabel, sourceStatLabel, sourceStatValue, sourceWarning } from "./source-settings-text";
import "./source-settings.css";

export function SourceSettings({ anchor, info, onChange, onClose, message, powerControl, powerPinned, onTogglePowerPin, dynamo }: {
  anchor: MenuAnchor;
  info: NonRecipeInfo;
  onChange: (id: string, value: string) => void;
  onClose: () => void;
  message?: string;
  dynamo?: ReturnType<typeof chemicalDynamo> | null;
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
          (!isSingleblockGenerator(info.sourceId) || setting.id !== "tier") &&
          (info.sourceId !== "solar-boiler" || setting.id === "waterKind") &&
          (info.sourceId !== "railcraft-boiler" || !info.settings?.firebox || setting.id === "fuel")
        ).map((setting) => {
          const label = sourceSettingLabel(setting);
          const condition = setting.enabledWhen;
          const dependency = view.source.settings.find((entry) => entry.id === condition?.settingId);
          const value = dependency?.type === "toggle" ? (view.read.on(dependency.id) ? "1" : "0")
            : dependency?.type === "number" ? String(view.read.number(dependency.id))
              : dependency && view.read.select(dependency.id);
          const conditionMet = !condition || value === condition.equals;
          return <div key={setting.id} className="source-setting-tile" title={label}>
            <span>{label}</span>
            {setting.type === "select" ? <ModPick label={label} disabled={!conditionMet}
              searchable={/fuel/i.test(setting.id) || setting.options.length > 9} nested
              value={view.read.select(setting.id)}
              options={setting.options.map((option) => ({
                value: option.key, label: sourceOptionLabel(setting.id, option.key, option.label),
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
        {dynamo === null && <div className="source-setting-warning">未安装专用位置的动力仓</div>}
        {dynamo && <>
          <div className="source-setting-fact"><span>专用动力仓</span><b>{dynamo.label}</b></div>
          <div className="source-setting-fact"><span>单台输出上限</span><b>{dynamo.limitPerMachine.toLocaleString()} EU/t</b></div>
          <div className="source-setting-fact"><span>电量缓存</span><b>{dynamo.hatchCapacity.toLocaleString()} EU</b></div>
        </>}
        {view && <>
          <div className="source-setting-fact"><span>{view.model.euPerTick < 0 ? "预计耗电" : view.model.euPerTick > 0 ? "预计发电" : "预计功率"}</span><b>{Math.abs(view.model.euPerTick).toLocaleString()} EU/t</b></div>
          {view.model.stats.map((stat, index) => <div key={index} className="source-setting-fact">
            <span>{sourceStatLabel(stat.label)}</span>
            <b>{sourceStatValue(stat.label, stat.value)}</b>
          </div>)}
          {view.model.warnings?.filter((warning) => warning !== "GTNH turns small boiler automation off. Fuel goes in by hand.")
            .map((warning, index) => <div className="source-setting-warning" key={index}>{sourceWarning(warning)}</div>)}
        </>}
      </section>
    </div>
    {message && <footer role="status">{message}</footer>}
  </MenuPortal>;
}
