import type { FactoryAnnotation } from "./annotation-types";
import { GT_NODE_COLORS } from "./node-colors";

export const validColorTag = (value: unknown) => typeof value === "string" && Object.hasOwn(GT_NODE_COLORS, value);
const oneOf = (value: unknown, values: readonly string[]) => typeof value === "string" && values.includes(value);
const finitePoint = (point: FactoryAnnotation["position"] | undefined) => Number.isFinite(point?.x) && Number.isFinite(point?.y);
const dimension = (value: number | undefined) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1_000_000;

export function validAnnotation(annotation: FactoryAnnotation | undefined, id: string) {
  if (!annotation || annotation.id !== id || !oneOf(annotation.kind, ["text", "box", "arrow", "zone"]) ||
      !finitePoint(annotation.position) || !dimension(annotation.size?.width) || !dimension(annotation.size?.height) ||
      (annotation.kind === "arrow" ? !annotation.size.width && !annotation.size.height : !annotation.size.width || !annotation.size.height)) return false;
  const { style } = annotation;
  return (annotation.colorTag === undefined || validColorTag(annotation.colorTag)) &&
    (annotation.text === undefined || (typeof annotation.text === "string" && annotation.text.length <= 12000)) &&
    (annotation.fontSize === undefined || Number.isFinite(annotation.fontSize)) &&
    (annotation.arrowDirection === undefined || oneOf(annotation.arrowDirection, ["down-right", "down-left", "up-right", "up-left"])) &&
    (annotation.arrowHeads === undefined || oneOf(annotation.arrowHeads, ["end", "both"])) &&
    (annotation.arrowWidth === undefined || [1, 2, 4].includes(annotation.arrowWidth)) &&
    (annotation.points === undefined || (Array.isArray(annotation.points) && annotation.points.length <= 2000 && annotation.points.every(finitePoint))) &&
    (style === undefined || (!!style && typeof style === "object" &&
      (style.borderColor === undefined || validColorTag(style.borderColor)) &&
      (style.fillColor === undefined || validColorTag(style.fillColor)) &&
      (style.border === undefined || oneOf(style.border, ["solid", "dashed", "none"])) &&
      (style.fill === undefined || oneOf(style.fill, ["tint", "solid", "none", "paper", "dots", "grid", "graph", "ruled", "hatch"])) &&
      (style.marks === undefined || oneOf(style.marks, ["none", "dots", "grid", "graph", "ruled", "hatch"]))));
}
