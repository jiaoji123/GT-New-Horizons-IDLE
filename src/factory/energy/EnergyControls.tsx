import { MouseIcon } from "../../original/MouseIcon";
import { carryRuleStructure, originalMachineRun } from "./machine-rules";
import { nextMachineTier } from "./machine-tuning";
import { useBoardDisplay } from "../board/display-settings";
import { formatCompact as compact } from "../../original/format-compact";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";

import type { MachineNode } from "../machines/MachineCard";
import type { MachineRecipeState } from "../machines/machine-recipes";
import { tierChipColors } from "../../original/clean/tokens";
import { getUiScale } from "../../original/ui-scale";
import {
  electricRecipeStats,
  MAX_MACHINE_AMPS,
  TIER_NAMES,
  VOLTAGES,
  type EnergyState,
} from "./model";
import { machineProcessingAmps } from "./machine-behavior";
import { productionPowerSource, type ProductionDraw } from "./production-power";
import { calculateElectricRound, electricBatchLimit } from "./overclock";
import { machineParallelLimit } from "./machine-behavior";
import { blastHeatRequired, blastHeatAvailable } from "./blast-heat";
import { PowerFactsPanel, PowerGuide, type PowerRun } from "./PowerFactsPanel";
import "./power-panel.css";

type Hover = { part: "amps" | "tier"; x: number; y: number };

