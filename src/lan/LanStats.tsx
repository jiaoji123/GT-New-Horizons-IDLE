import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const WINDOW_MS = 5000;

export function createLanMetrics() {
  let sent = 0, received = 0, acknowledgements = 0, acknowledgementMs: number | undefined;
  let reconnects = 0, disconnected = false;
  let samples: { time: number; sent: number; received: number }[] = [];
  const trim = (now: number) => { samples = samples.filter((sample) => sample.time > now - WINDOW_MS); };
  return {
    transfer(up: number, down: number) {
      sent += up;
      received += down;
      const time = performance.now();
      trim(time);
      samples.push({ time, sent: up, received: down });
    },
    acknowledge(ms: number) { acknowledgements++; acknowledgementMs = ms; },
    connection(connected: boolean) {
      if (connected && disconnected) reconnects++;
      disconnected = !connected;
    },
    snapshot() {
      trim(performance.now());
      const rates = samples.reduce((sum, sample) => ({
        sent: sum.sent + sample.sent, received: sum.received + sample.received,
      }), { sent: 0, received: 0 });
      return { sent, received, up: rates.sent / 5, down: rates.received / 5,
        acknowledgements, acknowledgementMs, reconnects, disconnected };
    },
  };
}

function bytes(value: number) {
  if (value >= 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(2)} MiB`;
  if (value >= 1024) return `${(value / 1024).toFixed(1)} KiB`;
  return `${Math.round(value)} B`;
}

export function LanStatsButton({ metrics, host, pending }: {
  metrics: ReturnType<typeof createLanMetrics>;
  host?: string;
  pending: number;
}) {
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState(metrics.snapshot);
  const [ping, setPing] = useState<number | null>();
  useEffect(() => {
    if (!open) return;
    const refresh = () => setSnapshot(metrics.snapshot());
    refresh();
    const timer = window.setInterval(refresh, 1000);
    const controller = new AbortController();
    const url = host ? `/api/lan/remote/health?host=${encodeURIComponent(host)}` : "/healthz";
    let next = 0;
    const probe = async () => {
      const start = performance.now();
      try {
        const response = await fetch(url, { method: host ? "POST" : "GET", cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]) });
        const healthy = response.ok && (await response.text()).trim() === "ok";
        if (!controller.signal.aborted) setPing(healthy ? performance.now() - start : null);
      } catch {
        if (!controller.signal.aborted) setPing(null);
      } finally {
        if (!controller.signal.aborted) next = window.setTimeout(probe, 2000);
      }
    };
    setPing(undefined);
    void probe();
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.clearTimeout(next);
    };
  }, [open, host, metrics]);

  return <>
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>网络统计</button>
    {open && createPortal(
      <div className="lan-stats-float">
        <section className="lan-panel" aria-label="联机网络统计">
          <header><strong>联机网络统计</strong><button type="button" onClick={() => setOpen(false)}>关闭</button></header>
          <dl className="lan-stats">
            <dt>连接状态</dt><dd>{snapshot.disconnected ? "正在重连" : "已连接"}</dd>
            <dt>往返延迟</dt><dd>{ping === undefined ? "检测中" : ping === null ? "探测失败" : `${Math.round(ping)} ms`}</dd>
            <dt>上次操作确认</dt><dd>{snapshot.acknowledgementMs === undefined ? "—" : `${Math.round(snapshot.acknowledgementMs)} ms`}</dd>
            <dt>待确认 / 已确认</dt><dd>{pending} / {snapshot.acknowledgements}</dd>
            <dt>近 5 秒平均上传 / 下载</dt><dd>{bytes(snapshot.up)}/s / {bytes(snapshot.down)}/s</dd>
            <dt>本次联机上传 / 下载</dt><dd>{bytes(snapshot.sent)} / {bytes(snapshot.received)}</dd>
            <dt>重连成功次数</dt><dd>{snapshot.reconnects}</dd>
          </dl>
          <small>流量仅统计游戏联机请求和响应的内容大小。每 2 秒探测一次延迟。</small>
        </section>
      </div>, document.body)}
  </>;
}
