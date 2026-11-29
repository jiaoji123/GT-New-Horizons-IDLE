import { ReactFlowProvider } from "@xyflow/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import type { Recipe, ResourceAmount } from "../../recipes/types";
import { defaultEnergy } from "../energy/model";
import { MachineTemplateCode } from "./MachineTemplateCode";
import { MachineCard, type MachineNode } from "./MachineCard";
import { createMachineRecipe, machineOutputCapacity, machineSlotKey } from "./machine-recipes";
import templateDefaults from "./machine-template-defaults.json";
import "./machine-template.css";

const { offsets: defaultOffsets, ...defaults } = templateDefaults;
type Settings = typeof defaults;
type Key = keyof Settings;
const groups: ReadonlyArray<{ title: string; controls: ReadonlyArray<readonly [Key, string, number, number]> }> = [
  { title: "外框", controls: [
    ["cardWidth", "卡片宽度", 180, 900], ["minHeight", "最小高度", 80, 480],
    ["cardPadding", "水平内边距", 0, 32], ["borderWidth", "边框宽度", 0, 8], ["selectionWidth", "选中描边", 0, 12],
  ] },
  { title: "标题栏", controls: [
    ["headerHeight", "高度", 20, 90], ["headerButton", "按钮宽度", 12, 48], ["headerButtonHeight", "按钮高度", 12, 48],
    ["headerGap", "按钮间距", 0, 24], ["titleSize", "标题字号", 7, 28],
  ] },
  { title: "三列", controls: [
    ["inputWidth", "输入列宽度", 30, 400], ["centerWidth", "中列宽度", 30, 400],
    ["outputWidth", "输出列宽度", 30, 400], ["columnGap", "列间距", 0, 36],
  ] },
  { title: "资源槽", controls: [
    ["slotHeight", "槽位高度", 16, 90], ["slotIcon", "图标宽度", 8, 64], ["slotIconHeight", "图标高度", 8, 64],
    ["slotGap", "上下间距", 0, 30], ["slotName", "名称字号", 6, 24], ["slotCount", "读数字号", 6, 28],
  ] },
  { title: "设备区", controls: [
    ["machineArt", "机器图宽度", 16, 240], ["machineArtHeight", "机器图高度", 16, 240], ["machineCount", "数量字号", 6, 32],
    ["progressHeight", "进度条高度", 8, 60], ["statusGap", "状态行间距", 0, 24],
  ] },
  { title: "电量与缩略图", controls: [
    ["energyHeight", "电量条高度", 10, 64], ["glanceArt", "缩略图尺寸 (%)", 10, 100],
    ["glanceName", "缩略图名称字号", 6, 36], ["glanceCount", "缩略图数量字号", 6, 36],
  ] },
];

const parameterLimits = new Map(groups.flatMap(({ controls }) =>
  controls.map(([key, label, min, max]) => [key, { label, min, max }] as const)));

