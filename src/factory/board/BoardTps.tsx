import { useEffect, useState } from "react";
import { readTransportClock, TRANSPORT_INTERVAL_MS } from "../wires/transport-clock";

export function BoardTps() {
  const [enabled, setEnabled] = useState(false);
  const [tps, setTps] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let previous = readTransportClock().completed;
    let sampledAt = performance.now();
    const timer = window.setInterval(() => {
      const { completed, running } = readTransportClock();
      const now = performance.now();
      setTps(running ? (completed - previous) * 1000 / (now - sampledAt) : null);
      previous = completed;
      sampledAt = now;
    }, 1000);
    return () => window.clearInterval(timer);
  }, [enabled]);

  const target = 1000 / TRANSPORT_INTERVAL_MS;
  return (
    <button type="button" className="mb-key" aria-pressed={enabled}
      aria-label="显示模拟更新频率" title={`每秒完成的生产模拟步数，目标 ${target} TPS`}
      onClick={() => {
        setTps(null);
        setEnabled(!enabled);
      }}>
      {enabled ? <span style={{ fontVariantNumeric: "tabular-nums", minWidth: "8ch", display: "inline-block" }}>{tps?.toFixed(1) ?? "—"} TPS</span> : "TPS"}
    </button>
  );
}
