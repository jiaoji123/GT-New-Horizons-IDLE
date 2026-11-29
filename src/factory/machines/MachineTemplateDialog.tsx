import { ReactFlowProvider } from "@xyflow/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import type { Recipe, ResourceAmount } from "../../recipes/types";
import { defaultEnergy } from "../energy/model";
import { MachineCard, type MachineNode } from "./MachineCard";
import { createMachineRecipe, machineOutputCapacity, machineSlotKey } from "./machine-recipes";
import defaults from "./machine-template-defaults.json";
import "./machine-template.css";

type Settings = typeof defaults;
type Key = keyof Settings;
const groups: ReadonlyArray<{ title: string; controls: ReadonlyArray<readonly [Key, string, number, number]> }> = [
  { title: "外框", controls: [
    ["cardWidth", "卡片宽度", 180, 900], ["minHeight", "最小高度", 80, 480],
    ["cardPadding", "水平内边距", 0, 32], ["borderWidth", "边框宽度", 0, 8], ["selectionWidth", "选中描边", 0, 12],
  ] },
  { title: "标题栏", controls: [
    ["headerHeight", "高度", 20, 90], ["headerButton", "按钮尺寸", 12, 48],
    ["headerGap", "按钮间距", 0, 24], ["titleSize", "标题字号", 7, 28],
  ] },
  { title: "三列", controls: [
    ["inputWidth", "输入列宽度", 30, 400], ["centerWidth", "中列宽度", 30, 400],
    ["outputWidth", "输出列宽度", 30, 400], ["columnGap", "列间距", 0, 36],
  ] },
  { title: "资源槽", controls: [
    ["slotHeight", "槽位高度", 16, 90], ["slotIcon", "图标尺寸", 8, 64],
    ["slotGap", "上下间距", 0, 30], ["slotName", "名称字号", 6, 24], ["slotCount", "读数字号", 6, 28],
  ] },
  { title: "设备区", controls: [
    ["machineArt", "机器图尺寸", 16, 240], ["machineCount", "数量字号", 6, 32],
    ["progressHeight", "进度条高度", 8, 60], ["statusGap", "状态行间距", 0, 24],
  ] },
  { title: "电量与缩略图", controls: [
    ["energyHeight", "电量条高度", 10, 64], ["glanceArt", "缩略图尺寸 (%)", 10, 100],
    ["glanceName", "缩略图名称字号", 6, 36], ["glanceCount", "缩略图数量字号", 6, 36],
  ] },
];

const parameterLimits = new Map(groups.flatMap(({ controls }) =>
  controls.map(([key, label, min, max]) => [key, { label, min, max }] as const)));

const resizeTargets = [
  { label: "卡片外框", selector: ".cc-card", width: "cardWidth", height: "minHeight" },
  { label: "标题栏", selector: ".cc-head", height: "headerHeight" },
  { label: "菜单按钮", selector: ".cc-head .cc-key", width: "headerButton", height: "headerButton" },
  { label: "输入列", selector: '.cc-rail[data-side="input"]', width: "inputWidth" },
  { label: "中间设备区", selector: ".cc-pic", width: "centerWidth" },
  { label: "输出列", selector: '.cc-rail[data-side="output"]', width: "outputWidth" },
  { label: "资源槽", selector: ".machine-buffer-rows .cc-row, .cc-rail .base-empty-port", height: "slotHeight" },
  { label: "资源槽图标", selector: '.cc-rail[data-side="input"] .cc-icon', width: "slotIcon", height: "slotIcon" },
  { label: "机器图", selector: ".cc-pic :is(.cc-art, .cc-machine, .base-machine-placeholder)", width: "machineArt", height: "machineArt" },
  { label: "进度条", selector: ".furnace-progress", height: "progressHeight" },
  { label: "电量条", selector: ".energy-bar", height: "energyHeight" },
] as const satisfies ReadonlyArray<{ label: string; selector: string; width?: Key; height?: Key }>;
type ResizeTarget = { selector: string; width?: Key; height?: Key };
type Bounds = { left: number; top: number; width: number; height: number };

