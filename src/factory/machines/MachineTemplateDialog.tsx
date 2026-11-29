import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical,
  AlignStartHorizontal, AlignStartVertical, ChevronDown, ChevronRight, Code2, Download, Hand, Layers, Magnet,
  MousePointer2, Redo2, RotateCcw, Scan, Search, SlidersHorizontal, Undo2, Upload, X, ZoomIn, ZoomOut,
  type LucideIcon,
} from "lucide-react";
import { ReactFlowProvider } from "@xyflow/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from "react";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import type { Recipe, ResourceAmount } from "../../recipes/types";
import { defaultEnergy } from "../energy/model";
import { MachineTemplateViewport } from "./MachineTemplateViewport";
import { MachineTemplateLayoutCode } from "./MachineTemplateLayoutCode";
import { appearanceCss, appearanceFields, readAppearance, type AppearanceMap } from "./template-appearance";
import { MachineCard, type MachineNode } from "./MachineCard";
import { createMachineRecipe, machineOutputCapacity, machineSlotKey } from "./machine-recipes";
import templateDefaults from "./machine-template-defaults.json";
import "./machine-template.css";

const { offsets: defaultOffsets, appearance: defaultAppearance, ...defaults } = templateDefaults;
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
const layerChildren = new Map<string, typeof targetOptions>();
for (const option of targetOptions) {
  const parent = option.parent ?? "";
  const children = layerChildren.get(parent) ?? [];
  children.push(option);
  layerChildren.set(parent, children);
}

const extraLayoutKeys: Partial<Record<string, readonly Key[]>> = {
  frame: ["cardPadding", "borderWidth", "selectionWidth", "columnGap"],
  header: ["headerGap"],
  title: ["titleSize"],
  count: ["machineCount"],
  center: ["statusGap"],
};
const textLayers = new Set(["title", "count", "status", "work-power", "progress-text", "power-name",
  "power-number", "energy-tier", "energy-amount", "energy-bolt", "energy-voltage", "energy-current", "energy-capacity"]);
const surfaceLayers = new Set(["frame", "header", "input", "center", "output", "divider", "progress", "progress-fill", "energy"]);
const optionLabel = ({ label, path }: typeof targetOptions[number]) =>
  path.length > 1 ? "\u3000".repeat(path.length - 2) + "└ " + label : label;
function LayerList({ parent, expanded, current, select, toggle, visible }: {
  parent: string; expanded: ReadonlySet<string>; current: number; select: (index: number) => void; toggle: (id: string) => void; visible?: ReadonlySet<string>;
}) {
  return <ul>{layerChildren.get(parent)?.filter(({ id }) => !visible || visible.has(id)).map((layer) => {
    const hasChildren = layerChildren.get(layer.id)?.some(({ id }) => !visible || visible.has(id));
    const open = !!visible || expanded.has(layer.id);
    const Disclosure = open ? ChevronDown : ChevronRight;
    return <li key={layer.id}>
      <div className="machine-template-layer-row">
        {hasChildren ? <button type="button" className="machine-template-layer-toggle"
          aria-label={(open ? "折叠" : "展开") + layer.label} aria-expanded={open}
          disabled={!!visible} onClick={() => toggle(layer.id)}><Disclosure size={13} aria-hidden /></button> : <span />}
        <button type="button" className="machine-template-layer-select" aria-current={current === layer.index}
          title={layer.label + " · " + layer.id}
          onClick={() => select(layer.index)}>{layer.label} <code>{layer.id}</code></button>
      </div>
      {hasChildren && open && <LayerList parent={layer.id} expanded={expanded} current={current} select={select} toggle={toggle} visible={visible} />}
    </li>;
  })}</ul>;
}

function ToolButton({ icon: Icon, label, action, disabled, pressed, shortcut }: {
  icon: LucideIcon; label: string; action: () => void; disabled?: boolean; pressed?: boolean; shortcut?: string;
}) {
  return <button className="machine-template-tool" type="button" aria-label={label}
    title={shortcut ? label + "（" + shortcut + "）" : label} disabled={disabled} aria-pressed={pressed} onClick={action}>
    <Icon size={16} strokeWidth={1.65} aria-hidden />
  </button>;
}

function PanelTitle({ label, collapsed, toggle, icon: Icon }: {
  label: string; collapsed: boolean; toggle: () => void; icon: LucideIcon;
}) {
  const Disclosure = collapsed ? ChevronRight : ChevronDown;
  return <button className="machine-template-panel-title" type="button" aria-expanded={!collapsed} onClick={toggle}>
    <Icon size={15} aria-hidden /><span>{label}</span><Disclosure size={13} aria-hidden />
  </button>;
}

