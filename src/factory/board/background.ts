import { isCanvasThemeId, type CanvasThemeId } from "../../original/canvas-themes";
export const PATTERNS = ["dots", "lines", "cross", "ruled", "graph", "none"] as const;
export type CanvasPattern = (typeof PATTERNS)[number];
export type BoardBackground = { theme: CanvasThemeId; pattern: CanvasPattern };
export const DEFAULT_BACKGROUND: BoardBackground = { theme: "charcoal", pattern: "dots" };
export const PATTERN_LABELS: Record<CanvasPattern, string> = {
  dots: "圆点",
  lines: "网格线",
  cross: "十字",
  ruled: "横线",
  graph: "方格纸",
  none: "空白",
};
export function validBackground(value: unknown): value is BoardBackground {
  if (!value || typeof value !== "object") return false;
  const v = value as BoardBackground;
  return isCanvasThemeId(v.theme) && PATTERNS.includes(v.pattern);
}
