import type { NodeProps } from "@xyflow/react";
import { ANNOTATION_DRAG_HANDLE_CLASS, type AnnotationFlowNode, type FactoryAnnotation } from "./annotation-types";
import { StickyNote } from "./StickyNote";
import { CleanDrawing } from "./CleanDrawing";
import { newStickyNote } from "./note-model";

export type AnnotationKind = "text" | "box" | "arrow";
const labels = { text: "便签", box: "方框", arrow: "箭头" } as const;

export function createAnnotation(kind: AnnotationKind, position: FactoryAnnotation["position"]): AnnotationFlowNode {
  const id = crypto.randomUUID();
  const annotation: FactoryAnnotation = kind === "text" ? { ...newStickyNote(position), id } : {
    id, kind, position, colorTag: "azure",
    size: kind === "box" ? { width: 200, height: 140 } : { width: 160, height: 0 },
  };
  return { id, type: "annotation", position, data: { title: labels[kind], annotation }, selected: true };
}

export function annotationPresentation(node: AnnotationFlowNode): Partial<AnnotationFlowNode> {
  const { kind, size } = node.data.annotation;
  return {
    dragHandle: kind === "text" ? undefined : "." + ANNOTATION_DRAG_HANDLE_CLASS,
    style: { width: Math.max(1, size.width), height: Math.max(1, size.height),
      pointerEvents: kind === "text" ? undefined : "none" },
    zIndex: kind === "text" ? -1 : -4,
  };
}

export function AnnotationCard(props: NodeProps<AnnotationFlowNode>) {
  return props.data.annotation.kind === "text" ? <StickyNote {...props} /> : <CleanDrawing {...props} />;
}