function PanelDivider({ axis, label, disabled, size, resize, reverse = false }: {
  axis: "x" | "y"; label: string; disabled: boolean; reverse?: boolean; size: () => number; resize: (value: number) => void;
}) {
  const drag = useRef<{ pointer: number; origin: number; size: number }>();
  return <div role="separator" tabIndex={disabled ? -1 : 0} aria-label={"调整" + label} aria-disabled={disabled}
    aria-orientation={axis === "x" ? "vertical" : "horizontal"} className="machine-template-divider" data-axis={axis}
    onPointerDown={(event) => {
      if (disabled || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { pointer: event.pointerId, origin: axis === "x" ? event.clientX : event.clientY, size: size() };
    }}
    onPointerMove={(event) => {
      if (drag.current?.pointer !== event.pointerId) return;
      const delta = (axis === "x" ? event.clientX : event.clientY) - drag.current.origin;
      resize(drag.current.size + (reverse ? -delta : delta));
    }}
    onLostPointerCapture={() => { drag.current = undefined; }}
    onKeyDown={(event) => {
      const key = event.key;
      const delta = axis === "x" ? (key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0)
        : (key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0);
      if (!delta || disabled) return;
      event.preventDefault();
      resize(size() + (reverse ? -delta : delta) * (event.shiftKey ? 20 : 8));
    }} />;
}

const controlPositions = resizeTargets.filter(({ id }) => id !== "frame").map(({ selector, id }) =>
  targetSelector(selector) + " { translate: var(--machine-template-position-" + id + ", none); }",
).join("\n");
type Bounds = { left: number; top: number; width: number; height: number };
type Point = { x: number; y: number };
type Offsets = Partial<Record<ResizeTarget["id"], Point>>;
type Axis = keyof Point;
type Mark = 0 | 0.5 | 1;
type Guides = Partial<Point>;
type Values = { settings: Settings; offsets: Offsets; appearance: AppearanceMap };
type CodeMode = "layout" | "css" | "source";
type History = { current: Values; past: Values[]; future: Values[]; start?: Values };
const baseline: Values = { settings: defaults, offsets: defaultOffsets, appearance: defaultAppearance };
const defaultScale = 1;
const defaultViewZoom = 1.5;
const zoomPercent = { min: 35, max: 400 };
const limitZoom = (scale: number) => Math.max(zoomPercent.min / 100, Math.min(zoomPercent.max / 100, scale));
const horizontalAlignment = [
  { icon: AlignStartVertical, label: "左对齐" }, { icon: AlignCenterVertical, label: "水平居中" },
  { icon: AlignEndVertical, label: "右对齐" },
];
const verticalAlignment = [
  { icon: AlignStartHorizontal, label: "顶端对齐" }, { icon: AlignCenterHorizontal, label: "垂直居中" },
  { icon: AlignEndHorizontal, label: "底部对齐" },
];
const previewScale = (element: HTMLElement) => parseFloat(getComputedStyle(element).zoom) || defaultScale;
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
  const scale = previewScale(root);
  return { left: (box.left - origin.left) / scale, top: (box.top - origin.top) / scale,
    width: box.width / scale, height: box.height / scale };
}

function alignmentReference(root: HTMLElement, target: ResizeTarget, candidate: ResizeTarget) {
  const source = root.querySelector(target.selector), other = root.querySelector(candidate.selector);
  return source && other && !source.contains(other) ? boundsOf(root, candidate.selector) : undefined;
}

function nearestAlignment(bounds: Bounds, others: Bounds[], axis: Axis, tolerance = 4) {
  let distance = tolerance;
  let guide: { position: number; delta: number } | undefined;
  for (const other of others) {
    for (const mark of marks) {
      for (const otherMark of marks) {
        const position = edge(other, axis, otherMark);
        const delta = position - edge(bounds, axis, mark);
        if (Math.abs(delta) < distance) {
          distance = Math.abs(delta);
          guide = { position, delta };
        }
      }
    }
  }
  return guide;
}

function proportionalSize(width: number, height: number, factor: number, horizontal: { min: number; max: number },
  vertical: { min: number; max: number }) {
  const low = Math.max(horizontal.min / width, vertical.min / height);
  const high = Math.min(horizontal.max / width, vertical.max / height);
  const scale = Math.max(low, Math.min(high, factor));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function colorValue(css: string) {
  if (css === "transparent") return css;
  const rgb = /^rgba?\(([^)]+)\)$/.exec(css);
  if (!rgb) return css;
  const [r, g, b, alpha] = rgb[1].split(",").map(Number);
  if (alpha === 0) return "transparent";
  if (alpha !== undefined && alpha < 1) return css;
  return "#" + [r, g, b].map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("");
}

