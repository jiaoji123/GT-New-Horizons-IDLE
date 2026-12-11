export type RenderSection = "reactCanvas" | "reactFlow" | "reactOverview" | "reactResources" | "reactPlans";
export type WorkSection = "simulation" | "ae" | "energy" | "background" | "routes" | "overview" | "save" |
  "nodeChanges" | "edgeChanges" | "publication" | "monitor" | "routeWorker" | "simulationWorker" | "simulationMessage" | "visibility" | "portMeasure" | RenderSection;
export const WORK_LABELS: Record<WorkSection, string> = {
  simulation: "生产与运输（含 AE、电力）", ae: "AE 处理", energy: "电力与电力机器",
  background: "后台工厂（含模拟、互联）", routes: "连线路由", overview: "概览采样", save: "存档编码",
  reactCanvas: "React：画布页面（含子项）", reactFlow: "React：卡片与连线",
  reactOverview: "React：概览面板", reactResources: "React：资源索引", reactPlans: "React：PLAN 页面",
  nodeChanges: "卡片位置/选择状态处理", edgeChanges: "连线状态处理", publication: "画布状态合并（含加工更新）",
  monitor: "监测采样自身（不含渲染）",
  routeWorker: "路由后台计算（独立线程）",
  simulationWorker: "生产运输后台计算（独立线程）", simulationMessage: "生产线程消息与增量合并", visibility: "连线可见性更新", portMeasure: "端口批量测量",
};
type Bucket = { calls: number; total: number; max: number };
const work = new Map<WorkSection, Bucket>();
const gauges = new Map<string, () => number>();
let enabled = false;
let session = 0;
export const performanceSession = () => enabled ? session : null;
let since = 0;
let profilerSeen = false;
type Interaction = "cardDrag" | "camera";
const activeInteractions = new Set<Interaction>();
const windowInteractions = new Set<Interaction>();
export type MenuCloseReason = "outsidePointer" | "escape" | "outsideWheel" | "outsideScroll" | "resize" | "pointerAway" | "camera";
export const MENU_CLOSE_LABELS: Record<MenuCloseReason, string> = {
  outsidePointer: "点击菜单外部", escape: "按下 Esc", outsideWheel: "菜单外滚轮",
  outsideScroll: "菜单外滚动", resize: "窗口尺寸变化", pointerAway: "鼠标远离菜单", camera: "画布移动/缩放",
};
const menuDismissals: Array<{ clockMs: number; reason: MenuCloseReason }> = [];
export function recordMenuDismissal(reason: MenuCloseReason) {
  if (!enabled) return;
  menuDismissals.push({ clockMs: performance.now(), reason });
  if (menuDismissals.length > 20) menuDismissals.shift();
}
export function readMenuDismissals() { return [...menuDismissals]; }

/** Disabled instrumentation keeps no timings, snapshots or world references. */
export function startPerformance(): number | undefined {
  return enabled ? performance.now() : undefined;
}
export function finishPerformance(section: WorkSection, start: number | undefined) {
  if (!enabled || start === undefined) return;
  recordPerformance(section, performance.now() - start);
}
export function recordPerformance(section: WorkSection, ms: number) {
  if (!enabled || !Number.isFinite(ms) || ms < 0) return;
  const bucket = work.get(section) ?? { calls: 0, total: 0, max: 0 };
  bucket.calls++; bucket.total += ms; bucket.max = Math.max(bucket.max, ms);
  work.set(section, bucket);
}
export function measurePerformance<T>(section: WorkSection, run: () => T): T {
  if (!enabled) return run();
  const start = startPerformance();
  try { return run(); } finally { finishPerformance(section, start); }
}
export function recordReactRender(section: RenderSection, ms: number) {
  if (!enabled) return;
  profilerSeen = true;
  recordPerformance(section, ms);
}
export function hasReactSamples() { return profilerSeen; }
export function markPerformanceInteraction(kind: Interaction, active: boolean) {
  if (!enabled) return;
  windowInteractions.add(kind);
  if (active) activeInteractions.add(kind); else activeInteractions.delete(kind);
}
export function readPerformanceInteractions() {
  const result = [...new Set([...activeInteractions, ...windowInteractions])];
  windowInteractions.clear();
  return result;
}
export function clearPerformanceInteractions() {
  activeInteractions.clear(); windowInteractions.clear();
}
export function enablePerformance(value: boolean) {
  session++;
  enabled = value;
  work.clear();
  clearPerformanceInteractions(); profilerSeen = false;
  menuDismissals.length = 0;
  since = value ? performance.now() : 0;
}
export function resetPerformance() {
  work.clear(); since = performance.now();
}
export function readPerformance(now: number) {
  const seconds = Math.max(.001, (now - since) / 1000);
  const result = [...work].map(([section, bucket]) => ({
    section, label: WORK_LABELS[section], calls: bucket.calls,
    msPerSecond: bucket.total / seconds, average: bucket.total / bucket.calls, peak: bucket.max,
  })).sort((a, b) => b.msPerSecond - a.msPerSecond);
  work.clear(); since = now;
  return result;
}
/** Readers expose counts only; they never copy or stringify cache contents. */
export function registerPerformanceGauge(label: string, read: () => number) {
  if (gauges.size < 16 || gauges.has(label)) gauges.set(label, read);
}
export function readPerformanceGauges() {
  return [...gauges].map(([label, read]) => ({ label, count: read() }));
}
