import { useCallback, useContext } from "react";
import { useReactFlow } from "@xyflow/react";
import { LanGuestActions } from "../../../lan/guest-actions";
import type { BoardNode } from "../node-types";
import type { FactoryAnnotation } from "./annotation-types";

export function useAnnotationActions() {
  const locked = !!useContext(LanGuestActions);
  const { updateNode, deleteElements } = useReactFlow<BoardNode>();
  const updateAnnotation = useCallback((id: string, change: Partial<FactoryAnnotation>) => {
    if (locked) return;
    updateNode(id, (node) => node.type !== "annotation" ? {} : {
      position: change.position ?? node.position,
      data: { ...node.data, annotation: { ...node.data.annotation, ...change } },
    });
  }, [locked, updateNode]);
  const deleteAnnotation = useCallback((id: string) => {
    if (!locked) void deleteElements({ nodes: [{ id }] });
  }, [locked, deleteElements]);
  return { updateAnnotation, deleteAnnotation, locked };
}
