import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { enablePerformance, finishPerformance, hasReactSamples, MENU_CLOSE_LABELS, readMenuDismissals, readPerformance, readPerformanceGauges, readPerformanceInteractions, resetPerformance, startPerformance } from "./metrics";
import { observeBrowserFrames, type SlowFrame } from "./browser-frames";
import { readTransportClock } from "../factory/wires/transport-clock";
import "./performance.css";

type SceneBoard = { nodes: readonly { type?: string; productionMeter?: { counts: Record<string, number> } }[]; edges?: readonly unknown[] };
export function performanceScene(scope: string, boards: readonly SceneBoard[]) {
  const types: Record<string, number> = {};
  let cards = 0, wires = 0, meterKeys = 0;
  for (const board of boards) {
    cards += board.nodes.length; wires += board.edges?.length ?? 0;
    for (const node of board.nodes) {
      const type = node.type ?? "unknown";
      types[type] = (types[type] ?? 0) + 1;
      if (node.productionMeter) meterKeys += Object.keys(node.productionMeter.counts).length;
    }
  }
  return { scope, boards: boards.length, cards, wires, meterKeys, types };
}
type Scene = ReturnType<typeof performanceScene>;
type Heap = { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number };
type FrameSummary = ReturnType<ReturnType<typeof observeBrowserFrames>["sample"]>;
type Point = { seconds: number; clockMs: number; sceneScope: string; cards: number; wires: number; fps: number | null; frameP95: number | null; heap: number | null;
  tps: number | null; lag: number; longTaskMs: number; work: ReturnType<typeof readPerformance>;
  interactions: ReturnType<typeof readPerformanceInteractions>; browserFrames: FrameSummary; reactProfiler: boolean };
type Snapshot = {
  point: Point; heap: Heap | null; tps: number | null; lag: number;
  longTasks: { count: number; total: number; peak: number };
  scene: Scene; dom: { elements: number; cards: number; offscreen: number; virtualGlance: number; virtualFar: number; virtualFull: number; edges: number; images: number };
  work: ReturnType<typeof readPerformance>; caches: ReturnType<typeof readPerformanceGauges>;
  slowFrames: SlowFrame[];
  menuDismissals: ReturnType<typeof readMenuDismissals>;
};
const TYPE_NAMES: Record<string, string> = {
  machine: "机器", vein: "矿脉", oil: "油田", plant: "植物", chest: "箱子", ae: "AE 核心",
  assembler: "分子装配室", buffer: "物品抽屉", tank: "流体抽屉", pack: "打包工厂",
  power: "电源", trash: "垃圾桶", water: "集水器", factoryLink: "工厂互联",
};
const mb = (value: number) => `${(value / 1048576).toFixed(1)} MB`;
const number = (value: number | null, digits = 1) => value === null ? "—" : value.toFixed(digits);
function heapMemory(): Heap | null {
  const value = (performance as Performance & { memory?: Heap }).memory;
  return value && Number.isFinite(value.usedJSHeapSize) ? {
    usedJSHeapSize: value.usedJSHeapSize, totalJSHeapSize: value.totalJSHeapSize, jsHeapSizeLimit: value.jsHeapSizeLimit,
  } : null;
}

type MonitorSource = { read: () => Scene; guest: boolean };
const MonitorContext = createContext<{
  open: boolean; toggle: () => void; register: (source: MonitorSource) => () => void;
} | null>(null);