type ResizeTarget = { id: string; label: string; selector: string; parent?: string; width?: Key; height?: Key };
const fixedTargets: readonly ResizeTarget[] = [
  { id: "frame", label: "卡片外框", selector: ".cc-card", width: "cardWidth", height: "minHeight" },
  { id: "header", parent: "frame", label: "标题栏", selector: ".cc-head", height: "headerHeight" },
  { id: "button", parent: "header", label: "菜单按钮", selector: '.cc-head .cc-key[data-glyph="menu"]', width: "headerButton", height: "headerButtonHeight" },
  { id: "gear", parent: "header", label: "设置按钮", selector: '.cc-head .cc-key[data-glyph="gear"]', width: "headerButton", height: "headerButtonHeight" },
  { id: "title", parent: "header", label: "标题", selector: ".cc-head .cc-name" },
  { id: "power", parent: "header", label: "电压与电流", selector: ".energy-controls" },
  { id: "input", parent: "frame", label: "输入列", selector: '.cc-rail[data-side="input"]', width: "inputWidth" },
  { id: "center", parent: "frame", label: "中间设备区", selector: ".cc-pic", width: "centerWidth" },
  { id: "output", parent: "frame", label: "输出列", selector: '.cc-rail[data-side="output"]', width: "outputWidth" },

  { id: "art", parent: "center", label: "机器图", selector: ".cc-pic :is(.cc-art, .cc-machine, .base-machine-placeholder)", width: "machineArt", height: "machineArtHeight" },
  { id: "count", parent: "center", label: "机器数量", selector: ".cc-pic .cc-count" },
  { id: "status", parent: "center", label: "运行状态", selector: ".cc-pic .furnace-status" },
  { id: "progress", parent: "center", label: "进度条", selector: ".furnace-progress", height: "progressHeight" },
  { id: "energy", parent: "frame", label: "电量条", selector: ".energy-bar", height: "energyHeight" },
  { id: "divider", parent: "header", label: "分割线", selector: '.cc-head-divider' },
  { id: "amps", parent: "power", label: "电流", selector: '[data-energy-chip="amps"]' },
  { id: "tier", parent: "power", label: "电压", selector: '[data-energy-chip="tier"]' },
  { id: "power-row", parent: "input", label: "电力输入槽", selector: '.cc-rail[data-side="input"] .cc-row[data-power]', height: "slotHeight" },
  { id: "power-bolt", parent: "power-row", label: "闪电图标", selector: '.cc-rail .cc-row[data-power] .cc-bolt' },
  { id: "power-number", parent: "power-row", label: "耗电读数", selector: '.cc-rail .cc-row[data-power] .cc-num' },
  { id: "power-name", parent: "power-row", label: "电力名称", selector: '.cc-rail .cc-row[data-power] .cc-pname' },
  { id: "progress-fill", parent: "progress", label: "进度填充", selector: '.furnace-progress .furnace-progress-fill' },
  { id: "progress-text", parent: "progress", label: "时间文字", selector: '.furnace-progress .furnace-progress-time' },
  { id: "work-power", parent: "center", label: "耗电与超频文字", selector: '.cc-pic .furnace-burn' },
  { id: "energy-tier", parent: "energy", label: "电量条等级文字", selector: '[data-energy-label="tier"]' },
  { id: "energy-amount", parent: "energy", label: "电量条容量文字", selector: '[data-energy-label="stored"]' },
  { id: "menu-glyph", parent: "button", label: "三横线图标", selector: '.cc-key[data-glyph="menu"] > .cc-key-glyph' },
  { id: "gear-glyph", parent: "gear", label: "齿轮图标", selector: '.cc-key[data-glyph="gear"] > .cc-key-glyph' },
  { id: "energy-bolt", parent: "energy-tier", label: "电量条闪电", selector: '[data-energy-label="bolt"]' },
  { id: "energy-voltage", parent: "energy-tier", label: "电量条电压", selector: '[data-energy-label="voltage"]' },
  { id: "energy-current", parent: "energy-amount", label: "当前电量", selector: '[data-energy-label="current"]' },
  { id: "energy-capacity", parent: "energy-amount", label: "电量上限", selector: '[data-energy-label="capacity"]' },
];
const slotTargets: ResizeTarget[] = (["input", "output"] as const).flatMap((side) =>
  [1, 2, 3].flatMap((index) => {
    const sideName = side === "input" ? "输入" : "输出";
    const rail = '.cc-rail[data-side="' + side + '"]';
    const row = rail + " .machine-buffer-rows > .cc-row:nth-child(" + index + ")";
    const suffix = side + "-" + index;
    const firstInput = side === "input" && index === 1;
    const id = firstInput ? "slot" : "slot-" + suffix;
    return [
      { id, parent: side, label: sideName + "槽 " + index,
        selector: index === 1 ? row + ", " + rail + " > .machine-recipe-picker" : row, height: "slotHeight" },
      { id: firstInput ? "icon" : "icon-" + suffix, parent: id, label: "图标",
        selector: row + " .cc-icon", width: "slotIcon", height: "slotIconHeight" },
      { id: "name-" + suffix, parent: id, label: "名称", selector: row + " .cc-pname" },
      { id: "amount-" + suffix, parent: id, label: "数量或速率", selector: row + " .cc-num" },
      ...(index === 1 ? [{ id: "plus-" + side, parent: id, label: "选择配方的加号",
        selector: rail + " > .machine-recipe-picker .machine-recipe-plus" }] : []),
    ] satisfies ResizeTarget[];
  }),
);
const resizeTargets = [...fixedTargets, ...slotTargets];
const targetIndices = new Map(resizeTargets.map(({ id }, index) => [id, index]));
const targetPaths = resizeTargets.map((target, index) => {
  const path = [index];
  for (let parent = target.parent; parent !== undefined;) {
    const parentIndex = targetIndices.get(parent);
    if (parentIndex === undefined) break;
    path.unshift(parentIndex);
    parent = resizeTargets[parentIndex].parent;
  }
  return path;
});
const targetOptions = resizeTargets.map((target, index) => ({ ...target, index, path: targetPaths[index] }))
  .sort((a, b) => {
    const firstDifference = a.path.findIndex((index, depth) => depth < b.path.length && b.path[depth] !== index);
    return firstDifference < 0 ? a.path.length - b.path.length : a.path[firstDifference] - b.path[firstDifference];
  });
