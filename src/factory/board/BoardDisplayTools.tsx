import { wheelChangesValues } from "@/lib/device-settings";
import { POWER_UNITS, RATE_UNITS, setBoardDisplay, useBoardDisplay } from "./display-settings";

type Dial = "rateUnit" | "powerUnit";

export function BoardDisplayTools() {
  const settings = useBoardDisplay();
  const dial = (key: Dial, title: string, choices: ReadonlyArray<{ label: string; title: string }>) => {
    const current = settings[key];
    const choose = (delta: number) => setBoardDisplay({ [key]: (current + delta + choices.length) % choices.length });
    return (
      <button type="button" className="mb-key" data-wheel-steps=""
        title={`${choices[current].title} · 左键下一项，右键上一项`}
        aria-label={`${title} ${choices[current].label}`}
        onClick={() => choose(1)}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          choose(-1);
        }}
        onWheel={(event) => {
          if (!event.deltaY || !wheelChangesValues()) return;
          event.stopPropagation();
          const next = Math.max(0, Math.min(choices.length - 1, current + (event.deltaY < 0 ? 1 : -1)));
          if (next !== current) setBoardDisplay({ [key]: next });
        }}
      >
        {choices[current].label}
      </button>
    );
  };

  return (
    <div className="canvas-display-tools">
      <button type="button" className="mb-key" aria-pressed={settings.showCounts}
        data-off={!settings.showCounts || undefined} title="切换机器槽位的缓存数量和额定速率"
        onClick={() => setBoardDisplay({ showCounts: !settings.showCounts })}
      >{settings.showCounts ? "数量" : "速率"}</button>
      {dial("rateUnit", "机器速率单位", RATE_UNITS)}
      {dial("powerUnit", "电力显示单位", POWER_UNITS)}
    </div>
  );
}