function ResizeControls({ preview, target, settings, change, offset, translate, guide, begin, finish, locked }: {
  preview: RefObject<HTMLDivElement | null>; target: ResizeTarget;
  settings: Settings; change: (patch: Partial<Settings>) => void;
  offset: Point; translate: (value: Point) => void; guide: Guides;
  begin: () => void; finish: () => void; locked: boolean;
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
      const x = nearestAlignment(next, references, "x")?.position, y = nearestAlignment(next, references, "y")?.position;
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
    if (locked && target.width && target.height) {
      const x = target.width, y = target.height;
      const w = values[x], h = values[y];
      const widthDelta = width ? dx / w : 0, heightDelta = height ? dy / h : 0;
      const factor = 1 + (Math.abs(widthDelta) >= Math.abs(heightDelta) ? widthDelta : heightDelta);
      const next = proportionalSize(w, h, factor, parameterLimits.get(x)!, parameterLimits.get(y)!);
      change({ [x]: next.width, [y]: next.height });
      return;
    }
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
            const scale = preview.current ? previewScale(preview.current) : defaultScale;
            resize(active.values, width, height, signX * (event.clientX - active.origin.x) / scale,
              signY * (event.clientY - active.origin.y) / scale);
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

function AppearanceNumber({ id, value, min, max, change }: {
  id: string; value?: number; min: number; max: number; change: (value?: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  useEffect(() => setDraft(undefined), [value]);
  return <input id={id} type="number" min={min} max={max} value={draft ?? value ?? ""} placeholder="默认"
    onBlur={() => setDraft(undefined)} onChange={(event) => {
      const { value: text, valueAsNumber: next } = event.currentTarget;
      if (!text) { setDraft(""); change(); }
      else if (Number.isInteger(next) && next >= min && next <= max) { setDraft(undefined); change(next); }
      else setDraft(text);
    }} />;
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

function decodeValues(input: unknown): Values {
  const settings = readSettings(input);
  const data = input as { offsets?: Record<string, Point>; appearance?: unknown };
  const offsets: Offsets = {};
  for (const { id } of resizeTargets) {
    if (id === "frame" || data.offsets?.[id] === undefined) continue;
    const point = data.offsets[id];
    if (!point || ![point.x, point.y].every((value) => Number.isInteger(value) && Math.abs(value) <= 2000))
      throw new Error(id + " 的控件位置必须为 −2000 到 2000 之间的整数");
    offsets[id] = { x: point.x, y: point.y };
  }
  const appearance = readAppearance(data.appearance, new Set(targetIndices.keys()));
  for (const { id, width, height } of resizeTargets) {
    if (width && appearance[id]?.width !== undefined || height && appearance[id]?.height !== undefined)
      throw new Error(id + " 的宽高使用现有布局参数 " + [width, height].filter(Boolean).join("、"));
  }
  return { settings, offsets, appearance };
}

function targetSelector(selector: string) {
  return ".machine-template-card " + (selector.includes(",") ? ":is(" + selector + ")" : selector);
}

function layoutCss({ settings, offsets, appearance }: Values) {
  const variables = Object.entries(settings).map(([key, value]) =>
    "  --machine-template-" + key + ": " + value + (key === "glanceArt" ? "%" : "px") + ";");
  const rules = targetOptions.map(({ id, selector }) => {
    const point = offsets[id];
    const style = appearanceCss(appearance[id] ?? {});
    const lines = style ? style.split(";").map((line) => "  " + line + ";") : [];
    if (point) lines.unshift("  translate: " + point.x + "px " + point.y + "px;");
    return ["/* " + id + " */", targetSelector(selector) + " {", ...lines, "}"].join("\n");
  });
  return [".machine-template-card {", ...variables, "}", "", ...rules].join("\n");
}

function decodeCss(code: string): Values {
  const input: Record<string, unknown> = {};
  const offsets: Offsets = {};
  const appearance: AppearanceMap = {};
  const selectors = new Map<string, string>();
  for (const { id, selector } of resizeTargets) {
    selectors.set(targetSelector(selector), id);
    if (selector.includes(","))
      selectors.set(selector.split(", ").map((part) => ".machine-template-card " + part).join(", "), id);
  }
  const source = code.replace(/\/\*[\s\S]*?\*\//g, "");
  if (!source.trimEnd().endsWith("}")) throw new Error("CSS 缺少右花括号");
  for (const block of source.split("}")) {
    if (!block.trim()) continue;
    const [selector, body, extra] = block.split("{");
    const name = selector.trim().replace(/\s+/g, " ");
    const id = selectors.get(name);
    if (body === undefined || extra !== undefined || (id === undefined && name !== ".machine-template-card"))
      throw new Error("未知的控件选择器或缺少花括号");
    for (const declaration of body.split(";")) {
      if (!declaration.trim()) continue;
      const [key, raw, extraValue] = declaration.trim().split(":");
      if (!raw?.trim() || extraValue !== undefined) throw new Error("CSS 声明格式有误");
      const property = key.trim();
      const value = raw.replace(/\s*!important\s*$/, "").trim();
      if (id === undefined) {
        const setting = property.replace(/^--machine-template-/, "");
        const unit = setting === "glanceArt" ? "%" : "px";
        if (!property.startsWith("--machine-template-") || !Object.hasOwn(defaults, setting) ||
          !value.endsWith(unit) || !value.slice(0, -unit.length).trim()) throw new Error("无效布局变量 " + property);
        input[setting] = Number(value.slice(0, -unit.length));
      } else if (property === "translate") {
        const match = /^(-?\d+)px\s+(-?\d+)px$/.exec(value);
        if (!match || id === "frame") throw new Error("translate 需要横向和纵向的像素值");
        offsets[id] = { x: Number(match[1]), y: Number(match[2]) };
      } else if (property === "border-style" && value === "solid" || property === "box-sizing" && value === "border-box") {
        continue;
      } else {
        const field = appearanceFields.find(({ css, kind }) => css === property &&
          (property !== "border-radius" || (kind === "shape") === (value === "50%" || value === "0")));
        if (!field) throw new Error("不支持的样式属性 " + property);
        const parsed = field.kind === "shape" ? value === "50%" ? "round" : "square" :
          field.kind === "number" ? Number(field.key === "fontWeight" ? value : value.endsWith("px") ? value.slice(0, -2) : NaN) : value;
        (appearance[id] ??= {})[field.key] = parsed;
      }
    }
  }
  return decodeValues({ ...input, offsets, appearance });
}

export function MachineTemplateEditor() {
  const stage = useRef<HTMLDivElement>(null);
  const layersPanel = useRef<HTMLElement>(null);
  const propertiesPanel = useRef<HTMLDivElement>(null);
  const codePanel = useRef<HTMLDivElement>(null);
  const centerPanel = useRef<HTMLDivElement>(null);
  const [layersWidth, setLayersWidth] = useState(245);
  const [propertyWidth, setPropertyWidth] = useState(305);
  const [codeHeight, setCodeHeight] = useState(255);
  const [aspectLock, setAspectLock] = useState(false);
  const [collapsed, setCollapsed] = useState({ layers: false, properties: false, code: false });
  const togglePanel = (key: keyof typeof collapsed) =>
    setCollapsed((current) => ({ ...current, [key]: !current[key] }));
  const [zoom, setZoom] = useState(defaultViewZoom);
  const [camera, setCamera] = useState(zero);
  const [tool, setTool] = useState<"select" | "pan">("select");
  const [spacePan, setSpacePan] = useState(false);
  const [snap, setSnap] = useState(true);
  const [panning, setPanning] = useState(false);
  const panGesture = useRef<{ pointer: number; origin: Point; camera: Point }>();
  const [layerQuery, setLayerQuery] = useState("");
  const query = layerQuery.trim().toLowerCase();
  const visibleLayers = query ? new Set(targetOptions.filter(({ id, label }) =>
    (label + " " + id).toLowerCase().includes(query)).flatMap(({ path }) => path.map((index) => resizeTargets[index].id))) : undefined;
  const [codeMode, setCodeMode] = useState<CodeMode>("css");
  const [codeDraft, setCodeDraft] = useState<string>();
  const [codeError, setCodeError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<{ id: string; props: AppearanceMap[string] }>();
  const [resizeIndex, setResizeIndex] = useState(0);
  const [hasSelection, setHasSelection] = useState(true);
  const blankClick = useRef<{ pointer: number; origin: Point }>();
  const [expanded, setExpanded] = useState(() => new Set(layerChildren.keys()));
  const [codeJump, setCodeJump] = useState(0);
  const [referenceIndex, setReferenceIndex] = useState(0);
  const [history, setHistory] = useState<History>({ current: baseline, past: [], future: [] });
  const { settings, offsets, appearance } = history.current;
  const [guide, setGuide] = useState<Guides>({});
  const move = useRef<{ pointer: number; origin: Point; offset: Point; index: number; clickIndex: number;
    bounds: Bounds; references: Bounds[]; moving: boolean }>();
  const [scenario, setScenario] = useState<Scenario>("waiting");
  const [selected, setSelected] = useState(false);
  const [glance, setGlance] = useState(false);
  const [message, updateMessage] = useState<{ id: number; text: string }>();
  const messageId = useRef(0);
  const setMessage = (text: string) => updateMessage(text ? { id: ++messageId.current, text } : undefined);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => updateMessage(undefined), 3400);
    return () => window.clearTimeout(timer);
  }, [message]);
  const display = useStackDisplay(sampleStacks);
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (move.current || panGesture.current || !event.deltaY) return;
      const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
      setZoom((current) => limitZoom(current * factor));
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);
  useEffect(() => {
    const release = () => setSpacePan(false);
    window.addEventListener("blur", release);
    return () => window.removeEventListener("blur", release);
  }, []);
  useLayoutEffect(() => {
    const panel = layersPanel.current?.querySelector<HTMLElement>(".machine-template-panel-body");
    const row = panel?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!panel || !row) return;
    const viewport = panel.getBoundingClientRect(), item = row.getBoundingClientRect();
    if (item.top < viewport.top) panel.scrollTop += item.top - viewport.top;
    else if (item.bottom > viewport.bottom) panel.scrollTop += item.bottom - viewport.bottom;
  }, [resizeIndex, codeJump, collapsed.layers]);
  const setView = (scale: number) => {
    setZoom(limitZoom(scale));
    setCamera(zero);
    stage.current?.scrollTo(0, 0);
  };
  const resetView = () => setView(defaultViewZoom);
  const fitView = () => {
    const area = stage.current, card = preview.current;
    if (!area || !card) return;
    const bounds = card.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const scale = Math.min(Math.max(1, area.clientWidth - 48) / bounds.width,
      Math.max(1, area.clientHeight - 48) / bounds.height) * zoom;
    setView(scale);
  };
  const zoomBy = (factor: number) => setZoom((current) => limitZoom(current * factor));
  const clearCodeDraft = () => { setCodeDraft(undefined); setCodeError(undefined); };
  const apply = (transform: (current: Values) => Values, fromCode = false) => {
    if (!fromCode) clearCodeDraft();
    setHistory((history) => {
      const next = transform(history.current);
      if (next === history.current) return history;
      return { ...history, current: next, past: history.start ? history.past : appendHistory(history.past, history.current),
        future: history.start ? history.future : [] };
    });
  };
  const begin = () => setHistory((history) => history.start ? history : { ...history, start: history.current });
  const finish = () => setHistory((history) => {
    const { start, ...rest } = history;
    return start && start !== history.current
      ? { ...rest, past: appendHistory(history.past, start), future: [] }
      : rest;
  });
  const restore = (redo: boolean) => {
    clearCodeDraft();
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
  const selectTarget = (index: number) => {
    setCodeJump((current) => current + 1);
    setHasSelection(true);
    setResizeIndex(index);
    setExpanded((current) => new Set([...current, ...targetPaths[index].slice(0, -1).map((ancestor) => resizeTargets[ancestor].id)]));
    setReferenceIndex(0);
    setGuide({});
  };
  const importFile = async (file: File) => {
    try {
      if (file.size > 32_768) throw new Error("参数文件超过 32 KB");
      const values = decodeValues(JSON.parse(await file.text()));
      apply(() => values);
      setGuide({});
      setMessage("已载入参数");
    } catch (error) {
      setMessage(error instanceof SyntaxError ? "JSON 格式错误" : error instanceof Error ? error.message : "无法读取参数文件");
    }
  };
  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...settings, offsets, appearance }, null, 2) + "\n"], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "machine-template-defaults.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const target = resizeTargets[glance ? 0 : resizeIndex];
  const isSlot = target.id === "slot" || target.id.startsWith("slot-");
  const isName = target.id.startsWith("name-");
  const isAmount = target.id.startsWith("amount-");
  const isText = textLayers.has(target.id) || isName || isAmount;
  const isArt = target.id === "art" || target.id === "icon" || target.id.startsWith("icon-");
  const isIcon = isArt || ["menu-glyph", "gear-glyph", "power-bolt", "energy-bolt"].includes(target.id);
  const lockRatio = isIcon && aspectLock;
  const computed = measured?.id === target.id ? measured.props : undefined;
  useLayoutEffect(() => {
    const root = preview.current;
    const element = root?.querySelector<HTMLElement>(target.selector);
    const measure = () => {
      if (!element?.isConnected || !element.getClientRects().length) {
        setMeasured(undefined);
        return;
      }
      const css = getComputedStyle(element);
      const props: AppearanceMap[string] = {};
      for (const field of appearanceFields) {
        const value = css.getPropertyValue(field.css).trim();
        if (field.kind === "number") {
          const number = parseFloat(value);
          if (Number.isFinite(number)) props[field.key] = field.key === "padding" && value.includes(" ")
            ? value : Math.round(number);
        } else if (field.kind === "color") {
          props[field.key] = colorValue(value);
        } else if (value === "50%") {
          props.round = "round";
        } else if (parseFloat(value) === 0) {
          props.round = "square";
        }
      }
      setMeasured((current) => current?.id === target.id && JSON.stringify(current.props) === JSON.stringify(props)
        ? current : { id: target.id, props });
    };
    measure();
    if (!element) return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  });
  const layoutKeys = [target.width, target.height, ...(extraLayoutKeys[target.id] ?? []),
    ...(isSlot || target.id === "power-row" ? ["slotGap"] as const : []),
    ...(isName ? ["slotName"] as const : []), ...(isAmount ? ["slotCount"] as const : []),
    ...(glance ? ["glanceArt", "glanceName", "glanceCount"] as const : [])];
  const editableAppearance = appearanceFields.filter(({ key }) => {
    if (key === "width" && target.width || key === "height" && target.height) return false;
    if (appearance[target.id]?.[key] !== undefined) return true;
    if (key === "fontSize" && layoutKeys.some((name) =>
      name === "titleSize" || name === "machineCount" || name === "slotName" || name === "slotCount")) return false;
    if (isText) return key === "color" || key === "fontSize" || key === "fontWeight";
    if (isArt && (key === "color" || key === "fontSize" || key === "fontWeight")) return false;
    if (surfaceLayers.has(target.id) && (key === "fontSize" || key === "fontWeight")) return false;
    return true;
  });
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
  const changeDimension = (key: Key, value: number) => {
    const { width, height } = target;
    if (lockRatio && width && height && (key === width || key === height)) {
      const next = proportionalSize(settings[width], settings[height], value / settings[key],
        parameterLimits.get(width)!, parameterLimits.get(height)!);
      change({ [width]: next.width, [height]: next.height });
    } else change({ [key]: value });
  };

  const startPan = (event: PointerEvent<HTMLDivElement>) => {
    if (move.current || panGesture.current || !(event.button === 1 || event.button === 0 && (tool === "pan" || spacePan))) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    panGesture.current = { pointer: event.pointerId, origin: { x: event.clientX, y: event.clientY },
      camera: { x: camera.x - event.currentTarget.scrollLeft, y: camera.y - event.currentTarget.scrollTop } };
    event.currentTarget.scrollTo(0, 0);
    setCamera(panGesture.current.camera);
    setPanning(true);
  };
  const startMove = (event: PointerEvent<HTMLDivElement>) => {
    const root = preview.current;
    if (!root || move.current || event.button !== 0 ||
      (event.target as HTMLElement).closest(".machine-template-handle")) return;
    blankClick.current = undefined;
    const candidates = (glance ? resizeTargets.slice(0, 1) : resizeTargets).flatMap((candidate, index) => {
      const element = root.querySelector(candidate.selector);
      const bounds = boundsOf(root, candidate.selector);
      const box = element?.getBoundingClientRect();
      const padding = candidate.id === "divider" ? 3 : 0;
      return element && bounds && box && event.clientX >= box.left && event.clientX <= box.right &&
        event.clientY >= box.top - padding && event.clientY <= box.bottom + padding ? [{ index, bounds }] : [];
    });
    if (!candidates.length) {
      blankClick.current = { pointer: event.pointerId, origin: { x: event.clientX, y: event.clientY } };
      return;
    }
    const deepest = candidates.reduce((best, candidate) => {
      const depth = targetPaths[candidate.index].length, bestDepth = targetPaths[best.index].length;
      if (depth !== bestDepth) return depth > bestDepth ? candidate : best;
      return candidate.bounds.width * candidate.bounds.height < best.bounds.width * best.bounds.height ? candidate : best;
    });
    const path = targetPaths[deepest.index];
    const selectedDepth = hasSelection ? path.indexOf(resizeIndex) : -1;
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
    const pan = panGesture.current;
    if (pan?.pointer === event.pointerId) {
      setCamera({ x: pan.camera.x + event.clientX - pan.origin.x, y: pan.camera.y + event.clientY - pan.origin.y });
      return;
    }
    const active = move.current;
    if (active?.pointer !== event.pointerId || !active.index) return;
    const scale = preview.current ? previewScale(preview.current) : defaultScale;
    const dx = Math.round((event.clientX - active.origin.x) / scale), dy = Math.round((event.clientY - active.origin.y) / scale);
    const x = Math.max(-2000 - active.offset.x, Math.min(2000 - active.offset.x, dx));
    const y = Math.max(-2000 - active.offset.y, Math.min(2000 - active.offset.y, dy));
    if (!active.moving) {
      if (Math.hypot(x, y) < 4) return;
      active.moving = true;
      begin();
      selectTarget(active.index);
    }
    const id = resizeTargets[active.index].id;
    const moved = { ...active.bounds, left: active.bounds.left + x, top: active.bounds.top + y };
    const guides = { x: nearestAlignment(moved, active.references, "x", 5 / scale),
      y: nearestAlignment(moved, active.references, "y", 5 / scale) };
    const snapping = snap && !event.altKey;
    position(id, {
      x: Math.round(active.offset.x + x + (snapping ? guides.x?.delta ?? 0 : 0)),
      y: Math.round(active.offset.y + y + (snapping ? guides.y?.delta ?? 0 : 0)),
    });
    setGuide({ x: guides.x?.position, y: guides.y?.position });
  };

  const endMove = (event: PointerEvent<HTMLDivElement>) => {
    const blank = blankClick.current;
    if (blank?.pointer === event.pointerId) {
      blankClick.current = undefined;
      if (event.type === "pointerup" && Math.hypot(event.clientX - blank.origin.x, event.clientY - blank.origin.y) < 5) {
        setHasSelection(false);
        setSelected(false);
        setGuide({});
      }
    }
    if (panGesture.current?.pointer === event.pointerId) {
      panGesture.current = undefined;
      setPanning(false);
      return;
    }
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

  const appearanceRules = resizeTargets.flatMap(({ id, selector }) => {
    const override = appearance[id];
    if (!override) return [];
    const css = appearanceCss(override);
    return [targetSelector(selector) + "{" + css + "}"];
  }).join("\n");
  const writeAppearance = (key: keyof AppearanceMap[string], value?: string | number) => apply((current) => {
    const map = { ...current.appearance };
    const next = { ...map[target.id] };
    if (value === undefined) delete next[key];
    else next[key] = value;
    if (lockRatio && typeof value === "number" && (key === "width" || key === "height") &&
      typeof computed?.width === "number" && computed.width > 0 && typeof computed.height === "number" && computed.height > 0) {
      const limits = { min: 1, max: 1000 };
      const size = proportionalSize(computed.width, computed.height,
        value / (key === "width" ? computed.width : computed.height), limits, limits);
      next.width = size.width;
      next.height = size.height;
    }
    if (Object.keys(next).length) map[target.id] = next;
    else delete map[target.id];
    return { ...current, appearance: map };
  });
  const layoutCode = JSON.stringify({ ...settings, offsets,
    appearance: Object.fromEntries(targetOptions.map(({ id }) => [id, appearance[id] ?? {}])) }, null, 2);
  const updateCode = (source: string) => {
    setCodeDraft(source);
    try {
      const values = codeMode === "css" ? decodeCss(source) : decodeValues(JSON.parse(source));
      apply((current) => JSON.stringify(current) === JSON.stringify(values) ? current : values, true);
      setCodeError(undefined);
    } catch (error) {
      setCodeError(error instanceof SyntaxError ? "JSON 语法有误" : error instanceof Error ? error.message : "读取失败");
    }
  };

  return (
    <main className="machine-template-dialog" aria-labelledby="machine-template-title"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.altKey || event.nativeEvent.isComposing) return;
        const key = event.key.toLowerCase();
        if (event.ctrlKey || event.metaKey) {
          if (key !== "z" && key !== "y") return;
          event.preventDefault();
          restore(key === "y" || event.shiftKey);
          return;
        }
        if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) return;
        if (key === "v") setTool("select");
        else if (key === "h") setTool("pan");
        else if (key === "f") fitView();
        else if (key === "0") resetView();
        else if (key === "+" || key === "=") zoomBy(1.2);
        else if (key === "-") zoomBy(1 / 1.2);
        else if (key === " " && !(event.target instanceof Element && event.target.closest("button, a"))) setSpacePan(true);
        else return;
        event.preventDefault();
      }}
      onKeyUp={(event) => {
        event.stopPropagation();
        if (event.key === " ") setSpacePan(false);
      }}>
      <style>{controlPositions + "\n" + appearanceRules}</style>
      <header>
        <strong id="machine-template-title">FZGTNH 卡片编辑器 · 普通机器</strong>
        <a href={import.meta.env.BASE_URL}>打开游戏</a>
      </header>
      <nav aria-label="编辑操作" className="machine-template-menu">
          <div className="machine-template-actions">
            <div className="machine-template-tool-group" role="group" aria-label="画布工具">
              <ToolButton icon={MousePointer2} label="选择" shortcut="V" pressed={tool === "select"} action={() => setTool("select")} />
              <ToolButton icon={Hand} label="平移" shortcut="H，中键也可平移" pressed={tool === "pan"} action={() => setTool("pan")} />
            </div>
            <label>示例状态 <select value={scenario} onChange={(event) => { setScenario(event.currentTarget.value as Scenario); setGuide({}); }}>
              {scenarios.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
            </select></label>
            <label><input type="checkbox" checked={selected} onChange={(event) => setSelected(event.currentTarget.checked)} />选中</label>
            <div className="machine-template-tool-group" role="group" aria-label="预览缩放">
              <ToolButton icon={ZoomOut} label="缩小" shortcut="−" action={() => zoomBy(1 / 1.2)} />
              <label className="machine-template-zoom" htmlFor="template-zoom"><span className="machine-template-sr">缩放</span>
                <ParameterInput id="zoom" value={Math.round(zoom * 100)} min={zoomPercent.min} max={zoomPercent.max}
                  change={(value) => setZoom(value / 100)} />%
              </label>
              <ToolButton icon={ZoomIn} label="放大" shortcut="+" action={() => zoomBy(1.2)} />
              <ToolButton icon={Scan} label="适合窗口" shortcut="F" action={fitView} />
              <ToolButton icon={RotateCcw} label="复位画面" shortcut="0" action={resetView} />
            </div>
            <label><input type="checkbox" checked={glance} onChange={(event) => { setGlance(event.currentTarget.checked); setGuide({}); }} />缩略图</label>

            <div className="machine-template-tool-group" role="group" aria-label="编辑记录">
              <ToolButton icon={Undo2} label="撤销" shortcut="Ctrl+Z" disabled={!history.past.length || !!history.start} action={() => restore(false)} />
              <ToolButton icon={Redo2} label="重做" shortcut="Ctrl+Y" disabled={!history.future.length || !!history.start} action={() => restore(true)} />
              <ToolButton icon={RotateCcw} label="恢复模板默认值"
                action={() => { apply(() => baseline); setGuide({}); setMessage("已恢复默认值"); }} />
            </div>
            <div className="machine-template-tool-group" role="group" aria-label="模板文件">
              <ToolButton icon={Upload} label="导入 JSON" action={() => fileInput.current?.click()} />
              <ToolButton icon={Download} label="导出 JSON" action={exportFile} />
            </div>
            <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void importFile(file);
            }} />
          </div>
          <div className="machine-template-actions">
            <ToolButton icon={Magnet} label="吸附参考线" shortcut="拖动时按 Alt 临时关闭"
              pressed={snap} action={() => setSnap((current) => !current)} />
            <label>对齐到 <select value={referenceIndex} disabled={!hasSelection || target.id === "frame"} onChange={(event) => {
              setReferenceIndex(Number(event.currentTarget.value)); setGuide({});
            }}>
              {targetOptions.map((option) => option.id !== target.id &&
                <option value={option.index} key={option.id}>{optionLabel(option)}</option>)}
            </select></label>
            <div className="machine-template-align" role="group" aria-label="水平对齐">
              {horizontalAlignment.map(({ label, icon }, index) =>
                <ToolButton key={label} icon={icon} label={label} disabled={!hasSelection || target.id === "frame"} action={() => align("x", marks[index])} />)}
            </div>
            <div className="machine-template-align" role="group" aria-label="垂直对齐">
              {verticalAlignment.map(({ label, icon }, index) =>
                <ToolButton key={label} icon={icon} label={label} disabled={!hasSelection || target.id === "frame"} action={() => align("y", marks[index])} />)}
            </div>
          </div>
      </nav>
      <div className="machine-template-layout" style={{
        "--editor-layers-width": (collapsed.layers ? 34 : layersWidth) + "px",
        "--editor-properties-width": (collapsed.properties ? 34 : propertyWidth) + "px",
        "--editor-code-height": (collapsed.code ? 34 : codeHeight) + "px",
      } as CSSProperties}>
        <nav ref={layersPanel} className="machine-template-layers machine-template-panel"
          data-collapsed={collapsed.layers || undefined} aria-label="图层树">
          <PanelTitle icon={Layers} label="图层" collapsed={collapsed.layers} toggle={() => togglePanel("layers")} />
          {!collapsed.layers && <div className="machine-template-panel-body">{glance ? <button type="button" className="machine-template-layer-select" aria-current={hasSelection}
            onClick={() => selectTarget(0)}>卡片缩略图</button> :
            <>
            <div className="machine-template-layer-search">
              <Search size={14} aria-hidden />
              <input type="search" aria-label="搜索图层" placeholder="搜索图层或控件 ID" value={layerQuery}
                onChange={(event) => setLayerQuery(event.currentTarget.value)} />
              {layerQuery && <ToolButton icon={X} label="清除图层搜索" action={() => setLayerQuery("")} />}
            </div>
            {visibleLayers?.size === 0 ? <p className="machine-template-layer-empty">没有匹配的图层</p> :
            <LayerList parent="" current={hasSelection ? resizeIndex : -1} expanded={expanded} visible={visibleLayers} select={selectTarget} toggle={(id) => {
              setExpanded((current) => {
                const next = new Set(current);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              });
            }} />}</>}</div>}
        </nav>
        <PanelDivider axis="x" label="图层区" disabled={collapsed.layers} size={() => layersPanel.current?.offsetWidth ?? layersWidth}
          resize={(value) => setLayersWidth(Math.max(140, Math.min(540, value)))} />
        <div ref={propertiesPanel} className="machine-template-controls machine-template-panel"
          data-collapsed={collapsed.properties || undefined}>
          <PanelTitle icon={SlidersHorizontal} label="属性" collapsed={collapsed.properties} toggle={() => togglePanel("properties")} />
          {!collapsed.properties && hasSelection && <div className="machine-template-panel-body"><table aria-label="当前控件属性">
            <tbody>
              <tr><th colSpan={2} scope="rowgroup">{target.label}的外观</th></tr>
              {isIcon && <tr><td colSpan={2}><label><input type="checkbox" checked={aspectLock}
                onChange={(event) => setAspectLock(event.currentTarget.checked)} />锁定横纵比</label></td></tr>}
              {layoutKeys.map((key) => {
                if (!key) return null;
                const { label, min, max } = parameterLimits.get(key)!;
                return <tr key={key}>
                  <th scope="row"><label htmlFor={"template-selected-" + key}>{label}</label></th>
                  <td><ParameterInput key={target.id + key} id={"selected-" + key} min={min} max={max} value={settings[key]}
                    change={(value) => changeDimension(key, value)} /></td>
                </tr>;
              })}
              {editableAppearance.map((field) => {
                const override = appearance[target.id]?.[field.key];
                const value = override ?? computed?.[field.key];
                const id = "appearance-" + field.key;
                return <tr key={field.key}>
                  <th scope="row"><label htmlFor={id}>{field.label}</label></th>
                  <td>
                    {field.kind === "color" ? <>
                      <input id={id} type="color" value={typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"}
                        onChange={(event) => writeAppearance(field.key, event.currentTarget.value)} />
                      {typeof value === "string" && <code className="machine-template-current-color">{value}</code>}
                      {(field.key === "background" || field.key === "borderColor") && <button type="button"
                        onClick={() => writeAppearance(field.key, "transparent")}>透明</button>}
                    </> : field.kind === "shape" ? <select id={id} value={value ?? ""} onChange={(event) =>
                        writeAppearance(field.key, event.currentTarget.value || undefined)}>
                      <option value="">按圆角半径</option><option value="square">直角</option><option value="round">圆形／椭圆</option>
                    </select> :
                      <>
                        <AppearanceNumber key={target.id + id} id={id} min={field.min} max={field.max}
                          value={typeof value === "number" ? value : undefined}
                          change={(next) => writeAppearance(field.key, next)} />
                        {typeof value === "string" && <code className="machine-template-current-color">{value}</code>}
                      </>}
                    {override !== undefined && <button type="button" aria-label={"恢复" + field.label} onClick={() => writeAppearance(field.key)}>↶</button>}
                  </td>
                </tr>;
              })}
            </tbody>
            {target.id !== "frame" && <tbody>
              <tr><th colSpan={2} scope="rowgroup">当前控件位置</th></tr>
              {(["x", "y"] as const).map((axis) => <tr key={axis}>
                <th scope="row"><label htmlFor={"template-offset-" + axis}>{axis === "x" ? "横向偏移" : "纵向偏移"}</label></th>
                <td><ParameterInput key={target.id + axis} id={"offset-" + axis} min={-2000} max={2000} value={offset[axis]}
                  change={(value) => { translate({ ...offset, [axis]: value }); setGuide({}); }} /></td>
              </tr>)}
            </tbody>}
          </table></div>}
        </div>
        <div className="machine-template-right-divider">
          <PanelDivider axis="x" reverse label="属性区" disabled={collapsed.properties}
            size={() => propertiesPanel.current?.offsetWidth ?? propertyWidth}
            resize={(value) => setPropertyWidth(Math.max(180, Math.min(540, value)))} />
        </div>
        <div className="machine-template-center" ref={centerPanel}>
        <section className="machine-template-example" aria-label="机器实时预览">
          <MachineTemplateViewport stage={stage} card={preview} zoom={zoom} camera={camera} message={message}>
          <div ref={stage} className="machine-template-stage" data-template-glance={glance || undefined} style={style}
            tabIndex={0} aria-label="卡片预览画布" data-tool={tool === "pan" || spacePan ? "pan" : "select"}
            data-panning={panning || undefined} onPointerDownCapture={startPan}
            onPointerDown={startMove} onPointerMove={updateMove} onPointerUp={endMove}
            onPointerCancel={endMove} onLostPointerCapture={endMove}
            onPointerLeave={() => { blankClick.current = undefined; }}>
            <div className="machine-template-card" ref={preview} style={{
              zoom, left: camera.x / zoom, top: camera.y / zoom, "--editor-handle-size": (9 / zoom) + "px", "--editor-handle-outline": (1 / zoom) + "px",
            } as CSSProperties}>
              <div inert><ReactFlowProvider>
                <MachineCard id="debug-template-preview" type="machine" data={previewData(scenario, display)} selected={selected}
                  dragging={false} zIndex={0} selectable={false} deletable={false} draggable={false}
                  isConnectable={false} positionAbsoluteX={0} positionAbsoluteY={0} />
              </ReactFlowProvider></div>
              {hasSelection && <ResizeControls key={target.id} preview={preview} target={target}
                settings={settings} change={change} offset={offset} translate={translate} guide={guide}
                begin={begin} finish={finish} locked={lockRatio} />}
            </div>
          </div>
          </MachineTemplateViewport>
        </section>
        <PanelDivider axis="y" reverse label="代码区" disabled={collapsed.code} size={() => codePanel.current?.offsetHeight ?? codeHeight}
          resize={(value) => setCodeHeight(Math.max(100, Math.min((centerPanel.current?.clientHeight ?? 600) - 100, value)))} />
        <div ref={codePanel} className="machine-template-panel machine-template-code-panel">
          <PanelTitle icon={Code2} label="卡片代码" collapsed={collapsed.code} toggle={() => togglePanel("code")} />
          {!collapsed.code && <MachineTemplateLayoutCode target={target.id} label={target.label} empty={scenario === "empty"}
            mode={codeMode} selector={targetSelector(target.selector)} jump={codeJump}
            setMode={(mode) => { clearCodeDraft(); setCodeMode(mode); }}
            code={codeDraft ?? (codeMode === "css" ? layoutCss(history.current) : layoutCode)}
            update={updateCode} error={codeError} notify={setMessage} />}
        </div>
        </div>
      </div>
    </main>
  );
}
