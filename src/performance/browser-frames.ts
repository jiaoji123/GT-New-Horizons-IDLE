type ScriptTiming = {
  duration?: number; sourceURL?: string; sourceFunctionName?: string; sourceCharPosition?: number;
  invokerType?: string; forcedStyleAndLayoutDuration?: number; forcedStyleDuration?: number; forcedLayoutDuration?: number;
};
type BrowserFrame = PerformanceEntry & {
  renderStart?: number; styleAndLayoutStart?: number; styleDuration?: number; layoutDuration?: number;
  blockingDuration?: number; scripts?: readonly ScriptTiming[];
};
const finite = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
function scriptSource(value?: string) {
  if (!value) return "未提供来源";
  try {
    const url = new URL(value, location.href);
    if (url.origin !== location.origin) return "外部或浏览器脚本";
    return url.pathname.split("/").at(-1)?.slice(0, 96) || "页面脚本";
  } catch { return "未提供来源"; }
}
export type SlowFrame = {
  seconds: number; duration: number; blocking: number; renderPhase: number; styleLayoutPhase: number;
  style: number | null; layout: number | null;
  scripts: Array<{ source: string; fn: string; position: number | null; kind: string; duration: number; forcedLayout: number }>;
};
const empty = () => ({ count: 0, total: 0, peak: 0, blocking: 0, renderPhase: 0, styleLayoutPhase: 0, script: 0, forcedLayout: 0 });

/** Only copy bounded timing fields; native entries, DOM targets and full source URLs never survive the callback. */
export function observeBrowserFrames(origin: number) {
  let observer: PerformanceObserver | undefined;
  let bucket = empty();
  let observedAfter = origin;
  const recent: SlowFrame[] = [];
  if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("long-animation-frame")) {
    try {
      observer = new PerformanceObserver(list => {
        if (document.hidden) return;
        for (const raw of list.getEntries()) {
          const entry = raw as BrowserFrame;
          if (entry.startTime < observedAfter) continue;
          const end = entry.startTime + entry.duration;
          const frame: SlowFrame = {
            seconds: (entry.startTime - origin) / 1000, duration: entry.duration,
            blocking: finite(entry.blockingDuration) ?? 0,
            renderPhase: entry.renderStart ? Math.max(0, end - entry.renderStart) : 0,
            styleLayoutPhase: entry.styleAndLayoutStart ? Math.max(0, end - entry.styleAndLayoutStart) : 0,
            style: finite(entry.styleDuration), layout: finite(entry.layoutDuration), scripts: [],
          };
          let scriptTotal = 0, forcedTotal = 0;
          for (const script of entry.scripts ?? []) {
            const duration = finite(script.duration) ?? 0;
            const forced = finite(script.forcedStyleAndLayoutDuration) ??
              ((finite(script.forcedStyleDuration) ?? 0) + (finite(script.forcedLayoutDuration) ?? 0));
            scriptTotal += duration; forcedTotal += forced;
            // Keep the five heaviest script summaries instead of retaining every attribution.
            const scripts = frame.scripts;
            if (scripts.length === 5 && duration <= scripts[4].duration) continue;
            scripts.push({ source: scriptSource(script.sourceURL), fn: (script.sourceFunctionName ?? "").slice(0, 96),
              position: finite(script.sourceCharPosition), kind: (script.invokerType ?? "未提供").slice(0, 40), duration, forcedLayout: forced });
            scripts.sort((a, b) => b.duration - a.duration);
            if (scripts.length > 5) scripts.pop();
          }
          bucket.count++; bucket.total += frame.duration; bucket.peak = Math.max(bucket.peak, frame.duration);
          bucket.blocking += frame.blocking; bucket.renderPhase += frame.renderPhase;
          bucket.styleLayoutPhase += frame.styleLayoutPhase; bucket.script += scriptTotal; bucket.forcedLayout += forcedTotal;
          recent.push(frame); if (recent.length > 20) recent.shift();
        }
      });
      observer.observe({ type: "long-animation-frame" });
    } catch { observer?.disconnect(); observer = undefined; }
  }
  return {
    supported: !!observer,
    sample() { const result = { ...bucket }; bucket = empty(); return result; },
    recent: () => [...recent],
    clearWindow() { bucket = empty(); observedAfter = performance.now(); },
    stop() { observer?.disconnect(); recent.length = 0; bucket = empty(); },
  };
}
