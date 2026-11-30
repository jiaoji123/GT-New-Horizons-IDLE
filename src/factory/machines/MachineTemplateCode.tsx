import { useEffect, useLayoutEffect, useRef, useState } from "react";

const files = {
  machine: { path: "src/factory/machines/MachineCard.tsx", load: () => import("./MachineCard.tsx?raw") },
  controls: { path: "src/factory/energy/EnergyControls.tsx", load: () => import("../energy/EnergyControls.tsx?raw") },
  bar: { path: "src/factory/energy/EnergyBar.tsx", load: () => import("../energy/EnergyBar.tsx?raw") },
  slots: { path: "src/recipes/browser/LookupRow.tsx", load: () => import("../../recipes/browser/LookupRow.tsx?raw") },
  shared: { path: "src/original/clean/clean.css", load: () => import("../../original/clean/clean.css?raw") },
  base: { path: "src/style.css", load: () => import("../../style.css?raw") },
  energy: { path: "src/factory/energy/energy.css", load: () => import("../energy/energy.css?raw") },
  preview: { path: "src/factory/machines/machine-template.css", load: () => import("./machine-template.css?raw") },
};

type Location = readonly [file: keyof typeof files, anchor: string];
const locations: Record<string, readonly Location[]> = {
  frame: [["machine", "onPointerUpCapture={install}"], ["shared", ".cc-card {"], ["preview", ".machine-template-card .cc-card {"]],
  header: [["machine", "onPointerUpCapture={install}"], ["shared", ".cc-head {"], ["preview", ".machine-template-card .cc-head {"]],
  divider: [["machine", 'className="cc-head-divider"'], ["shared", ".cc-head > .cc-head-divider {"]],
  button: [["machine", 'onClick={(event) => openCardActions(id, event.currentTarget)}'], ["shared", ".cc-key {"], ["preview", ".cc-head .cc-key {"]],
  gear: [["machine", 'aria-label="机器设置"'], ["shared", '.cc-key[data-glyph="gear"]'], ["preview", ".cc-head .cc-key {"]],
  title: [["machine", 'className="cc-name">{title}'], ["shared", ".cc-name {"], ["preview", ".machine-template-card .cc-name {"]],
  power: [["controls", "ref={controls}"], ["energy", ".energy-controls"]],
  amps: [["controls", 'data-energy-chip="amps"'], ["energy", ".energy-controls"]],
  tier: [["controls", 'data-energy-chip="tier"'], ["energy", ".energy-controls"]],
  input: [["machine", '{electric && runtime && runtime.recipe.eut > 0'], ["shared", '.cc-rail[data-side="input"]']],
  center: [["machine", "const machinePicture = ("], ["shared", ".cc-pic {"]],
  output: [["machine", '{sourceModel && sourceSlots("outputs")}'], ["shared", '.cc-rail[data-side="output"]']],
  "power-row": [["machine", "const renderPowerRow"], ["shared", ".cc-row {"]],
  "power-bolt": [["machine", 'className="cc-bolt"'], ["shared", ".cc-bolt"]],
  "power-name": [["machine", 'className="cc-pname">{label}'], ["shared", ".cc-pname {"]],
  "power-number": [["machine", "data-unit={reading.unit}"], ["shared", ".cc-num {"]],
  art: [["machine", "const machinePicture = ("], ["preview", ".base-machine-placeholder) {"]],
  count: [["machine", "base-machine-count"], ["shared", ".cc-count::before {"]],
  status: [["machine", "electricStatus(activeRuntime"], ["base", ".furnace-status {"]],
  progress: [["machine", 'aria-label="电力加工进度"'], ["base", ".furnace-progress {"]],
  "progress-fill": [["machine", 'aria-label="电力加工进度"'], ["base", ".furnace-progress-fill {"]],
  "progress-text": [["machine", 'aria-label="电力加工进度"'], ["base", ".furnace-progress-time {"]],
  "work-power": [["machine", "powerText(electricStats.eut"], ["base", ".furnace-burn {"]],
  energy: [["bar", 'aria-label="电量缓存"'], ["energy", ".energy-bar.cc-foot.cc-row {"]],
  "energy-tier": [["bar", 'data-energy-label="tier"'], ["energy", ".energy-bar > span"]],
  "energy-amount": [["bar", 'data-energy-label="stored"'], ["energy", ".energy-bar > span"]],
  "energy-bolt": [["bar", 'data-energy-label="bolt"'], ["energy", ".energy-bar > span"]],
  "energy-voltage": [["bar", 'data-energy-label="voltage"'], ["energy", ".energy-bar > span"]],
  "energy-current": [["bar", 'data-energy-label="current"'], ["energy", ".energy-bar > span"]],
  "energy-capacity": [["bar", 'data-energy-label="capacity"'], ["energy", ".energy-bar > span"]],
  "menu-glyph": [["machine", 'aria-haspopup="menu"'], ["shared", '.cc-key[data-glyph="menu"]']],
  "gear-glyph": [["machine", 'aria-label="机器设置"'], ["shared", '.cc-key[data-glyph="gear"]']],
};
const filledSlot: readonly Location[] = [
  ["slots", "{placeholderIcon ?? <RowIcon"], ["shared", ".cc-row {"], ["preview", ".cc-rail :is(.cc-row"],
];
const emptySlot: readonly Location[] = [
  ["machine", "选择当前机器的配方"], ["base", ".cc-card .cc-row.machine-recipe-picker {"],
];