function VoltageTierInfo({ hover, energy, runtime, itemId, tunable, generatorOutput }: {
  hover: Hover; energy: EnergyState; runtime?: MachineRecipeState; itemId?: string; tunable: boolean; generatorOutput?: number;
}) {
  const bounds = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 225, height: 160 });
  useLayoutEffect(() => {
    const element = bounds.current;
    if (!element) return;
    const { offsetWidth: width, offsetHeight: height } = element;
    setSize((current) => current.width === width && current.height === height ? current : { width, height });
  }, [energy.tier, energy.amps, runtime?.recipe, itemId, tunable]);

  const base = electricRecipeStats(runtime && { ...runtime, processing: undefined }, itemId);
  const original = runtime && base.eut > 0 ? originalMachineRun(runtime.recipe, energy, itemId) : undefined;
  const recipeTier = original?.report.minimumTier ?? runtime?.recipe.minimumTier;
  const minimum = TIER_NAMES.findIndex((name) => name.toUpperCase() === recipeTier?.toUpperCase());
  const fallback = !original && base.eut > 0 ? calculateElectricRound(base, energy, 1, itemId) : undefined;
  const duration = original?.stats.durationTicks ?? fallback?.durationTicks;
  const draw = original?.report.drawEuT ?? fallback?.eut;
  const stalled = original ? original.report.state === "over-tier" : minimum > energy.tier || base.eut > VOLTAGES[energy.tier];
  const rows = [
    { label: generatorOutput === undefined ? "配置电压" : "输出电压", value: TIER_NAMES[energy.tier] },
    ...(generatorOutput !== undefined ? [{ label: "每台机器发电", value: compact(generatorOutput) + " EU/t" }] : []),
    ...(recipeTier && recipeTier !== "NONE" ? [{ label: "配方等级", value: recipeTier }] : []),
    ...(duration !== undefined ? [{ label: "单次加工时间", value: compact(duration / 20) + " 秒" }] : []),
    ...(draw !== undefined ? [{ label: "每台机器耗电", value: compact(Math.abs(draw)) + " EU/t" }] : []),
  ];
  const scale = getUiScale();
  const vw = window.innerWidth / scale, vh = window.innerHeight / scale;
  return createPortal(
    <div ref={bounds} className="pw-wrap ui-zoom energy-power-tip" role="tooltip" data-clean-tip="" data-tip-panel="power"
      style={{ left: Math.max(4, Math.min(hover.x / scale + 12, vw - size.width - 4)),
        top: Math.max(4, Math.min(hover.y / scale + 12, vh - size.height - 4)), maxWidth: vw - 8 }}>
      <section className="pw pw-voltage-tier">
        <div className="pw-title">电压等级</div>
        {rows.map(({ label, value }) => <div className="pw-stat" key={label}><span>{label}</span><span>{value}</span></div>)}
        {stalled && <div className="pw-tier-warning">电压低于配方要求，无法加工</div>}
        {tunable && <>
          <div className="pw-rule" />
          <div className="pw-tier-actions">
            <span><MouseIcon input="left" />升一级</span>
            <span><MouseIcon input="right" />降一级</span>
            <span><MouseIcon input="wheel" />切换等级</span>
          </div>
        </>}
      </section>
    </div>,
    document.body,
  );
}
function PowerInfo({
  hover,
  energy,
  runtime,
  itemId,
  coilId,
  copies,
  inputAmps,
  source,
  activeDraw,
  tunable,
  tierOnly,
}: {
  hover: Hover;
  itemId?: string;
  coilId?: string;
  copies?: number;
  inputAmps: number;
  source: ReturnType<typeof productionPowerSource>;
  activeDraw?: ProductionDraw;
  tunable?: boolean;
  tierOnly?: boolean;
  energy: EnergyState;
  runtime?: MachineRecipeState;
}) {
  const { powerUnit } = useBoardDisplay();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 665, h: 300 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (el)
      setSize((current) =>
        current.w === el.offsetWidth && current.h === el.offsetHeight
          ? current
          : { w: el.offsetWidth, h: el.offsetHeight },
      );
  }, [hover.part, energy.tier, inputAmps, runtime?.recipe.id, powerUnit]);
  const scale = getUiScale(),
    vw = window.innerWidth / scale,
    vh = window.innerHeight / scale;
  const voltage = VOLTAGES[energy.tier];
  // Theoretical capability must not change when inventory or stored energy runs out.
  const base = electricRecipeStats(runtime ? { ...runtime, processing: undefined } : undefined, itemId);
  const runAt = (amps: number) => {
    const supply = carryRuleStructure(energy, { ...energy, amps, debugAmps: true });
    const required = runtime ? blastHeatRequired(runtime.recipe, itemId) : undefined;
    const available = blastHeatAvailable(itemId, coilId, energy.tier);
    const parallels = Math.max(1, Math.min(machineParallelLimit(itemId, energy.tier, copies ?? 1, runtime?.recipe, supply, coilId),
      base.eut > 0 ? electricBatchLimit(base.eut, carryRuleStructure(supply, { ...supply, stored: Infinity }), itemId, required, available, runtime?.recipe, coilId) : 1));
    const round = calculateElectricRound(base, supply, parallels, itemId, required, available, coilId, copies ?? 1);
    return { round, run: { duration: round.durationTicks, eut: base.eut > 0 ? round.eut : 0,
      parallels, runsPerSecond: base.eut > 0 ? parallels * 20 / round.durationTicks : 0 } satisfies PowerRun };
  };
  const current = runAt(machineProcessingAmps(itemId, energy));
  let nextAmps: number | undefined;
  let next: PowerRun | undefined;
  if (base.eut > 0) {
    let low = Math.max(1, inputAmps), high = low;
    while (high < MAX_MACHINE_AMPS) {
      high = Math.min(MAX_MACHINE_AMPS, high * 2);
      if (runAt(high).run.runsPerSecond > current.run.runsPerSecond * 1.0001) {
        while (high - low > 1) {
          const middle = Math.floor((low + high) / 2);
          if (runAt(middle).run.runsPerSecond > current.run.runsPerSecond * 1.0001) high = middle;
          else low = middle;
        }
        nextAmps = high;
        next = runAt(high).run;
        break;
      }
    }
  }
  const now = tierOnly && activeDraw ? { ...current.run, eut: activeDraw.eut } : current.run;
  const facts = { amps: inputAmps, tier: TIER_NAMES[energy.tier], volt: voltage,
    now, nextAmps, next, overclocks: current.round.overclocks,
    perfect: current.round.heatOverclocks, demand: now.eut, shared: false, machine: tierOnly || source === "machine" };
  return createPortal(
    <div
      ref={ref}
      className="pw-wrap ui-zoom energy-power-tip"
      role="tooltip"
      data-clean-tip=""
      data-tip-panel="power"
      style={{
        left: Math.max(4, Math.min(hover.x / scale + 12, vw - size.w - 4)),
        top: Math.max(4, Math.min(hover.y / scale + 12, vh - size.h - 4)),
        maxWidth: vw - 8,
      }}
    >
      <PowerFactsPanel facts={facts} />
      {tunable ? <PowerGuide part={hover.part} /> : <div className="pw pw-guide">
        <div className="pw-title">设备供电</div>
        <div className="pw-subtle">{source === "machine" || tierOnly ? "电压由机器型号决定。" : "电压由能源仓等级决定。"}</div>
        {!tierOnly && <div className="pw-subtle">加工预算 {compact(machineProcessingAmps(itemId, energy))} A</div>}
        <div className="pw-subtle">{tierOnly ? "DEBUG 模式可切换等级。" : "DEBUG 模式可调整电流和电压等级。"}</div>
      </div>}

    </div>,
    document.body,
  );
}