const optionLabel = ({ label, path }: typeof targetOptions[number]) =>
  path.length > 1 ? "\u3000".repeat(path.length - 2) + "└ " + label : label;
const controlPositions = resizeTargets.filter(({ id }) => id !== "frame").map(({ selector, id }) =>
  selector.split(", ").map((part) =>
    ".machine-template-card " + part + " { translate: var(--machine-template-position-" + id + ", none); }").join("\n"),
).join("\n");
type Bounds = { left: number; top: number; width: number; height: number };
type Point = { x: number; y: number };
type Offsets = Partial<Record<ResizeTarget["id"], Point>>;
type Axis = keyof Point;
type Mark = 0 | 0.5 | 1;
type Guides = Partial<Point>;
type Values = { settings: Settings; offsets: Offsets };
type History = { current: Values; past: Values[]; future: Values[]; start?: Values };
const baseline: Values = { settings: defaults, offsets: defaultOffsets };
const appendHistory = (past: Values[], entry: Values) => [...past.slice(-49), entry];
const marks: readonly Mark[] = [0, 0.5, 1];
const zero = { x: 0, y: 0 };
const handleNames = ["左上", "顶部", "右上", "左侧", "", "右侧", "左下", "底部", "右下"];

function edge(bounds: Bounds, axis: Axis, mark: Mark) {
  return axis === "x" ? bounds.left + bounds.width * mark : bounds.top + bounds.height * mark;
}

function boundsOf(root: HTMLElement, selector: string) {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) return;
  const box = element.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const origin = root.getBoundingClientRect();
  return { left: box.left - origin.left, top: box.top - origin.top, width: box.width, height: box.height };
}

function alignmentReference(root: HTMLElement, target: ResizeTarget, candidate: ResizeTarget) {
  const source = root.querySelector(target.selector), other = root.querySelector(candidate.selector);
  return source && other && !source.contains(other) ? boundsOf(root, candidate.selector) : undefined;
}

function closestGuide(bounds: Bounds, others: Bounds[], axis: Axis) {
  let distance = 4;
  let guide: number | undefined;
  for (const other of others) {
    for (const mark of marks) {
      for (const otherMark of marks) {
        const position = edge(other, axis, otherMark);
        const difference = Math.abs(edge(bounds, axis, mark) - position);
        if (difference < distance) {
          distance = difference;
          guide = position;
        }
      }
    }
  }
  return guide;
}