function controlLocations(target: string, empty: boolean): readonly Location[] {
  if (locations[target]) return locations[target];
  if (target.startsWith("plus-") || empty && (target === "slot" || target.startsWith("slot-"))) return emptySlot;
  if (target === "icon" || target.startsWith("icon-")) return [["slots", "function RowIcon"], ["shared", ".cc-icon {"]];
  if (target.startsWith("name-")) return [["slots", 'className="cc-pname"'], ["shared", ".cc-pname {"]];
  if (target.startsWith("amount-")) return [["slots", 'className="cc-num"'], ["shared", ".cc-num {"]];
  return filledSlot;
}

export function MachineTemplateCode({ target, label, empty, jump }: { target: string; label: string; empty: boolean; jump: number }) {
  const [choice, setChoice] = useState(0);
  const [loaded, setLoaded] = useState<{ file: keyof typeof files; lines?: string[] }>();
  const links = controlLocations(target, empty);
  const [file, marker] = links[choice] ?? links[0];
  const source = files[file];
  useEffect(() => {
    let live = true;
    void source.load().then(({ default: code }) => {
      if (live) setLoaded({ file, lines: code.split(/\r?\n/) });
    }).catch(() => { if (live) setLoaded({ file }); });
    return () => { live = false; };
  }, [file, source]);
  const lines = loaded?.file === file ? loaded.lines : undefined;
  const index = lines?.findIndex((line) => line.includes(marker)) ?? -1;
  const block = useRef<HTMLPreElement>(null);
  useLayoutEffect(() => {
    if (block.current && index >= 0) block.current.scrollTop = Math.max(0, (index - 2) * 17);
  }, [file, index, jump]);
  return <section className="machine-template-code" aria-label="控件代码">
    <div className="machine-template-actions">
      <strong>控件代码 · {label}</strong>
      {links.map(([key], index) => <button type="button" key={key} aria-pressed={choice === index}
        onClick={() => setChoice(index)}>{index === 0 ? "组件" : key === "preview" ? "预览样式" : "原样式"}</button>)}
      <span className="machine-template-source">{source.path}{index >= 0 ? " · 第 " + (index + 1) + " 行" : ""}</span>
    </div>
    {lines && index >= 0 ? <pre key={file + marker} ref={block} data-copyable-text tabIndex={0}><code>
      {lines.map((line, offset) => <span className="machine-template-code-line"
        key={offset} data-current={offset === index || undefined}>
        <span aria-hidden>{offset + 1}</span>{line || " "}
      </span>)}
    </code></pre> : <p role="status">{loaded?.file !== file ? "正在读取代码…" : lines ? "未在文件中定位到对应代码" : "无法读取代码"}</p>}
  </section>;
}