export function EnergyControls({ data, energy, runtime, inputAmps, activeDraw, onTune, tierOnly, tierRange, generatorOutput }: {
  data: MachineNode["data"];
  energy: EnergyState;
  runtime?: MachineRecipeState;
  inputAmps: number;
  activeDraw?: ProductionDraw;
  onTune?: (part: Hover["part"], value: number | undefined) => void;
  tierOnly?: boolean;
  tierRange?: readonly [number, number];
  generatorOutput?: number;
}) {
  const [hover, setHover] = useState<Hover>();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    setShown(false);
    if (!hover) return;
    const timer = window.setTimeout(() => setShown(true), 500);
    return () => window.clearTimeout(timer);
  }, [hover]);
  const [draft, setDraft] = useState<string>();
  const editing = onTune && draft !== undefined;
  const controls = useRef<HTMLDivElement>(null);
  const stepTier = (direction: number) => tierRange
    ? Math.max(tierRange[0], Math.min(tierRange[1], energy.tier + direction))
    : nextMachineTier(data.machineItemId, energy.tier, direction);
  const callbacks = useRef({ onTune, tier: energy.tier, amps: inputAmps, stepTier });
  callbacks.current = { onTune, tier: energy.tier, amps: inputAmps, stepTier };
  const tunable = !!onTune;
  const source = productionPowerSource(data);
  const singleBlock = !tierOnly && source === "machine";
  useEffect(() => {
    if (!tunable) setDraft(undefined);
    const element = controls.current;
    if (!tunable || !element) return;
    const wheel = (event: WheelEvent) => {
      const part = (event.target as HTMLElement).closest<HTMLElement>("button[data-power-part]")?.dataset.powerPart;
      if (!part || !event.deltaY) return;
      event.preventDefault();
      event.stopPropagation();
      const { onTune, tier, amps, stepTier } = callbacks.current;
      const direction = event.deltaY < 0 ? 1 : -1;
      if (part === "tier") {
        const next = stepTier(direction);
        if (next !== tier) onTune?.("tier", next);
      } else {
        const next = event.shiftKey ? amps * (direction > 0 ? 4 : .25) : amps + direction * (event.ctrlKey ? 10 : 1);
        onTune?.("amps", boundedAmps(next));
      }
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [tunable]);
  const submitAmps = () => {
    if (draft !== undefined && /^\d+$/.test(draft.trim())) onTune?.("amps", boundedAmps(Number(draft)));
    setDraft(undefined);
  };
  const moveTier = (direction: number) => {
    const next = stepTier(direction);
    if (next !== energy.tier) onTune?.("tier", next);
  };
  const colors = tierChipColors(TIER_NAMES[energy.tier]);
  const style = colors ? ({
    "--chip-bg": colors.background,
    "--chip-border": colors.border,
    "--chip-ink": colors.ink,
    "--chip-hover": colors.hover,
    "--chip-pressed": colors.pressed,
  } as CSSProperties) : undefined;
  const chipHover = (part: Hover["part"], e: { clientX: number; clientY: number }) =>
    setHover({ part, x: e.clientX, y: e.clientY });
  const underline = colors?.underline ? "" : undefined;
  return (
    <div ref={controls} className={`energy-controls nodrag nopan${tunable ? " nowheel" : ""}`}
      onMouseLeave={() => setHover(undefined)}>
      {!tierOnly && !singleBlock && (editing ? (
        <span className="cc-chip energy-amp-editor" data-editing="" style={style}>
          <input autoFocus aria-label="输入电流" inputMode="numeric" value={draft}
            onFocus={(event) => event.currentTarget.select()} onChange={(e) => setDraft(e.target.value)}
            onBlur={submitAmps}
            onKeyDown={(event) => {
              if (event.key === "Enter") submitAmps();
              if (event.key === "Escape") setDraft(undefined);
              event.stopPropagation();
            }} />
        </span>
      ) : onTune ? (
        <button type="button" className="cc-chip" data-power-part="amps" data-energy-chip="amps" style={style}
          aria-label={`调整电流 ${inputAmps} A`}
          onMouseEnter={(e) => chipHover("amps", e)}
          onClick={(e) => { if (e.altKey) onTune("amps", undefined); else setDraft(String(inputAmps)); }}
          onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onTune("amps", boundedAmps(inputAmps - 1)); }}>
          {compact(inputAmps)}A
        </button>
      ) : (
        <span className="cc-chip" data-fixed="" data-energy-chip="amps" style={style} aria-label={`最大输入 ${inputAmps} A`}
          onMouseEnter={(e) => chipHover("amps", e)}>{compact(inputAmps)}A</span>
      ))}
      {onTune ? (
        <button type="button" className="cc-chip" data-power-part="tier" data-energy-chip="tier" data-underline={underline} style={style}
          aria-label={`调整电压 ${TIER_NAMES[energy.tier]}`}
          onMouseEnter={(e) => chipHover("tier", e)}
          onClick={(e) => { if (e.altKey) onTune("tier", undefined); else moveTier(1); }}
          onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); moveTier(-1); }}>
          {TIER_NAMES[energy.tier]}
        </button>
      ) : (
        <span className="cc-chip" data-fixed="" data-energy-chip="tier" data-underline={underline} style={style}
          aria-label={`电压等级 ${TIER_NAMES[energy.tier]}`}
          onMouseEnter={(e) => chipHover("tier", e)}>{TIER_NAMES[energy.tier]}</span>
      )}
      {hover && shown && !editing && (singleBlock || generatorOutput !== undefined
        ? <VoltageTierInfo hover={hover} energy={energy} runtime={runtime} itemId={data.machineItemId} tunable={tunable} generatorOutput={generatorOutput} />
        : <PowerInfo hover={hover} energy={energy} runtime={runtime}
            itemId={data.machineItemId} coilId={data.blastCoilId} copies={data.aePatterns?.copies}
            inputAmps={inputAmps} activeDraw={activeDraw} source={source} tunable={tunable} tierOnly={tierOnly} />)}
    </div>
  );
}

function boundedAmps(value: number) {
  return Math.max(1, Math.min(MAX_MACHINE_AMPS, Math.round(value)));
}
