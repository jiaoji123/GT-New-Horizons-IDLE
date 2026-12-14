import { Pin } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { MenuPortal, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { formatCompact } from "../../original/format-compact";
import { resourceLabel } from "../../items/types";
import { ResourceArt } from "../../items/ResourceArt";
import { ModPick } from "../../items/chrome/ModPick";
import { useMachinePicture } from "./useMachinePicture";
import { carryRuleStructure, originalMachineRun } from "../energy/machine-rules";
import { electricMachineDefinition, electricRecipeStats, TIER_NAMES, VOLTAGES, type EnergyState } from "../energy/model";
import { electricRoundPreview } from "../energy/runtime";
import { blastHeatRequired } from "../energy/blast-heat";
import type { MachineSettingId } from "./machine-setting-pins";
import type { MachineRecipeState } from "./machine-recipes";
import "../power/source-settings.css";

export type MachineSetting<Id extends string = MachineSettingId> = { id: Id; label: string; control: ReactNode; pinnedControl?: ReactNode };

export function HeatingCoilPick({ value, options, onChange, pinned }: {
  value: string; options: { value: string; label: string }[]; onChange?: (value: string) => void; pinned?: boolean;
}) {
  const art = useMachinePicture(value || null);
  const current = options.find((option) => option.value === value)?.label ?? "线圈未记录";
  const step = (direction: -1 | 1) => {
    const index = options.findIndex((option) => option.value === value);
    const next = options[index + direction];
    if (next) onChange?.(next.value);
  };
  return <ModPick nested={!pinned} label="加热线圈" title={`加热线圈 · ${current}`} value={value} options={options}
    disabled={!onChange} onChange={(next) => onChange?.(next)} onStep={onChange && step} hideArrow={pinned}
    className={pinned ? "machine-coil-chip nodrag nopan" : "machine-coil-well"}
    content={<span className="machine-coil-value">
      <span className="machine-coil-art" aria-hidden="true">
        {art && <ResourceArt resource={art} iconPixelSize={16} showBeforeFit />}
      </span>
      {pinned && <span className="machine-coil-caption">加热线圈</span>}<span>{current}</span>
    </span>} />;
}

export function MachineSettingRow({ setting, pinned, onTogglePin }: {
  setting: MachineSetting<string>; pinned?: boolean; onTogglePin?: () => void;
}) {
  const { id, label, control } = setting;
  return <div className="machine-setting-control" data-setting={id}>
    {onTogglePin ? <button className="machine-setting-pin" type="button" aria-pressed={pinned}
      aria-label={(pinned ? "取消固定" : "固定") + label}
      title={pinned ? "取消固定" : "固定到卡片"} onClick={onTogglePin}>
      <Pin size={13} aria-hidden />
    </button> : <span aria-hidden />}
    <span className="machine-setting-label">{label}</span>
    {control}
  </div>;
}

export function PinnedMachineSettings<Id extends string>({ controls, pins }: {
  controls: MachineSetting<Id>[]; pins: Id[];
}) {
  const pinned = controls.filter(({ id }) => pins.includes(id));
  return pinned.length ? <div className="machine-pinned-settings nodrag nopan" aria-label="已固定的机器设置">
    {pinned.map(({ id, control, pinnedControl }) => <Fragment key={id}>{pinnedControl ?? control}</Fragment>)}
  </div> : null;
}

const number = (value: number) => value.toLocaleString("zh-CN", { maximumFractionDigits: 2 });

type Formula = { label: string; math?: ReactNode; result: ReactNode; tone?: "good" | "bad" };
function outputRates(runtime: MachineRecipeState, batchesPerSecond: number): Formula {
  const outputs = runtime.recipe.outputs.filter((output) => output.kind === "item" || output.kind === "fluid");
  return { label: "理论产物速率", result: outputs.length ? outputs.map((output, index) =>
    <span key={index} style={{ display: "block" }}>
      {resourceLabel(output)} {formatCompact(batchesPerSecond * output.amount * (output.chance ?? 1))}
      {output.kind === "fluid" ? " L/s" : " 个/秒"}
    </span>) : "—" };
}
function formulas(runtime: MachineRecipeState | undefined, energy: EnergyState | undefined,
  itemId: string | undefined, inputAmps: number, coilId?: string): Formula[] {
  if (!energy) {
    const ticks = runtime?.recipe.durationTicks;
    return runtime && ticks && ticks > 0 ? [
      { label: "耗时", result: number(ticks) + " t" },
      { label: "耗电", result: "不耗电" },
      outputRates(runtime, 20 / ticks),
    ] : [];
  }
  const single = electricMachineDefinition(itemId)?.kind === "single";
  const voltage = VOLTAGES[energy.tier];
  const pool = voltage * inputAmps;
  const rows: Formula[] = [{ label: "供电",
    math: single ? <><em>{TIER_NAMES[energy.tier]}</em> 机器</> : <><em>{number(voltage)}</em> V × <em>{number(inputAmps)}</em> A</>,
    result: number(single ? voltage : pool) + " EU/t",
  }];
  if (!runtime) return rows;

  const idle = { ...runtime, processing: undefined };
  const base = electricRecipeStats(idle, itemId);
  if (!(base.eut > 0 && base.durationTicks > 0)) return rows;
  // Report the configured capability of one machine even when its current buffer is empty.
  const supply = carryRuleStructure(energy, { ...energy, stored: Infinity });
  const initial = originalMachineRun(runtime.recipe, supply, itemId, coilId);
  if (initial?.blast) {
    const { report, stats } = initial;
    const parallel = Math.max(1, report.parallels);
    const { coilHeat, voltageBonus, heatDiscount, eutMultiplier, durationMultiplier, baseEut, baseTicks } = initial.blast;
    const required = blastHeatRequired(runtime.recipe, itemId) ?? 0;
    const heat = coilHeat + voltageBonus;
    const excess = heat - required;
    if (initial.report.poolEuT !== pool) rows[0] = { label: "供电", result: number(initial.report.poolEuT) + " EU/t" };
    rows.push({ label: "炉温", math: <><em className="machine-formula-coil">{number(coilHeat)}</em> + 100 × {number(voltageBonus / 100)} − {number(required)}</>,
      tone: excess < 0 ? "bad" : "good",
      result: excess < 0 ? `不足 ${number(-excess)} K` : `富余 ${number(excess)} K` });
    const discount = eutMultiplier * heatDiscount;
    if (discount !== 1) rows.push({ label: "耗电倍率", math: <>{eutMultiplier !== 1 && <>{number(eutMultiplier)} × </>}
      0.95<sup>{Math.floor(excess / 900)}</sup></>, result: number(discount * 100) + "%" });
    if (initial.structural > 1 || parallel > 1) rows.push({ label: "并行",
      math: <>min（{number(initial.structural)}，向下取整（{number(report.poolEuT)} / {number(report.singleDrawEuT)}））</>,
      result: number(parallel) });
    const perfect = stats.perfectOverclockSteps;
    const normal = stats.overclockSteps - perfect;
    const drawFloor = Math.max(32, Math.ceil(baseEut * discount * parallel));
    const ticks = stats.durationTicks >= 1 ? `${number(stats.durationTicks)} t` : `1/${Math.round(1 / stats.durationTicks)} t`;
    const capable = excess >= 0 && report.state === "ok";
    const recipeRate = capable ? parallel * 20 / stats.durationTicks : 0;
    return [...rows,
      { label: "超频", math: <>向下取整（log<sub>4</sub>（{number(report.poolEuT)} / {number(drawFloor)}））</>,
        result: stats.overclockSteps ? number(stats.overclockSteps) + (perfect ? `（${perfect} 次完美超频）` : "") : "无" },
      { label: "耗时", math: stats.overclockSteps > 0 || durationMultiplier !== 1 ? <>{number(baseTicks)}
        {perfect > 0 && <> / {stats.perfectSpeedFactor}<sup>{perfect}</sup></>}
        {normal > 0 && <> / 2<sup>{normal}</sup></>}{durationMultiplier !== 1 && <> × {number(durationMultiplier)}</>}</> : undefined,
        result: ticks },
      { label: "耗电", math: <>{number(baseEut)}{discount !== 1 && <> × {discount.toLocaleString("zh-CN", { maximumFractionDigits: 3 })}</>}
        {perfect > 0 && <> × {stats.perfectEuFactor}<sup>{perfect}</sup></>}
        {normal > 0 && <> × 4<sup>{normal}</sup></>}{parallel > 1 && <> × {number(parallel)}</>}</>,
        result: number(report.drawEuT) + " EU/t", tone: capable ? undefined : "bad" },
      { label: "配方速率", math: capable ? <>{number(parallel)} × 20 / {ticks}</> : undefined, result: formatCompact(recipeRate) + " 次/秒" },
      outputRates(runtime, recipeRate),
    ];
  }
  const { batches, round } = electricRoundPreview(idle, supply, itemId, coilId);
  const parallel = Math.max(1, batches);
  const source = originalMachineRun(runtime.recipe, supply, itemId, coilId, parallel);
  const perfect = round.heatOverclocks, normal = Math.max(0, round.overclocks - perfect);
  const speedFactor = source?.stats.perfectSpeedFactor ?? 4;
  const powerFactor = source?.stats.perfectEuFactor ?? 4;
  const minimumDraw = Math.max(32, Math.ceil(base.eut * parallel));
  const logSteps = Math.max(0, Math.floor(Math.log(pool / minimumDraw) / Math.log(4)));
  const time = base.durationTicks / speedFactor ** perfect / 2 ** normal;
  const draw = base.eut * powerFactor ** perfect * 4 ** normal * parallel;
  return [...rows,
    { label: "超频", math: !single && logSteps === round.overclocks && pool >= minimumDraw
        ? <>向下取整（log<sub>4</sub>（{number(pool)} / {number(minimumDraw)}））</> : undefined,
      result: number(round.overclocks) + (perfect ? "（" + perfect + " 次完美超频）" : "") },
    { label: "耗时", math: round.overclocks > 0 && Math.max(1, Math.floor(time)) === round.durationTicks
        ? <>{number(base.durationTicks)}{perfect > 0 && <> / {number(speedFactor)}<sup>{perfect}</sup></>}
            {normal > 0 && <> / 2<sup>{normal}</sup></>}</> : undefined,
      result: number(round.durationTicks) + " t" },
    { label: "耗电", math: (round.overclocks > 0 || parallel > 1) && Math.ceil(draw) === round.eut
        ? <>{number(base.eut)}{perfect > 0 && <> × {number(powerFactor)}<sup>{perfect}</sup></>}
            {normal > 0 && <> × 4<sup>{normal}</sup></>}
            {parallel > 1 && <> × {number(parallel)}</>}</> : undefined,
      result: number(round.eut) + " EU/t" },
    outputRates(runtime, round.durationTicks > 0 ? batches * 20 / round.durationTicks : 0),
  ];
}

export function MachineSettings<Id extends string>({ anchor, onClose, energy, inputAmps = 1, itemId, coilId, runtime, controls, pins, togglePin, message, settingsOnly = false, hideEmptyMessage = false, extraAction, label = "机器设置" }: {
  anchor: MenuAnchor; onClose: () => void; energy?: EnergyState; inputAmps?: number;
  itemId?: string; coilId?: string; runtime?: MachineRecipeState;
  controls: MachineSetting<Id>[]; pins: Id[]; togglePin: (id: Id) => void; message?: string;
  settingsOnly?: boolean; hideEmptyMessage?: boolean; extraAction?: ReactNode; label?: string;
}) {
  const rows = settingsOnly ? [] : formulas(runtime, energy, itemId, inputAmps, coilId);
  const hasCoil = controls.some(({ id }) => id === "heating-coil");
  return <MenuPortal anchor={anchor} width={settingsOnly ? 232 : hasCoil ? 813 : 600} maxHeight={360} label={label} onClose={onClose}
    className="source-settings machine-settings-sheet" keepOpenOn="[data-cm-child]">
    <div className="source-setting-columns" data-heating-coil={hasCoil || undefined} data-settings-only={settingsOnly || undefined}>
      <section className="source-setting-column">
        <h3>设置</h3>
        {controls.map(setting => <MachineSettingRow key={setting.id} setting={setting}
          pinned={pins.includes(setting.id)} onTogglePin={() => togglePin(setting.id)} />)}
        {extraAction}
        {!controls.length && !extraAction && !hideEmptyMessage && <p className="machine-settings-empty">此机器没有可调整的设置。</p>}
        {message && <div className="machine-settings-empty" role="status">{message}</div>}
      </section>
      {!settingsOnly && <section className="source-setting-column">
        <h3>计算公式</h3>
        {rows.map(({ label, math, result, tone }) => <div className="source-setting-fact" key={label}>
          <span>{label}</span><span>{math && <>{math} <strong data-tone={tone}>= </strong></>}<strong data-tone={tone}>{result}</strong></span>
        </div>)}
        {!runtime && <p className="machine-settings-empty">选择配方后显示加工公式。</p>}
      </section>}
    </div>
    {hasCoil && <div className="machine-coil-footer">固定的设置会显示在卡片上。DEBUG 模式下可点击展开选项，右击或滚轮切换。</div>}
  </MenuPortal>;
}