function ResizeControls({ preview, target, settings, change, offset, translate, guide, begin, finish }: {
  preview: RefObject<HTMLDivElement | null>; target: ResizeTarget;
  settings: Settings; change: (patch: Partial<Settings>) => void;
  offset: Point; translate: (value: Point) => void; guide: Guides;
  begin: () => void; finish: () => void;
}) {
  const [bounds, setBounds] = useState<Bounds>();
  const [nearby, setNearby] = useState<Guides>({});
  const drag = useRef<{ pointer: number; index: number; origin: Point; values: Settings; anchor: Guides }>();
  const anchorPending = useRef(false);

  useLayoutEffect(() => {
    const root = preview.current;
    if (!root) return;
    const measure = () => {
      const next = boundsOf(root, target.selector);
      setBounds((current) => current?.left === next?.left && current?.top === next?.top &&
        current?.width === next?.width && current?.height === next?.height ? current : next);
      if (!next || !drag.current) return;
      const references = resizeTargets.flatMap((other) => {
        const box = alignmentReference(root, target, other);
        return box ? [box] : [];
      });
      const x = closestGuide(next, references, "x"), y = closestGuide(next, references, "y");
      setNearby((current) => current.x === x && current.y === y ? current : { x, y });
    };

    if (anchorPending.current && drag.current && target.id !== "frame") {
      anchorPending.current = false;
      const next = boundsOf(root, target.selector);
      const { anchor } = drag.current;
      if (next) {
        const x = anchor.x === undefined ? offset.x : offset.x + Math.round(anchor.x - edge(next, "x", 1));
        const y = anchor.y === undefined ? offset.y : offset.y + Math.round(anchor.y - edge(next, "y", 1));
        if (x !== offset.x || y !== offset.y) translate({ x, y });
      }
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    const element = root.querySelector(target.selector);
    if (element && element !== root) observer.observe(element);
    return () => observer.disconnect();
  });

  if (!bounds) return null;
  const lineX = drag.current ? nearby.x : guide.x;
  const lineY = drag.current ? nearby.y : guide.y;
  const resize = (values: Settings, width: Key | undefined, height: Key | undefined, dx: number, dy: number) => {
    const result: Partial<Settings> = {};
    for (const [key, delta] of [[width, dx], [height, dy]] as const) {
      if (!key) continue;
      const { min, max } = parameterLimits.get(key)!;
      result[key] = Math.max(min, Math.min(max, Math.round(values[key] + delta)));
    }
    change(result);
  };

  return <>
    {lineX !== undefined && <span className="machine-template-guide" data-axis="x" style={{ left: lineX }} />}
    {lineY !== undefined && <span className="machine-template-guide" data-axis="y" style={{ top: lineY }} />}
    <div className="machine-template-resize" style={bounds}>
      {marks.flatMap((row, y) => marks.map((column, x) => {
        const index = y * 3 + x;
        if (index === 4) return null;
        const width = column !== 0.5 ? target.width : undefined;
        const height = row !== 0.5 ? target.height : undefined;
        const signX = column === 0 ? -1 : 1, signY = row === 0 ? -1 : 1;
        if (!width && !height) return null;
        const cursor = width && height ? (x === y ? "nwse-resize" : "nesw-resize") : width ? "ew-resize" : "ns-resize";
        return <button key={index} type="button" className="machine-template-handle"
          aria-label={handleNames[index] + "控制点"}
          style={{ left: bounds.width * column, top: bounds.height * row, cursor }}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            begin();
            drag.current = { pointer: event.pointerId, index,
              origin: { x: event.clientX, y: event.clientY }, values: settings,
              anchor: { x: width && column === 0 ? edge(bounds, "x", 1) : undefined,
                y: height && row === 0 ? edge(bounds, "y", 1) : undefined } };
          }}
          onPointerMove={(event) => {
            const active = drag.current;
            if (active?.pointer !== event.pointerId || active.index !== index) return;
            anchorPending.current = true;
            resize(active.values, width, height, signX * (event.clientX - active.origin.x), signY * (event.clientY - active.origin.y));
          }}
          onLostPointerCapture={() => {
            drag.current = undefined;
            anchorPending.current = false;
            setNearby({});
            finish();
          }}
          onKeyDown={(event) => {
            const dx = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
            const dy = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
            if ((!width || !dx) && (!height || !dy)) return;
            event.preventDefault();
            const step = event.shiftKey ? 10 : 1;
            resize(settings, width, height, signX * dx * step, signY * dy * step);
          }} />;
      }))}
    </div>
  </>;
}