function ResizeControls({ preview, target, settings, change }: {
  preview: RefObject<HTMLDivElement | null>; target: ResizeTarget;
  settings: Settings; change: (key: Key, value: number) => void;
}) {
  const [bounds, setBounds] = useState<Bounds>();
  const drag = useRef<{ pointer: number; key: Key; axis: "x" | "y"; origin: number; start: number }>();

  useLayoutEffect(() => {
    const root = preview.current;
    const element = root?.querySelector<HTMLElement>(target.selector);
    if (!root || !element) {
      setBounds(undefined);
      return;
    }
    const measure = () => {
      const box = element.getBoundingClientRect();
      if (!box.width || !box.height) {
        setBounds(undefined);
        return;
      }
      const origin = root.getBoundingClientRect();
      const next = { left: box.left - origin.left, top: box.top - origin.top, width: box.width, height: box.height };
      setBounds((current) => current && current.left === next.left && current.top === next.top &&
        current.width === next.width && current.height === next.height ? current : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(element);
    return () => observer.disconnect();
  });

  if (!bounds) return null;
  const handles = [
    { key: target.width, axis: "x", left: bounds.width, top: bounds.height / 2 },
    { key: target.height, axis: "y", left: bounds.width / 2, top: bounds.height },
  ] as const;
  return <div className="machine-template-resize" style={bounds}>
    {handles.map(({ key, axis, left, top }) => {
      if (!key) return null;
      const { label, min, max } = parameterLimits.get(key)!;
      const update = (value: number) => change(key, Math.max(min, Math.min(max, Math.round(value))));
      return <button key={axis} type="button" className="machine-template-handle" data-axis={axis}
        aria-label={label + " " + (axis === "x" ? "横向控制点" : "纵向控制点")}
        title={label + " · " + settings[key] + " px"} style={{ left, top }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { pointer: event.pointerId, key, axis,
            origin: axis === "x" ? event.clientX : event.clientY, start: settings[key] };
        }}
        onPointerMove={(event) => {
          const active = drag.current;
          if (active?.pointer !== event.pointerId || active.axis !== axis || active.key !== key) return;
          update(active.start + (axis === "x" ? event.clientX : event.clientY) - active.origin);
        }}
        onLostPointerCapture={() => { drag.current = undefined; }}
        onKeyDown={(event) => {
          const direction = axis === "x"
            ? (event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0)
            : (event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0);
          if (!direction) return;
          event.preventDefault();
          update(settings[key] + direction * (event.shiftKey ? 10 : 1));
        }} />;
    })}
  </div>;
}

function ParameterInput({ id, value, min, max, change }: {
  id: Key; value: number; min: number; max: number; change: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  return <input id={"template-" + id} type="number" min={min} max={max} value={draft ?? value}
    onBlur={() => setDraft(undefined)}
    onChange={(event) => {
      const number = event.currentTarget.valueAsNumber;
      setDraft(event.currentTarget.value);
      if (Number.isInteger(number) && number >= min && number <= max) change(number);
    }} />;
}

const scenarios = [
  ["empty", "未选配方"], ["waiting", "等待原料"], ["running", "运行中"],
  ["power", "缺电停机"], ["full", "输出已满"], ["multiple", "多种输入输出"],
] as const;
type Scenario = typeof scenarios[number][0];
const sampleItem = "gregtech:gt.blockmachines@301";

const resource = (id: string, displayName: string, kind: "item" | "fluid" = "item"): ResourceAmount => ({
  id, kind, amount: kind === "fluid" ? 1000 : 1, displayName, recipeCount: 0,
});
const sampleRecipe: Recipe = {
  id: "debug:template", name: "布局预览", machineType: "Macerator", minimumTier: "LV", durationTicks: 100, eut: 8,
  inputs: [resource("minecraft:cobblestone", "圆石")], outputs: [resource("minecraft:gravel", "沙砾")],
};
const mixedRecipe: Recipe = {
  ...sampleRecipe, id: "debug:template-multiple",
  inputs: [...sampleRecipe.inputs, resource("minecraft:sand", "沙子"), resource("water", "水", "fluid")],
  outputs: [...sampleRecipe.outputs, resource("minecraft:flint", "燧石"), resource("steam", "蒸汽", "fluid")],
};

const sampleStacks = [...mixedRecipe.inputs, ...mixedRecipe.outputs].map((resource) => ({ resource, count: 1 }));

function previewData(scenario: Scenario, display: ReturnType<typeof useStackDisplay>): MachineNode["data"] {
  const data: MachineNode["data"] = {
    title: "标准模板 · 基础打粉机", machineItemId: sampleItem,
    energy: { ...defaultEnergy(sampleItem), stored: scenario === "power" ? 0 : 4200 },
    powerShutdown: scenario === "power" ? true : undefined,
  };
  if (scenario === "empty") return data;
  const recipe = scenario === "multiple" ? mixedRecipe : sampleRecipe;
  const show = (resource: ResourceAmount) => ({ ...resource, ...display(resource) });
  const runtime = createMachineRecipe({ ...recipe, inputs: recipe.inputs.map(show), outputs: recipe.outputs.map(show) });
  if (scenario !== "waiting")
    for (const input of runtime.recipe.inputs) runtime.inputs[machineSlotKey(input)] = input.amount * 3;
  if (scenario === "full" || scenario === "multiple")
    for (const output of runtime.recipe.outputs)
      runtime.outputs[machineSlotKey(output)] = scenario === "full" ? machineOutputCapacity(runtime, output) : output.amount * 5;
  if (scenario === "running") runtime.processing = { progressSeconds: 2.4, batches: 1, durationTicks: 100, eut: 8 };
  return { ...data, machineRecipe: runtime };
}

function readSettings(input: unknown): Settings {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("请选择参数 JSON 文件");
  const result = { ...defaults };
  let seen = false;
  for (const { controls } of groups) {
    for (const [key, label, min, max] of controls) {
      if (!Object.hasOwn(input, key)) continue;
      const value = (input as Record<string, unknown>)[key];
      if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max)
        throw new Error(label + "须为 " + min + " 到 " + max + " 之间的整数");
      result[key] = value;
      seen = true;
    }
  }
  if (!seen) throw new Error("文件里没有可用的模板参数");
  return result;
}

export function MachineTemplateDialog({ open, close }: { open: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [resizeIndex, setResizeIndex] = useState(0);
  const [overrides, setSettings] = useState<Settings>();
  const settings = overrides ?? defaults;
  const [scenario, setScenario] = useState<Scenario>("waiting");
  const [selected, setSelected] = useState(false);
  const [glance, setGlance] = useState(false);
  const [message, setMessage] = useState("");
  const display = useStackDisplay(open ? sampleStacks : []);
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
  }, [open]);
  if (!open) return null;

  const importFile = async (file: File) => {
    try {
      if (file.size > 32_768) throw new Error("参数文件超过 32 KB");
      setSettings(readSettings(JSON.parse(await file.text())));
      setMessage("已载入参数");
    } catch (error) {
      setMessage(error instanceof SyntaxError ? "JSON 格式错误" : error instanceof Error ? error.message : "无法读取参数文件");
    }
  };
  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(settings, null, 2) + "\n"], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "machine-template-defaults.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const change = (key: Key, value: number) =>
    setSettings((current) => ({ ...(current ?? defaults), [key]: value }));
  const style = Object.fromEntries(Object.entries(settings).map(([key, value]) =>
    ["--machine-template-" + key, value + (key === "glanceArt" ? "%" : "px")])) as CSSProperties;

  return createPortal(
    <dialog ref={dialog} className="machine-template-dialog" role="dialog" aria-labelledby="machine-template-title"
      onKeyDown={(event) => event.stopPropagation()}
      onKeyUp={(event) => event.stopPropagation()}
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <header>
        <strong id="machine-template-title">普通机器模板调试</strong>
        <button type="button" aria-label="关闭" onClick={close}>×</button>
      </header>
      <div className="machine-template-layout">
        <div className="machine-template-controls">
          <div className="machine-template-actions">
            <button type="button" onClick={() => { setSettings(undefined); setMessage("已恢复默认值"); }}>恢复默认值</button>
            <button type="button" onClick={() => fileInput.current?.click()}>导入 JSON</button>
            <button type="button" onClick={exportFile}>导出 JSON</button>
            <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void importFile(file);
            }} />
          </div>
          {message && <output role="status">{message}</output>}
          <table>
            <thead><tr><th scope="col">参数</th><th scope="col">数值</th></tr></thead>
            {groups.map(({ title, controls }) => <tbody key={title}>
              <tr><th colSpan={2} scope="rowgroup">{title}</th></tr>
              {controls.map(([key, label, min, max]) => <tr key={key}>
                <th scope="row"><label htmlFor={"template-" + key}>{label}</label></th>
                <td><ParameterInput id={key} min={min} max={max} value={settings[key]}
                  change={(value) => change(key, value)} /></td>
              </tr>)}
            </tbody>)}
          </table>
        </div>
        <section className="machine-template-example" aria-label="机器实时预览">
          <div className="machine-template-actions">
            <label>示例状态 <select value={scenario} onChange={(event) => setScenario(event.currentTarget.value as Scenario)}>
              {scenarios.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
            </select></label>
            <label><input type="checkbox" checked={selected} onChange={(event) => setSelected(event.currentTarget.checked)} />选中</label>
            <label>拖拽调整 <select value={glance ? 0 : resizeIndex} disabled={glance}
              onChange={(event) => setResizeIndex(Number(event.currentTarget.value))}>
              {resizeTargets.map(({ label }, index) => <option value={index} key={label}>{label}</option>)}
            </select></label>
            <label><input type="checkbox" checked={glance} onChange={(event) => setGlance(event.currentTarget.checked)} />缩略图</label>
          </div>
          <div className="machine-template-stage" data-template-glance={glance || undefined} style={style}>
            <div className="machine-template-card" ref={preview}>
              <div inert><ReactFlowProvider>
                <MachineCard id="debug-template-preview" type="machine" data={previewData(scenario, display)} selected={selected}
                  dragging={false} zIndex={0} selectable={false} deletable={false} draggable={false}
                  isConnectable={false} positionAbsoluteX={0} positionAbsoluteY={0} />
              </ReactFlowProvider></div>
              <ResizeControls preview={preview} target={resizeTargets[glance ? 0 : resizeIndex]}
                settings={settings} change={change} />
            </div>
          </div>
        </section>
      </div>
    </dialog>, document.body,
  );
}
