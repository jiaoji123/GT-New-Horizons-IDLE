"use client";

import { useState } from "react";
import { BoardMenu, MenuLine, MenuRow } from "../../../items/board-menu/BoardMenu";
import { GT_NODE_COLORS } from "./node-colors";
import type { FactoryAnnotation, FactoryNodeColorTag } from "./annotation-types";
import { useAnnotationActions } from "./annotation-actions";
import { arrowStyle, boxStyleWith, drawingLook } from "./drawing-look";
import { NOTE_COLOR_MENU } from "./note-model";

type View = "main" | "colour" | "fill" | "border" | "marks" | "thickness" | "heads";

const MARKS = ["none", "dots", "grid", "graph", "ruled", "hatch"] as const;
const labels = {
  fill: "填充", border: "边框", marks: "底纹", thickness: "线条粗细", heads: "箭头样式",
  tint: "淡色", solid: "实色", none: "无", dashed: "虚线",
  dots: "圆点", grid: "网格", graph: "坐标纸", ruled: "横线", hatch: "斜线",
};

/**
 * A box's or an arrow's right-click menu (docs/annotations.md), the same words and rows as the mod's. Box and zone:
 * Colour..., Fill..., Border..., Marks..., Delete. Arrow: Colour..., Thickness..., Heads..., Delete. Each "..." row
 * opens a short list with the current choice ticked.
 */
export function AnnotationMenu({
  annotation,
  x,
  y,
  onClose,
}: {
  annotation: FactoryAnnotation;
  x: number;
  y: number;
  onClose: () => void;
}) {
  const { updateAnnotation, deleteAnnotation } = useAnnotationActions();
  const [view, setView] = useState<View>("main");
  const patch = (change: Partial<FactoryAnnotation>) => () => {
    updateAnnotation(annotation.id, change);
    onClose();
  };
  const box = (change: Parameters<typeof boxStyleWith>[1]) => patch({ style: boxStyleWith(annotation, change) });
  const look = drawingLook(annotation);
  const arrow = annotation.kind === "arrow";
  const arrowLook = arrowStyle(annotation);
  const thick = Math.round(arrowLook.width);

  if (view === "colour") {
    const current = annotation.colorTag ?? "yellow";
    return (
      <BoardMenu x={x} y={y} label="颜色" title="颜色" onClose={onClose}>
        {NOTE_COLOR_MENU.map(([tag, name]) => (
          <MenuRow key={tag} label={name} swatch={GT_NODE_COLORS[tag]?.swatch} checked={tag === current} onClick={patch(recolour(annotation, tag))} />
        ))}
      </BoardMenu>
    );
  }
  if (view !== "main") {
    return (
      <BoardMenu x={x} y={y} label={labels[view]} title={labels[view]} onClose={onClose}>
        {view === "fill"
          ? (["tint", "solid", "none"] as const).map((fill) => (
              <MenuRow key={fill} label={labels[fill]} checked={look.surface === fill} onClick={box({ fill })} />
            ))
          : null}
        {view === "border"
          ? (["solid", "dashed", "none"] as const).map((border) => (
              <MenuRow
                key={border}
                label={border === "solid" ? "实线" : labels[border]}
                checked={look.border === border}
                onClick={box({ border })}
              />
            ))
          : null}
        {view === "marks"
          ? MARKS.map((marks) => (
              <MenuRow key={marks} label={labels[marks]} checked={look.marks === marks} onClick={box({ marks })} />
            ))
          : null}
        {view === "thickness"
          ? ([[1, "细"], [2, "标准"], [4, "粗"]] as const).map(([value, name]) => (
              <MenuRow key={value} label={name} checked={thick === value} onClick={patch({ arrowWidth: value })} />
            ))
          : null}
        {view === "heads" ? (
          <>
            <MenuRow label="单向" checked={!arrowLook.both} onClick={patch({ arrowHeads: "end" })} />
            <MenuRow label="双向" checked={arrowLook.both} onClick={patch({ arrowHeads: "both" })} />
          </>
        ) : null}
      </BoardMenu>
    );
  }

  return (
    <BoardMenu x={x} y={y} label={arrow ? "箭头" : "方框"} onClose={onClose}>
      <MenuRow label="颜色…" onClick={() => setView("colour")} />
      {arrow ? (
        <>
          <MenuRow label="粗细…" onClick={() => setView("thickness")} />
          <MenuRow label="箭头样式…" onClick={() => setView("heads")} />
        </>
      ) : (
        <>
          <MenuRow label="填充…" onClick={() => setView("fill")} />
          <MenuRow label="边框…" onClick={() => setView("border")} />
          <MenuRow label="底纹…" onClick={() => setView("marks")} />
        </>
      )}
      <MenuLine />
      <MenuRow
        label={arrow ? "删除箭头" : annotation.kind === "zone" ? "删除区域" : "删除方框"}
        danger
        onClick={() => {
          deleteAnnotation(annotation.id);
          onClose();
        }}
      />
    </BoardMenu>
  );
}

/** One colour for the whole drawing: the tag, with any separate border or fill colour let go. */
export function recolour(annotation: FactoryAnnotation, tag: FactoryNodeColorTag): Partial<FactoryAnnotation> {
  if (!annotation.style) return { colorTag: tag };
  const rest = { ...annotation.style };
  delete rest.borderColor;
  delete rest.fillColor;
  delete rest.fillTheme;
  return { colorTag: tag, style: rest };
}