function ParameterInput({ id, value, min, max, change }: {
  id: string; value: number; min: number; max: number; change: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  useEffect(() => setDraft(undefined), [value]);
  return <input id={"template-" + id} type="number" min={min} max={max} value={draft ?? value}
    onBlur={() => setDraft(undefined)}
    onChange={(event) => {
      const number = event.currentTarget.valueAsNumber;
      if (Number.isInteger(number) && number >= min && number <= max) {
        setDraft(undefined);
        change(number);
      } else setDraft(event.currentTarget.value);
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
  for (const [width, height] of [
    ["headerButton", "headerButtonHeight"], ["slotIcon", "slotIconHeight"], ["machineArt", "machineArtHeight"],
  ] as const) {
    if (Object.hasOwn(input, width) && !Object.hasOwn(input, height)) result[height] = result[width];
  }
  return result;
}

export function MachineTemplateDialog({ open, close }: { open: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [resizeIndex, setResizeIndex] = useState(0);
  const [referenceIndex, setReferenceIndex] = useState(0);
  const [history, setHistory] = useState<History>({ current: baseline, past: [], future: [] });
  const { settings, offsets } = history.current;
  const [guide, setGuide] = useState<Guides>({});
  const move = useRef<{ pointer: number; origin: Point; offset: Point; index: number; clickIndex: number;
    bounds: Bounds; references: Bounds[]; moving: boolean }>();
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

  const apply = (transform: (current: Values) => Values) => setHistory((history) => {
    const next = transform(history.current);
    if (next === history.current) return history;
    return { ...history, current: next, past: history.start ? history.past : appendHistory(history.past, history.current),
      future: history.start ? history.future : [] };
  });
  const begin = () => setHistory((history) => history.start ? history : { ...history, start: history.current });
  const finish = () => setHistory((history) => {
    const { start, ...rest } = history;
    return start && start !== history.current
      ? { ...rest, past: appendHistory(history.past, start), future: [] }
      : rest;
  });
  const restore = (redo: boolean) => {
    setGuide({});
    setHistory((history) => {
      const entries = redo ? history.future : history.past;
      const next = entries.at(-1);
      if (!next || history.start) return history;
      return redo
        ? { current: next, past: appendHistory(history.past, history.current), future: entries.slice(0, -1) }
        : { current: next, past: entries.slice(0, -1), future: appendHistory(history.future, history.current) };
    });
  };
  const dismiss = () => {
    move.current = undefined;
    finish();
    close();
  };
  const selectTarget = (index: number) => {
    setResizeIndex(index);
    setReferenceIndex(0);
    setGuide({});
  };
  const importFile = async (file: File) => {
    try {
      if (file.size > 32_768) throw new Error("参数文件超过 32 KB");
      const input = JSON.parse(await file.text());
      const parameters = readSettings(input);
      const importedOffsets: Offsets = {};
      for (const { id } of resizeTargets) {
        if (id === "frame" || input.offsets?.[id] === undefined) continue;
        const point = input.offsets[id];
        if (!point || ![point.x, point.y].every((value) => Number.isInteger(value) && Math.abs(value) <= 2000))
          throw new Error("控件位置必须为 −2000 到 2000 之间的整数");
        importedOffsets[id] = { x: point.x, y: point.y };
      }
      apply(() => ({ settings: parameters, offsets: importedOffsets }));
      setGuide({});
      setMessage("已载入参数");
    } catch (error) {
      setMessage(error instanceof SyntaxError ? "JSON 格式错误" : error instanceof Error ? error.message : "无法读取参数文件");
    }
  };
  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...settings, offsets }, null, 2) + "\n"], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "machine-template-defaults.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const target = resizeTargets[glance ? 0 : resizeIndex];
  const offset = offsets[target.id] ?? zero;
  const change = (patch: Partial<Settings>) => {
    setGuide({});
    apply((current) => Object.entries(patch).some(([key, value]) => current.settings[key as Key] !== value)
      ? { ...current, settings: { ...current.settings, ...patch } } : current);
  };
  const position = (id: ResizeTarget["id"], value: Point) => apply((current) => {
    const bounded = { x: Math.max(-2000, Math.min(2000, value.x)), y: Math.max(-2000, Math.min(2000, value.y)) };
    const previous = current.offsets[id] ?? zero;
    return bounded.x === previous.x && bounded.y === previous.y
      ? current : { ...current, offsets: { ...current.offsets, [id]: bounded } };
  });
  const translate = (value: Point) => position(target.id, value);

  const startMove = (event: PointerEvent<HTMLDivElement>) => {
    const root = preview.current;
    if (!root || glance || move.current || event.button !== 0 ||
      (event.target as HTMLElement).closest(".machine-template-handle")) return;
    const candidates = resizeTargets.flatMap((candidate, index) => {
      const element = root.querySelector(candidate.selector);
      const bounds = boundsOf(root, candidate.selector);
      const box = element?.getBoundingClientRect();
      const padding = candidate.id === "divider" ? 3 : 0;
      return element && bounds && box && event.clientX >= box.left && event.clientX <= box.right &&
        event.clientY >= box.top - padding && event.clientY <= box.bottom + padding ? [{ index, bounds }] : [];
    });
    if (!candidates.length) return;
    const deepest = candidates.reduce((best, candidate) => {
      const depth = targetPaths[candidate.index].length, bestDepth = targetPaths[best.index].length;
      if (depth !== bestDepth) return depth > bestDepth ? candidate : best;
      return candidate.bounds.width * candidate.bounds.height < best.bounds.width * best.bounds.height ? candidate : best;
    });
    const path = targetPaths[deepest.index];
    const selectedDepth = path.indexOf(resizeIndex);
    const clickIndex = path[Math.min(path.length - 1, Math.max(1, selectedDepth + 1))];
    const movingIndex = selectedDepth > 0 ? resizeIndex : clickIndex;
    const movingTarget = resizeTargets[movingIndex];
    const movingBounds = boundsOf(root, movingTarget.selector);
    if (!movingBounds) return;
    const references = resizeTargets.flatMap((other) => {
      const box = alignmentReference(root, movingTarget, other);
      return box ? [box] : [];
    });
    event.currentTarget.setPointerCapture(event.pointerId);
    move.current = { pointer: event.pointerId, origin: { x: event.clientX, y: event.clientY },
      offset: offsets[movingTarget.id] ?? zero, index: movingIndex, clickIndex,
      bounds: movingBounds, references, moving: false };
  };

  const updateMove = (event: PointerEvent<HTMLDivElement>) => {
    const active = move.current;
    if (active?.pointer !== event.pointerId || !active.index) return;
    const dx = Math.round(event.clientX - active.origin.x), dy = Math.round(event.clientY - active.origin.y);
    const x = Math.max(-2000 - active.offset.x, Math.min(2000 - active.offset.x, dx));
    const y = Math.max(-2000 - active.offset.y, Math.min(2000 - active.offset.y, dy));
    if (!active.moving) {
      if (Math.hypot(x, y) < 4) return;
      active.moving = true;
      begin();
      selectTarget(active.index);
    }
    const id = resizeTargets[active.index].id;
    position(id, { x: active.offset.x + x, y: active.offset.y + y });
    const moved = { ...active.bounds, left: active.bounds.left + x, top: active.bounds.top + y };
    setGuide({ x: closestGuide(moved, active.references, "x"), y: closestGuide(moved, active.references, "y") });
  };

  const endMove = (event: PointerEvent<HTMLDivElement>) => {
    const active = move.current;
    if (active?.pointer !== event.pointerId) return;
    move.current = undefined;
    if (active.moving) {
      finish();
      setGuide({});
    } else if (event.type === "pointerup") {
      selectTarget(active.clickIndex);
    }
  };
  const align = (axis: Axis, mark: Mark) => {
    const root = preview.current;
    if (!root || target.id === "frame") return;
    const selected = boundsOf(root, target.selector);
    const reference = alignmentReference(root, target, resizeTargets[referenceIndex]);
    if (!selected || !reference) {
      setMessage("当前场景中无法对齐所选的两个控件");
      return;
    }
    const position = edge(reference, axis, mark);
    translate({ ...offset, [axis]: offset[axis] + Math.round(position - edge(selected, axis, mark)) });
    setGuide({ [axis]: position });
    setMessage("");
  };
  const style = Object.fromEntries([
    ...Object.entries(settings).map(([key, value]) =>
      ["--machine-template-" + key, value + (key === "glanceArt" ? "%" : "px")]),
    ...resizeTargets.flatMap(({ id }) => {
      const value = offsets[id];
      return value ? [["--machine-template-position-" + id, value.x + "px " + value.y + "px"]] : [];
    }),
  ]) as CSSProperties;

  return createPortal(
    <dialog ref={dialog} className="machine-template-dialog" role="dialog" aria-labelledby="machine-template-title"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (!event.ctrlKey || event.altKey || event.isComposing) return;
        const key = event.key.toLowerCase();
        if (key !== "z" && key !== "y") return;
        event.preventDefault();
        restore(key === "y" || event.shiftKey);
      }}
      onKeyUp={(event) => event.stopPropagation()}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}>
      <style>{controlPositions}</style>
      <header>
        <strong id="machine-template-title">普通机器模板调试</strong>
        <button type="button" aria-label="关闭" onClick={dismiss}>×</button>
      </header>
      <div className="machine-template-layout">
        <div className="machine-template-controls">
          <div className="machine-template-actions">
            <button type="button" disabled={!history.past.length || !!history.start} onClick={() => restore(false)}>撤销</button>
            <button type="button" disabled={!history.future.length || !!history.start} onClick={() => restore(true)}>重做</button>
            <button type="button" onClick={() => { apply(() => baseline); setGuide({}); setMessage("已恢复默认值"); }}>恢复默认值</button>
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
                  change={(value) => change({ [key]: value })} /></td>
              </tr>)}
            </tbody>)}
            {target.id !== "frame" && <tbody>
              <tr><th colSpan={2} scope="rowgroup">当前控件位置</th></tr>
              {(["x", "y"] as const).map((axis) => <tr key={axis}>
                <th scope="row"><label htmlFor={"template-offset-" + axis}>{axis === "x" ? "横向偏移" : "纵向偏移"}</label></th>
                <td><ParameterInput key={target.id + axis} id={"offset-" + axis} min={-2000} max={2000} value={offset[axis]}
                  change={(value) => { translate({ ...offset, [axis]: value }); setGuide({}); }} /></td>
              </tr>)}
            </tbody>}
          </table>
        </div>
        <section className="machine-template-example" aria-label="机器实时预览">
          <div className="machine-template-actions">
            <label>示例状态 <select value={scenario} onChange={(event) => { setScenario(event.currentTarget.value as Scenario); setGuide({}); }}>
              {scenarios.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
            </select></label>
            <label><input type="checkbox" checked={selected} onChange={(event) => setSelected(event.currentTarget.checked)} />选中</label>
            <label>拖拽调整 <select value={glance ? 0 : resizeIndex} disabled={glance}
              onChange={(event) => selectTarget(Number(event.currentTarget.value))}>
              {targetOptions.map((option) => <option value={option.index} key={option.id}>{optionLabel(option)}</option>)}
            </select></label>
            <label><input type="checkbox" checked={glance} onChange={(event) => { setGlance(event.currentTarget.checked); setGuide({}); }} />缩略图</label>
          </div>
          {target.id !== "frame" && <div className="machine-template-actions">
            <label>对齐到 <select value={referenceIndex} onChange={(event) => {
              setReferenceIndex(Number(event.currentTarget.value)); setGuide({});
            }}>
              {targetOptions.map((option) => option.id !== target.id &&
                <option value={option.index} key={option.id}>{optionLabel(option)}</option>)}
            </select></label>
            <div className="machine-template-align" role="group" aria-label="水平对齐">
              {["左", "水平居中", "右"].map((label, index) =>
                <button key={label} type="button" onClick={() => align("x", marks[index])}>{label}</button>)}
            </div>
            <div className="machine-template-align" role="group" aria-label="垂直对齐">
              {["上", "垂直居中", "下"].map((label, index) =>
                <button key={label} type="button" onClick={() => align("y", marks[index])}>{label}</button>)}
            </div>
          </div>}
          <div className="machine-template-stage" data-template-glance={glance || undefined} style={style}
            onPointerDown={startMove} onPointerMove={updateMove} onPointerUp={endMove}
            onPointerCancel={endMove} onLostPointerCapture={endMove}>
            <div className="machine-template-card" ref={preview}>
              <div inert><ReactFlowProvider>
                <MachineCard id="debug-template-preview" type="machine" data={previewData(scenario, display)} selected={selected}
                  dragging={false} zIndex={0} selectable={false} deletable={false} draggable={false}
                  isConnectable={false} positionAbsoluteX={0} positionAbsoluteY={0} />
              </ReactFlowProvider></div>
              <ResizeControls key={target.id} preview={preview} target={target}
                settings={settings} change={change} offset={offset} translate={translate} guide={guide}
                begin={begin} finish={finish} />
            </div>
          </div>
        </section>
      </div>
      <MachineTemplateCode key={target.id} target={target.id} label={target.label} empty={scenario === "empty"} />
    </dialog>, document.body,
  );
}
