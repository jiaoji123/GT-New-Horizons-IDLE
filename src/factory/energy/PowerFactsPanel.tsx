import type { CSSProperties } from "react";
import { formatCompact as compact } from "../../original/format-compact";
import { tierChipColors } from "../../original/clean/tokens";
export interface PowerRun { duration: number; eut: number; parallels: number; runsPerSecond: number }
export interface PowerFacts { amps: number; tier: string; volt: number; now: PowerRun; nextAmps?: number; next?: PowerRun; overclocks: number; perfect: number; demand: number; shared: boolean; machine?: boolean }

const amps = (value: number) => `${compact(value)}A`;
const seconds = (ticks: number) => `${compact(ticks / 20)} s`;

function Tag({ tier }: { tier: string }) {
  const colors = tierChipColors(tier);
  const style = colors
    ? ({ "--tag-bg": colors.background, "--tag-border": colors.border, "--tag-ink": colors.ink } as CSSProperties)
    : undefined;
  return (
    <span className="pw-tag" style={style}>
      {tier}
    </span>
  );
}

function overclockText(facts: PowerFacts): string {
  if (facts.overclocks === 0) return "无";
  if (facts.perfect === 0) return String(facts.overclocks);
  return `${facts.perfect} 次完美，${facts.overclocks - facts.perfect} 次普通`;
}

function Box({ label, unit, before, after }: { label: string; unit: string; before: string; after: string }) {
  return (
    <div className="pw-box">
      <span>
        {label} <small>{unit}</small>
      </span>
      <b>
        {before} <span style={{ display: "inline", color: "#a3a3a3" }}>→</span> {after}
      </b>
    </div>
  );
}

/** From nothing to the next step: the bar filled to what is supplied, ticks where the draw and the supply are. */
function Scale({ facts }: { facts: PowerFacts }) {
  const next = facts.nextAmps!;
  const supplied = facts.amps;
  const draw = facts.volt > 0 ? facts.now.eut / facts.volt : 0;
  const ps = Math.min(1, supplied / next);
  const pd = Math.min(1, draw / next);
  const slide = (p: number): CSSProperties => ({ left: `${p * 100}%`, transform: `translateX(-${p * 100}%)` });
  return (
    <div className="pw-scale">
      <span className="pw-mark pw-subtle" style={{ left: 0, top: 0 }}>
        0A
      </span>
      <span className="pw-mark" style={{ right: 0, top: 0 }}>
        {amps(next)} 下一档
      </span>
      <span className="pw-mark" style={{ ...slide(ps), top: 15 }}>
        {amps(supplied)} 已供给
      </span>
      <div className="pw-bar">
        <div className="pw-fill" style={{ width: `calc((100% - 2px) * ${ps})` }} />
        <i className="pw-tick" style={{ left: `calc(1px + (100% - 2px) * ${ps})`, top: -4, height: 17 }} />
        <i className="pw-tick" style={{ left: `calc(1px + (100% - 2px) * ${pd})`, top: 0, height: 9 }} />
        <i className="pw-tick" style={{ left: "calc(100% - 2px)", top: -4, height: 17 }} />
      </div>
      <span className="pw-mark" style={{ ...slide(pd), top: 44 }}>
        {amps(draw)} 消耗
      </span>
    </div>
  );
}

export function PowerFactsPanel({ facts }: { facts: PowerFacts }) {
  const { now, next } = facts;
  const hatchAmps = facts.amps === 1 ? 1 : 2;
  const hatches = facts.amps / hatchAmps;
  const stats: Array<[string, string]> = [
    ["超频次数", overclockText(facts)],
    ["并行数", String(now.parallels)],
    ["每轮时间", seconds(now.duration)],
    ["每秒配方数", compact(now.runsPerSecond)],
    ["每轮电量", compact(now.eut * now.duration)],
    ["耗电", `${compact(now.eut)} EU/t`],
  ];
  return (
    <div className="pw" data-power-panel="">
      <div className="pw-title">电力输入</div>
      <div className="pw-line">
        <span>
          {compact(facts.amps)}A ×<Tag tier={facts.tier} />= {compact(facts.volt * facts.amps)} EU/t
        </span>
        <span>
          {facts.machine ? "机器额定输入" : <>{compact(hatches)}
          <Tag tier={facts.tier} />
          {facts.amps <= hatchAmps ? "能源仓" : "能源仓"}
          <span className="pw-subtle">({hatchAmps}A / 仓)</span></>}
        </span>
      </div>
      <div className="pw-rule" />
      <div className="pw-stats">
        {stats.map(([label, value]) => (
          <div key={label} className="pw-stat">
            <span>{label}</span>
            <span>{value}</span>
          </div>
        ))}
      </div>
      <div className="pw-rule" />
      {next && facts.nextAmps !== undefined ? (
        <>
          <div className="pw-line">
            <span>下一档提升</span>
            <span>
              +{amps(facts.nextAmps - facts.amps)}
              <Tag tier={facts.tier} />
            </span>
          </div>
          <div className="pw-boxes">
            <Box label="产出" unit="配方/秒" before={compact(now.runsPerSecond)} after={compact(next.runsPerSecond)} />
            <Box label="时间" unit="每轮" before={seconds(now.duration)} after={seconds(next.duration)} />
            <Box label="耗电" unit="EU/t" before={compact(now.eut)} after={compact(next.eut)} />
          </div>
          <Scale facts={facts} />
        </>
      ) : (
        <div className="pw-line">
          <span>下一档提升</span>
          <span className="pw-subtle">增加电流不再提速</span>
        </div>
      )}
      <div className="pw-rule" />
      <div className="pw-line">
        <span className="pw-subtle">此卡理论耗电</span>
        <span>{compact(facts.demand)} EU/t</span>
      </div>
      <div className="pw-subtle">{facts.shared ? "全部配方所需机器的总耗电。" : "按当前堆叠与并行计算。"}</div>
    </div>
  );
}

/** What the mouse does on the amps and tier chips; the section for the chip under the mouse is marked. */
export function PowerGuide({ part }: { part?: "amps" | "tier" | "power" }) {
  const amp: Array<[string, string]> = [
    ["输入电流", "左键"],
    ["-1", "右键"],
    ["+1 / -1", "滚轮"],
    ["+10 / -10", "Ctrl + 滚轮"],
    ["×4 / ÷4", "Shift + 滚轮"],
  ];
  const tier: Array<[string, string]> = [
    ["升档", "左键、滚轮向上"],
    ["降档", "右键、滚轮向下"],
  ];
  const section = (title: string, rows: Array<[string, string]>, on: boolean) => (
    <div className="pw-guide-sec" data-on={on ? "" : undefined}>
      <div className="pw-title">{title}</div>
      {rows.map(([what, how]) => (
        <div key={what} className="pw-guide-row">
          <span>{what}</span>
          <span>{how}</span>
        </div>
      ))}
    </div>
  );
  return (
    <div className="pw pw-guide" data-power-guide="">
      {section("电流", amp, part === "amps")}
      {section("电压等级", tier, part === "tier")}
    </div>
  );
}

