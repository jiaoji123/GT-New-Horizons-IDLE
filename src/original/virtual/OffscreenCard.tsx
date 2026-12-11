import {
  memo, useLayoutEffect, useRef, useState, type ComponentType,
} from "react";
import { useStoreApi, type Node, type NodeProps } from "@xyflow/react";
import { useBatchedNodeInternals } from "./batched-node-internals";
import "./card-shell.css";

export const CARD_VISIBILITY_EVENT = "fzgtnh:card-visibility";
export const CARD_GLANCE_ATTRIBUTE = "data-lightweight-card";
let checkedAt = -1;
let dialogOpen = false;
export function hasOpenCardDialog() {
  const frame = Math.floor(performance.now() / 16);
  if (frame !== checkedAt) {
    checkedAt = frame;
    dialogOpen = !!document.querySelector('dialog[open], [role="dialog"]:not([hidden]), .chest-overlay, .ae-overlay, .cm-menu');
  }
  return dialogOpen;
}

export function withOffscreenShell<N extends Node>(
  Card: ComponentType<NodeProps<N>>,
  keepMounted: (props: NodeProps<N>) => boolean = () => false,
  glance?: { Card: ComponentType<NodeProps<N>>; supports: (props: NodeProps<N>) => boolean },
) {
  return memo(function VirtualizedCard(props: NodeProps<N>) {
    const store = useStoreApi();
    const update = useBatchedNodeInternals();
    const anchor = useRef<HTMLSpanElement>(null);
    const [{ phase }, setPhase] = useState<{phase:0|1|2}>({phase:2});
    useLayoutEffect(() => {
      const wrapper = anchor.current?.closest(".react-flow__node");
      if (!wrapper) return;
      const sync = () => setPhase({phase:wrapper.hasAttribute("data-offscreen-card") ? 0 :
        wrapper.hasAttribute(CARD_GLANCE_ATTRIBUTE) ? 1 : 2});
      wrapper.addEventListener(CARD_VISIBILITY_EVENT, sync);
      sync();
      return () => wrapper.removeEventListener(CARD_VISIBILITY_EVENT, sync);
    }, []);

    const internal = phase !== 2 ? store.getState().nodeLookup.get(props.id) : undefined;
    const width = internal?.measured?.width;
    const height = internal?.measured?.height;
    const wasShell = useRef(false);
    // The visibility controller pins focused, dragged and otherwise in-use cards.

    const canGlance = phase === 1 && !!glance?.supports(props);
    const wantsShell = phase === 0 || canGlance;
    const shell = wantsShell &&
      !!width && !!height && !keepMounted(props);
    useLayoutEffect(() => {
      if (wasShell.current && !shell) update(props.id);
      wasShell.current = shell;
      const wrapper = anchor.current?.closest(".react-flow__node");
      wrapper?.toggleAttribute("data-virtual-far", shell && phase === 0);
      wrapper?.toggleAttribute("data-virtual-shell", shell);
      return () => { wrapper?.removeAttribute("data-virtual-far"); wrapper?.removeAttribute("data-virtual-shell"); };
    }, [props.id, phase, shell, update]);
    const handles = internal?.internals.handleBounds;
    return <>
      <span ref={anchor} hidden />
      {shell ? (
        <div className={canGlance ? "virtual-glance-shell card-drag" : "virtual-offscreen-shell"}
          style={{ position: "relative", width, height }} data-virtual-card={canGlance ? "glance" : "far"}>
          {canGlance && glance && <glance.Card {...props} />}
          {canGlance && <HandleMarkers handles={handles} />}
        </div>
      ) : <Card {...props} />}
    </>;
  });
}

type Marker = { id?: string | null; position: string; x: number; y: number; width: number; height: number };
const HandleMarkers = memo(function HandleMarkers({handles}: {handles?: {source?: readonly Marker[] | null; target?: readonly Marker[] | null}}) {
  return <div className="virtual-handle-markers" aria-hidden>
    {(["source", "target"] as const).flatMap((type) => (handles?.[type] ?? []).map(({id,position,x,y,width,height},index) =>
      <span key={`${type}:${index}`} className={type} data-handleid={id??undefined} data-handlepos={position}
        style={{position:"absolute",left:x,top:y,width,height}}/>))}
  </div>;
});
