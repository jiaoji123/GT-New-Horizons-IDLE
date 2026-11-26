import {
  memo, useLayoutEffect, useRef, useState, type ComponentType,
} from "react";
import { useStoreApi, useUpdateNodeInternals, type Node, type NodeProps } from "@xyflow/react";

export const CARD_VISIBILITY_EVENT = "fzgtnh:card-visibility";

const measureIds = new Set<string>();
let measureFrame = 0;

// Batch the handle refresh when several cards come back into view together.
function queueMeasure(id: string, update: (ids: string[]) => void) {
  measureIds.add(id);
  if (measureFrame) return;
  measureFrame = requestAnimationFrame(() => {
    measureFrame = 0;
    const ids = [...measureIds];
    measureIds.clear();
    update(ids);
  });
}

export function withOffscreenShell<N extends Node>(
  Card: ComponentType<NodeProps<N>>,
  keepMounted: (props: NodeProps<N>) => boolean,
) {
  return memo(function VirtualizedCard(props: NodeProps<N>) {
    const store = useStoreApi();
    const update = useUpdateNodeInternals();
    const anchor = useRef<HTMLSpanElement>(null);
    const [outside, setOutside] = useState(false);
    useLayoutEffect(() => {
      const wrapper = anchor.current?.closest(".react-flow__node");
      if (!wrapper) return;
      const sync = () => setOutside(wrapper.hasAttribute("data-offscreen-card"));
      wrapper.addEventListener(CARD_VISIBILITY_EVENT, sync);
      sync();
      return () => wrapper.removeEventListener(CARD_VISIBILITY_EVENT, sync);
    }, []);

    const internal = outside ? store.getState().nodeLookup.get(props.id) : undefined;
    const width = internal?.measured?.width;
    const height = internal?.measured?.height;
    const shell = outside && !props.selected && !props.dragging && !!width && !!height && !keepMounted(props);
    const wasShell = useRef(false);
    useLayoutEffect(() => {
      if (wasShell.current && !shell) queueMeasure(props.id, update);
      wasShell.current = shell;
    }, [props.id, shell, update]);

    const handles = internal?.internals.handleBounds;
    return <>
      <span ref={anchor} hidden />
      {shell ? (
        <div aria-hidden style={{ position: "relative", width, height, pointerEvents: "none" }}>
          {(["source", "target"] as const).flatMap((type) =>
            (handles?.[type] ?? []).map(({ id, position, x, y, width, height }, index) =>
              <span
                key={`${type}:${index}`}
                className={type}
                data-handleid={id ?? undefined}
                data-handlepos={position}
                style={{ position: "absolute", left: x, top: y, width, height }}
              />,
            ),
          )}
        </div>
      ) : <Card {...props} />}
    </>;
  });
}