/** Keep the sampler outside page lifetimes so loading and changing factories remain observable. */
export function PerformanceMonitorRoot({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [guest, setGuest] = useState(false);
  const sources = useRef<MonitorSource[]>([]);
  const reader = useRef(() => sources.current.at(-1)?.read() ?? performanceScene("切换界面中", []));
  const register = useCallback((next: MonitorSource) => {
    sources.current.push(next);
    setGuest(next.guest);
    return () => {
      sources.current = sources.current.filter((source) => source !== next);
      setGuest(sources.current.at(-1)?.guest ?? false);
    };
  }, []);
  const toggle = useCallback(() => setOpen(value => !value), []);
  const context = useMemo(() => ({ open, toggle, register }), [open, toggle, register]);
  return <MonitorContext.Provider value={context}>
    {children}
    {open && createPortal(<MonitorPanel reader={reader} guest={guest} onClose={() => setOpen(false)} />, document.body)}
  </MonitorContext.Provider>;
}

export function PerformanceMonitor({ readScene, className = "mb-key", guest = false }: {
  readScene: () => Scene; className?: string; guest?: boolean;
}) {
  const monitor = useContext(MonitorContext);
  const register = monitor?.register;
  const reader = useRef(readScene); reader.current = readScene;
  useLayoutEffect(() => register?.({ read: () => reader.current(), guest }), [register, guest]);
  return <button type="button" className={className} aria-expanded={monitor?.open ?? false}
    title="性能监测" onClick={monitor?.toggle}>性能</button>;
}

function MonitorPanel({ reader, guest, onClose }: {
  reader: { current: () => Scene }; guest: boolean; onClose: () => void;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [history, setHistory] = useState<Point[]>([]);
  const [reset, setReset] = useState(0);
  const [longSupported, setLongSupported] = useState(false);
  const [frameSupported, setFrameSupported] = useState(false);
  useEffect(() => {
    enablePerformance(true);
    let frame = 0, lastFrame = 0, frames = 0;
    let sampledAt = performance.now(), started = sampledAt;
    let observedAfter = sampledAt;
    const browserFrames = observeBrowserFrames(started);
    setFrameSupported(browserFrames.supported);
    let previousTicks = readTransportClock().completed;
    const frameTimes: number[] = [];
    let longTasks = { count: 0, total: 0, peak: 0 };
    let observer: PerformanceObserver | undefined;
    if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
      try {
        observer = new PerformanceObserver(list => {
          if (document.hidden) return;
          for (const entry of list.getEntries()) {
            if (entry.startTime < observedAfter) continue;
            longTasks.count++; longTasks.total += entry.duration; longTasks.peak = Math.max(longTasks.peak, entry.duration);
          }
        });
        observer.observe({ type: "longtask" });
      } catch {
        observer?.disconnect(); observer = undefined;
      }
    }
    setLongSupported(!!observer);
    const animate = (now: number) => {
      if (lastFrame) {
        frames++;
        if (frameTimes.length < 1440) frameTimes.push(now - lastFrame);
      }
      lastFrame = now;
      frame = requestAnimationFrame(animate);
    };
    const visibility = () => {
      cancelAnimationFrame(frame);
      lastFrame = frames = 0; frameTimes.length = 0;
      sampledAt = performance.now(); previousTicks = readTransportClock().completed;
      observedAfter = sampledAt;
      longTasks = { count: 0, total: 0, peak: 0 };
      browserFrames.clearWindow();
      resetPerformance();
      enablePerformance(!document.hidden);
      if (!document.hidden) frame = requestAnimationFrame(animate);
    };
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const monitoringStart = startPerformance();
      const now = performance.now(), elapsed = now - sampledAt;
      const clock = readTransportClock();
      const sorted = frameTimes.sort((a, b) => a - b);
      const heap = heapMemory();
      const work = readPerformance(now);
      const tps = !guest && clock.running ? (clock.completed - previousTicks) * 1000 / elapsed : null;
      const scene = reader.current();
      const point: Point = {
        seconds: (now - started) / 1000,
        clockMs: now,
        sceneScope: scene.scope, cards: scene.cards, wires: scene.wires,
        fps: frames ? frames * 1000 / elapsed : null,
        frameP95: sorted.length ? sorted[Math.ceil(sorted.length * .95) - 1] : null,
        heap: heap?.usedJSHeapSize ?? null,
        tps, lag: Math.max(0, elapsed - 1000), longTaskMs: longTasks.total, work,
        interactions: readPerformanceInteractions(), browserFrames: browserFrames.sample(), reactProfiler: hasReactSamples(),
      };
      setSnapshot({ point, heap, tps,
        lag: Math.max(0, elapsed - 1000), longTasks, scene,
        dom: { elements: document.getElementsByTagName("*").length, cards: document.querySelectorAll(".react-flow__node").length,
          offscreen: document.querySelectorAll(".react-flow__node[data-offscreen-card]").length,
          virtualGlance: document.querySelectorAll('[data-virtual-card="glance"]').length,
          virtualFar: document.querySelectorAll('.react-flow__node[data-virtual-far]').length,
          virtualFull: document.querySelectorAll('.react-flow__node:not([data-virtual-shell]):not(.react-flow__node-annotation):not(.react-flow__node-group-frame)').length,
          edges: document.querySelectorAll(".react-flow__edge").length, images: document.images.length },
        work, caches: readPerformanceGauges(),
        slowFrames: browserFrames.recent(),
        menuDismissals: readMenuDismissals(),
      });
      setHistory(previous => [...previous.slice(-59), point]);
      finishPerformance("monitor", monitoringStart);
      longTasks = { count: 0, total: 0, peak: 0 };
      frames = 0; frameTimes.length = 0;
      previousTicks = clock.completed; sampledAt = now;
    }, 1000);
    document.addEventListener("visibilitychange", visibility);
    visibility();
    return () => {
      cancelAnimationFrame(frame); window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      observer?.disconnect(); browserFrames.stop(); enablePerformance(false);
    };
  }, [reader, reset, guest]);
  const clear = () => { setSnapshot(undefined); setHistory([]); setReset(value => value + 1); };
  const download = () => {
    const payload = { format: "FZGTNH-performance-v2", scope: "本机页面，非服务器或浏览器进程总内存",
      capturedAt: new Date().toISOString(), capabilities: { jsHeap: !!snapshot?.heap, longTasks: longSupported,
        longAnimationFrames: frameSupported, reactProfilerObserved: snapshot?.point.reactProfiler ?? false }, snapshot, history };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "FZGTNH-性能监测.json"; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const first = history[0], last = history.at(-1);
  const heapChange = first && last && first.heap !== null && last.heap !== null && last.seconds > first.seconds
    ? (last.heap - first.heap) * 60 / (last.seconds - first.seconds) : undefined;
  const heavy = snapshot?.work.filter(row => row.msPerSecond >= 50).slice(0, 2);
  return <aside className="perf-panel" data-performance-monitor="" aria-label="性能监测" onPointerDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
    <header><strong>性能监测</strong><span><button type="button" onClick={clear}>重置</button>
      <button type="button" disabled={!snapshot} onClick={download}>导出</button><button type="button" onClick={onClose}>×</button></span></header>
    {!snapshot ? <p>采样中…</p> : <>
      <p>{snapshot.scene.scope}</p>
      <dl className="perf-values">
        <dt>FPS / 帧耗时 P95</dt><dd>{number(snapshot.point.fps)} / {number(snapshot.point.frameP95)} ms</dd>
        <dt>本机模拟 TPS / 目标</dt><dd>{guest ? "客机由服务器模拟" : `${number(snapshot.tps)} / 20`}</dd>
        <dt>采样延迟</dt><dd>{number(snapshot.lag)} ms</dd>
        <dt>长任务 ≥ 50ms（本采样）</dt><dd>{longSupported ? `${snapshot.longTasks.count} 次 / ${number(snapshot.longTasks.total)} ms` : "浏览器不支持"}</dd>
        <dt>本采样交互</dt><dd>{snapshot.point.interactions.map(kind => kind === "cardDrag" ? "拖动卡片" : "移动/缩放画布").join("、") || "未记录拖动/缩放"}</dd>
        <dt>浏览器慢帧（本采样）</dt><dd>{frameSupported ? `${snapshot.point.browserFrames.count} 次 / 峰值 ${number(snapshot.point.browserFrames.peak)} ms` : "浏览器不支持"}</dd>
        <dt>JS 已用 / 已分配堆</dt><dd>{snapshot.heap ? `${mb(snapshot.heap.usedJSHeapSize)} / ${mb(snapshot.heap.totalJSHeapSize)}` : "浏览器不提供"}</dd>
        <dt>JS 堆上限</dt><dd>{snapshot.heap ? mb(snapshot.heap.jsHeapSizeLimit) : "—"}</dd>
        <dt>近 {history.length} 次采样内存变化</dt><dd>{heapChange === undefined ? "采样中" : `${heapChange > 0 ? "+" : ""}${mb(heapChange)}/分钟`}</dd>
      </dl>
      <HeapChart history={history} />
      <small>JS 堆为浏览器估算，不含图片解码、GPU 等全部占用。回收时下降正常，持续增长才需排查。P95 越大，慢帧越明显。</small>
      <details open><summary>模块耗时（最近一次采样）</summary>
        <table><thead><tr><th>模块</th><th>ms/秒</th><th>平均 ms</th><th>峰值 ms</th><th>次数</th></tr></thead>
          <tbody>{snapshot.work.map(row => <tr key={row.section}><td>{row.label}</td><td>{number(row.msPerSecond)}</td><td>{number(row.average)}</td><td>{number(row.peak)}</td><td>{row.calls}</td></tr>)}</tbody></table>
        <small>统计本页面全部工厂。父项包含子项，不能相加；路由后台计算在独立线程，按完成任务计时，不能算作主线程占用。无调用的模块不列出。</small>
        <small>{snapshot.point.reactProfiler ? "React 行统计组件渲染时间，不含全部 DOM 提交、浏览器绘制；画布页面包含卡片、连线及两侧面板。" : "React 尚未收到渲染样本，正式构建可能未启用 Profiler；不能将缺失样本当作零开销。"}</small>
      </details>
      <details><summary>浏览器慢帧分解与脚本来源</summary>
        {frameSupported ? <>
          <dl className="perf-values">
            <dt>慢帧内脚本总耗时</dt><dd>{number(snapshot.point.browserFrames.script)} ms</dd>
            <dt>脚本强制布局</dt><dd>{number(snapshot.point.browserFrames.forcedLayout)} ms</dd>
            <dt>渲染阶段至帧末</dt><dd>{number(snapshot.point.browserFrames.renderPhase)} ms</dd>
            <dt>样式布局开始至帧末</dt><dd>{number(snapshot.point.browserFrames.styleLayoutPhase)} ms</dd>
            <dt>阻塞时间</dt><dd>{number(snapshot.point.browserFrames.blocking)} ms</dd>
          </dl>
          <small>只覆盖浏览器记录的长帧，阶段可能重叠且包含回调等其他工作；不等于纯布局或 GPU 绘制耗时。</small>
          {snapshot.slowFrames.slice(-5).reverse().map((frame, index) => <div className="perf-slow-frame" key={`${frame.seconds}:${index}`}>
            <p>第 {number(frame.seconds)} 秒 · 慢帧 {number(frame.duration)} ms · 布局开始至帧末 {number(frame.styleLayoutPhase)} ms</p>
            {frame.style !== null && frame.layout !== null && <small>浏览器直接提供：样式 {number(frame.style)} ms · 布局 {number(frame.layout)} ms</small>}
            {frame.scripts.length ? frame.scripts.map((script, scriptIndex) => <small key={scriptIndex}>
              {script.source} · {script.fn || script.kind} · {number(script.duration)} ms · 强制布局 {number(script.forcedLayout)} ms
            </small>) : <small>浏览器未提供脚本来源。</small>}
          </div>)}
          {!snapshot.slowFrames.length && <p>尚未记录到浏览器长帧。</p>}
        </> : <p>此浏览器不提供慢帧分解，可继续查看 React 渲染与原有帧率数据。</p>}
      </details>
      <details><summary>场景与缓存数量</summary>
        <p>{snapshot.scene.scope}：{snapshot.scene.boards} 个工厂，{snapshot.scene.cards} 张卡片，{snapshot.scene.wires} 根连线。</p>
        <p>{Object.entries(snapshot.scene.types).map(([type, count]) => `${TYPE_NAMES[type] ?? type} ${count}`).join(" · ")}</p>
        <dl className="perf-values"><dt>页面 DOM / 图片元素</dt><dd>{snapshot.dom.elements} / {snapshot.dom.images}</dd>
          <dt>卡片外框 / 屏外标记</dt><dd>{snapshot.dom.cards} / {snapshot.dom.offscreen}</dd>
          <dt>完整卡片 / 轻量缩略图 / 隐藏外壳</dt><dd>{snapshot.dom.virtualFull} / {snapshot.dom.virtualGlance} / {snapshot.dom.virtualFar}</dd>
          <dt>连线元素 / 生产计数键</dt><dd>{snapshot.dom.edges} / {snapshot.scene.meterKeys}</dd>
          {snapshot.caches.map(cache => <div className="perf-pair" key={cache.label}><dt>{cache.label}</dt><dd>{cache.count}</dd></div>)}
        </dl><small>这些是数量，不能直接换算成内存大小。</small>
      </details>
      <details><summary>最近菜单关闭原因</summary>
        {snapshot.menuDismissals.length ? snapshot.menuDismissals.slice(-5).reverse().map((entry, index) =>
          <p key={`${entry.clockMs}:${index}`}>{number(Math.max(0, snapshot.point.clockMs - entry.clockMs) / 1000)} 秒前 · {MENU_CLOSE_LABELS[entry.reason]}</p>) : <p>尚未记录菜单自动关闭。</p>}
        <small>最多20条，只记录通用菜单的关闭事件；点击选项或其他界面主动关闭不一定经过此入口。</small>
      </details>
      <p className="perf-hint">{snapshot.point.frameP95 !== null && snapshot.point.frameP95 > 33 ? "慢帧较多，可对比拖动、缩放和静置时的路由与模拟耗时。" : "可分别记录静置、拖动和缩放时的数据。"}
        {heavy?.length ? ` 本次耗时较高：${heavy.map(row => row.label).join("、")}。` : ""}</p>
      <small>每秒更新，最多60条趋势和20条慢帧，每条最多5个脚本摘要。切换 PLAN 和画布继续监测。关闭后停止监测并释放记录；报告不包含背包、账号、完整脚本地址或存档内容。客机数据仅反映本机。</small>
    </>}
  </aside>;
}
function HeapChart({ history }: { history: Point[] }) {
  const points = history.filter((point): point is Point & { heap: number } => point.heap !== null);
  if (points.length < 2) return null;
  const values = points.map(point => point.heap), min = Math.min(...values), max = Math.max(...values);
  const first = points[0].seconds, seconds = Math.max(1, points.at(-1)!.seconds - first);
  return <figure className="perf-chart"><figcaption>JS 内存趋势 · {mb(min)} ～ {mb(max)}</figcaption>
    <svg viewBox="0 0 480 50" role="img" aria-label="最近60次采样的 JavaScript 内存趋势">
      <polyline fill="none" stroke="currentColor" strokeWidth="1.5" points={points.map(point =>
        `${(point.seconds - first) / seconds * 476 + 2},${46 - (point.heap - min) / Math.max(1048576, max - min) * 42}`).join(" ")} />
    </svg></figure>;
}
