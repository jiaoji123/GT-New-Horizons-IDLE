import { useEffect, useState } from "react";

export function BoardFps() {
  const [enabled, setEnabled] = useState(false);
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    let started: number | undefined;
    let frames = 0;
    const sample = (now: number) => {
      started ??= now;
      const elapsed = now - started;
      if (elapsed > 0) frames++;
      if (elapsed >= 500) {
        setFps(Math.round(frames * 1000 / elapsed));
        started = now;
        frames = 0;
      }
      frame = requestAnimationFrame(sample);
    };
    const reset = () => {
      cancelAnimationFrame(frame);
      started = undefined;
      frames = 0;
      setFps(null);
      if (!document.hidden) frame = requestAnimationFrame(sample);
    };
    document.addEventListener("visibilitychange", reset);
    reset();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", reset);
    };
  }, [enabled]);

  return (
    <button type="button" className="mb-key" aria-pressed={enabled}
      aria-label="显示帧率" title={enabled ? "点击关闭帧率显示" : "点击显示帧率"}
      onClick={() => {
        setFps(null);
        setEnabled(!enabled);
      }}>
      {enabled ? <span style={{ fontVariantNumeric: "tabular-nums", minWidth: "7ch", display: "inline-block" }}>{fps ?? "—"} FPS</span> : "FPS"}
    </button>
  );
}
