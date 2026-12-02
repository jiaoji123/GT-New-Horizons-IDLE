import { Pin } from "lucide-react";
import type { ReactNode } from "react";
import { MenuPortal, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { formatCompact } from "../../original/format-compact";
import { resourceLabel } from "../../items/types";
import { carryRuleStructure, originalMachineRun } from "../energy/machine-rules";
import { electricMachineDefinition, electricRecipeStats, TIER_NAMES, VOLTAGES, type EnergyState } from "../energy/model";
import { electricRoundPreview } from "../energy/runtime";
import { blastHeatRequired } from "../energy/blast-heat";
import type { MachineSettingId } from "./machine-setting-pins";
import type { MachineRecipeState } from "./machine-recipes";
import "../power/source-settings.css";

export type MachineSetting = { id: MachineSettingId; label: string; control: ReactNode };

export function PinnedMachineSettings({ controls, pins }: {
  controls: MachineSetting[]; pins: MachineSettingId[];
}) {
  const pinned = controls.filter(({ id }) => pins.includes(id));
  return pinned.length ? <div className="machine-pinned-settings nodrag nopan" aria-label="已固定的机器设置">
    {pinned.map(({ id, control }) => <div key={id}>{control}</div>)}
  </div> : null;
}

const number = (value: number) => value.toLocaleString("zh-CN", { maximumFractionDigits: 2 });

type Formula = { label: string; math?: ReactNode; result: ReactNode };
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
  const { batches, round } = electricRoundPreview(idle, supply, itemId, coilId);
  const initial = originalMachineRun(runtime.recipe, supply, itemId, coilId);
  if (initial?.blast) {
    const parallel = Math.min(Math.max(1, batches), Math.max(1, initial.structural));
    const source = originalMachineRun(runtime.recipe, supply, itemId, coilId, parallel) ?? initial;
    const { coilHeat, voltageBonus, heatDiscount, eutMultiplier, durationMultiplier, baseEut, baseTicks } = initial.blast;
    const required = blastHeatRequired(runtime.recipe, itemId) ?? 0;
    const heat = coilHeat + voltageBonus;
    const excess = heat - required;
    if (initial.report.poolEuT !== pool) rows[0] = { label: "供电", result: number(initial.report.poolEuT) + " EU/t" };
    rows.push({ label: "炉温", math: <>{number(coilHeat)} + {number(voltageBonus)} − {number(required)}</>,
      result: excess < 0 ? `不足 ${number(-excess)} K` : `富余 ${number(excess)} K` });
    if (excess < 0 || !batches) return [...rows, outputRates(runtime, 0)];
    const discount = eutMultiplier * heatDiscount;
    if (discount !== 1) rows.push({ label: "耗电倍率", math: <>{eutMultiplier !== 1 && <>{number(eutMultiplier)} × </>}
      0.95<sup>{Math.floor(excess / 900)}</sup></>, result: number(discount * 100) + "%" });
    const perfect = source.stats.perfectOverclockSteps;
    const normal = source.stats.overclockSteps - perfect;
    const drawFloor = Math.max(32, Math.ceil(baseEut * discount * parallel));
    return [...rows,
      { label: "超频", math: Math.floor(Math.log(initial.report.poolEuT / drawFloor) / Math.log(4)) === source.stats.overclockSteps
        ? <>向下取整（log<sub>4</sub>（{number(initial.report.poolEuT)} / {number(drawFloor)}））</> : undefined,
        result: number(source.stats.overclockSteps) + (perfect ? `（${perfect} 次完美超频）` : "") },
      { label: "耗时", math: <>{number(baseTicks)}{perfect > 0 && <> / {source.stats.perfectSpeedFactor}<sup>{perfect}</sup></>}
        {normal > 0 && <> / 2<sup>{normal}</sup></>}{durationMultiplier !== 1 && <> × {number(durationMultiplier)}</>}</>,
        result: number(round.durationTicks) + " t" },
      { label: "耗电", math: <>{number(baseEut)}{discount !== 1 && <> × {number(discount)}</>}
        {perfect > 0 && <> × {source.stats.perfectEuFactor}<sup>{perfect}</sup></>}
        {normal > 0 && <> × 4<sup>{normal}</sup></>}{batches > 1 && <> × {number(batches)}</>}
        {source.stats.durationTicks < 1 && <> × {number(source.stats.durationTicks)}</>}</>,
        result: number(round.eut) + " EU/t" },
      outputRates(runtime, batches * 20 / round.durationTicks),
    ];
  }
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

export function MachineSettings({ anchor, onClose, energy, inputAmps, itemId, coilId, runtime, controls, pins, togglePin, message }: {
  anchor: MenuAnchor; onClose: () => void; energy?: EnergyState; inputAmps: number;
  itemId?: string; coilId?: string; runtime?: MachineRecipeState;
  controls: MachineSetting[]; pins: MachineSettingId[]; togglePin: (id: MachineSettingId) => void; message?: string;
}) {
  const rows = formulas(runtime, energy, itemId, inputAmps, coilId);
  return <MenuPortal anchor={anchor} width={600} maxHeight={360} label="机器设置" onClose={onClose}
    className="source-settings machine-settings-sheet" keepOpenOn="[data-cm-child]">
    <div className="source-setting-columns">
      <section className="source-setting-column">
        <h3>设置</h3>
        {controls.map(({ id, label, control }) => <div className="machine-setting-control" key={id}>
          <button className="machine-setting-pin" type="button" aria-pressed={pins.includes(id)}
            aria-label={(pins.includes(id) ? "取消固定" : "固定") + label}
            title={(pins.includes(id) ? "取消固定" : "固定到卡片")} onClick={() => togglePin(id)}>
            <Pin size={13} aria-hidden />
          </button>
          {control}
        </div>)}
        {!controls.length && <p className="machine-settings-empty">此机器没有可调整的设置。</p>}
        {message && <div className="machine-settings-empty" role="status">{message}</div>}
      </section>
      <section className="source-setting-column">
        <h3>计算公式</h3>
        {rows.map(({ label, math, result }) => <div className="source-setting-fact" key={label}>
          <span>{label}</span><span>{math && <>{math} <strong>= </strong></>}<strong>{result}</strong></span>
        </div>)}
        {!runtime && <p className="machine-settings-empty">选择配方后显示加工公式。</p>}
      </section>
    </div>
  </MenuPortal>;
}
