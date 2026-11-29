import { useLayoutEffect, useRef } from "react";
import { MachineTemplateCode } from "./MachineTemplateCode";

type Mode = "layout" | "css" | "source";
export function MachineTemplateLayoutCode({ target, label, empty, code, update, error, mode, setMode, selector, jump }: {
  target: string; label: string; empty: boolean; code: string; update: (code: string) => void; error?: string;
  mode: Mode; setMode: (mode: Mode) => void; selector: string; jump: number;
}) {
  const editor = useRef<HTMLTextAreaElement>(null);
  const highlight = useRef<HTMLDivElement>(null);
  const lines = code.split("\n");
  const appearance = lines.findIndex((line) => /^  "appearance"\s*:/.test(line));
  const start = mode === "css" ? lines.findIndex((line) => line.trim() === selector + " {")
    : lines.findIndex((line, index) => index > appearance && line.trimStart().startsWith(JSON.stringify(target) + ":"));
  const end = start < 0 || lines[start].includes("{}") ? start : lines.findIndex((line, index) =>
    index > start && (mode === "css" ? line.trim() === "}" : /^    }[,]?$/.test(line)));
  const sync = (input: HTMLTextAreaElement) => {
    if (highlight.current) highlight.current.scrollTop = input.scrollTop;
  };

  useLayoutEffect(() => {
    const input = editor.current;
    if (!input || start < 0) return;
    input.scrollTop = Math.max(0, (start - 2) * 18);
    sync(input);
  }, [target, mode, jump]);

  return <section className="machine-template-code" aria-label="卡片代码">
    <div className="machine-template-actions">
      <strong>卡片代码</strong>
      <button type="button" aria-pressed={mode === "css"} onClick={() => setMode("css")}>实时样式 CSS</button>
      <button type="button" aria-pressed={mode === "layout"} onClick={() => setMode("layout")}>布局代码 JSON</button>
      <button type="button" aria-pressed={mode === "source"} onClick={() => setMode("source")}>组件源码</button>
      <span>{label}{start >= 0 && mode !== "source" ? " · 第 " + (start + 1) + " 行" : ""}</span>
    </div>
    {mode === "source" ? <MachineTemplateCode key={target} jump={jump} target={target} label={label} empty={empty} /> :
      <div className="machine-template-live-code">
        <div className="machine-template-code-highlight" ref={highlight} aria-hidden>
          {lines.map((_, index) => <div key={index} data-current={start >= 0 && index >= start && index <= Math.max(start, end) || undefined} />)}
        </div>
        <textarea ref={editor} value={code} onChange={(event) => update(event.currentTarget.value)}
          onScroll={(event) => sync(event.currentTarget)} spellCheck={false} wrap="off"
          aria-label={mode === "css" ? "可编辑样式 CSS" : "可编辑布局代码 JSON"} aria-invalid={!!error} />
      </div>}
    {mode !== "source" && error && <p role="status">{error}。预览保留上一次有效的布局。</p>}
  </section>;
}
