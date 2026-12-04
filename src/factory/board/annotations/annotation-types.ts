import type { Node } from "@xyflow/react";

export type FactoryNodeColorTag =
  | "white"
  | "orange"
  | "magenta"
  | "light_blue"
  | "yellow"
  | "lime"
  | "pink"
  | "gray"
  | "light_gray"
  | "cyan"
  | "purple"
  | "blue"
  | "brown"
  | "green"
  | "red"
  | "black"
  // The app's own ink, offered as paint: the alarm red, the warning amber,
  // the output emerald, the product blue, and the two card greys.
  | "scarlet"
  | "amber"
  | "emerald"
  | "azure"
  | "steel"
  | "onyx";

export type FactoryAnnotationKind = "box" | "arrow" | "text" | "zone" | "image";

export type FactoryAnnotationArrowDirection = "down-right" | "down-left" | "up-right" | "up-left";

export type FactoryAnnotationBorderStyle = "solid" | "dashed" | "none";

/**
 * How strongly a box/zone paints its surface: a faint wash, opaque, or not at
 * all. The surface COLOUR is separate (`fillColor` for a dye, `fillTheme` for
 * a textured paper), and the marks drawn over it are separate again
 * (`marks`) - three orthogonal choices.
 *
 * The extra tokens are legacy spellings still accepted on read: a mark token
 * here means a tint surface wearing that mark.
 */
export type FactoryAnnotationFillStyle =
  | "tint"
  | "solid"
  | "none"
  | "paper"
  | "dots"
  | "grid"
  | "graph"
  | "ruled"
  | "hatch";

/** The marks a box/zone draws over its surface: the board's own vocabulary. */
export type FactoryAnnotationMarks = "none" | "dots" | "grid" | "graph" | "ruled" | "hatch";

/**
 * How a box, zone or image is dressed. Every field optional: absent means the
 * classic look (solid border and faint tint, both in `colorTag`). Border and
 * fill colours fall back to `colorTag`, which keeps the paint tool working on
 * styled shapes.
 */
export interface FactoryAnnotationStyle {
  border?: FactoryAnnotationBorderStyle;
  borderColor?: FactoryNodeColorTag;
  fill?: FactoryAnnotationFillStyle;
  fillColor?: FactoryNodeColorTag;
  /**
   * A textured paper as the surface instead of a dye: one of the canvas
   * theme ids. Set from the fill colour popover alongside the dyes; wins
   * over `fillColor` while present.
   */
  fillTheme?: string;
  /** Marks drawn over the surface; absent = none. */
  marks?: FactoryAnnotationMarks;
}

export interface FactoryAnnotation {
  id: string;
  kind: FactoryAnnotationKind;
  colorTag?: FactoryNodeColorTag;
  text?: string;
  position: {
    x: number;
    y: number;
  };
  size: {
    width: number;
    height: number;
  };
  /** Arrow only: which corners of the bounding box the arrow connects (tail → head). */
  arrowDirection?: FactoryAnnotationArrowDirection;
  /** Arrow only: a head at the end only (default) or at both ends. */
  arrowHeads?: "end" | "both";
  /** Arrow only: the line's thickness in the mod's board px (1 thin, 2 normal and default, 4 thick). */
  arrowWidth?: number;
  /**
   * Zone only: the outline's vertices, in order, relative to `position`.
   * Drawn as a closed loop; `position`/`size` stay the bounding box so the
   * board can frame and drag it like any other annotation.
   */
  points?: Array<{ x: number; y: number }>;
  /** Text only: font size in px. Resizing the box changes only the wrap width. */
  fontSize?: number;
  /** Image only: where the picture lives (an uploaded, hosted URL). */
  imageUrl?: string;
  /** Box/zone/image: border and fill dressing. Absent = the classic look. */
  style?: FactoryAnnotationStyle;
}

export const ANNOTATION_DRAG_HANDLE_CLASS = "board-drawing-drag";
export type AnnotationFlowNode = Node<{ title: string; annotation: FactoryAnnotation }, "annotation">;
