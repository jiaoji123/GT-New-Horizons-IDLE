import {
  memo, useLayoutEffect, useRef, useState, type ComponentType,
} from "react";
import { useStoreApi, useUpdateNodeInternals, type Node, type NodeProps } from "@xyflow/react";
import { isWiringConnection } from "../connection-drag";
import "./card-shell.css";

export const CARD_VISIBILITY_EVENT = "fzgtnh:card-visibility";
export const CARD_GLANCE_ATTRIBUTE = "data-lightweight-card";
const measureQueues = new Map<() => unknown, { update: (ids: string[]) => void; ids: Set<string> }>();
let measureFrame = 0;
let checkedAt = -1;
let dialogOpen = false;
function hasOpenCardDialog() {
  const frame = Math.floor(performance.now() / 16);
  if (frame !== checkedAt) {
    checkedAt = frame;
    dialogOpen = !!document.querySelector('dialog[open], [role="dialog"]:not([hidden]), .chest-overlay, .ae-overlay, .cm-menu');
  }
  return dialogOpen;
}

// Keep each ReactFlow instance's geometry refresh together, even across canvas switches.
function queueMeasure(key: () => unknown, id: string, update: (ids: string[]) => void) {
  const entry = measureQueues.get(key) ?? { update, ids: new Set<string>() };
  entry.ids.add(id);
  measureQueues.set(key, entry);
  if (measureFrame) return;
  measureFrame = requestAnimationFrame(() => {
    measureFrame = 0;
    for (const { update: refresh, ids } of measureQueues.values()) refresh([...ids]);
    measureQueues.clear();
  });
}

export function withOffscreenShell<N extends Node>(
  Card: ComponentType<NodeProps<N>>,
  keepMounted: (props: NodeProps<N>) => boolean = () => false,
  glance?: { Card: ComponentType<NodeProps<N>>; supports: (props: NodeProps<N>) => boolean },
) {
  return memo(function VirtualizedCard(props: NodeProps<N>) {
    const store = useStoreApi();
    const update = useUpdateNodeInternals();
    const anchor = useRef<HTMLSpanElement>(null);
    const [phase, setPhase] = useState<0 | 1 | 2>(2);
    useLayoutEffect(() => {
      const wrapper = anchor.current?.closest(".react-flow__node");
      if (!wrapper) return;
      const sync = () => setPhase(wrapper.hasAttribute("data-offscreen-card") ? 0 :
        wrapper.hasAttribute(CARD_GLANCE_ATTRIBUTE) ? 1 : 2);
      wrapper.addEventListener(CARD_VISIBILITY_EVENT, sync);
      sync();
      return () => wrapper.removeEventListener(CARD_VISIBILITY_EVENT, sync);
    }, []);

    const internal = phase !== 2 ? store.getState().nodeLookup.get(props.id) : undefined;
    const width = internal?.measured?.width;
    const height = internal?.measured?.height;
    const wasShell = useRef(false);
    // Keep in-use cards alive: their dialogs, name editing and in-flight transfers own local state.
    // Only inspect DOM when a full card is about to be released.
    const canGlance = phase === 1 && !!glance?.supports(props);
    const wantsShell = phase === 0 || canGlance;
    const busy = wantsShell && !wasShell.current && (
      !!anchor.current?.closest(".react-flow__node")?.contains(document.activeElement) ||
      isWiringConnection() || hasOpenCardDialog()
    );
    const shell = wantsShell && !props.selected && !props.dragging &&
      !!width && !!height && !keepMounted(props) && !busy;
    useLayoutEffect(() => {
      if (wasShell.current && !shell) queueMeasure(store.getState, props.id, update);
      wasShell.current = shell;
    }, [props.id, shell, update, store]);
    const handles = internal?.internals.handleBounds;
    return <>
      <span ref={anchor} hidden />
      {shell ? (
        <div className={canGlance ? "virtual-glance-shell" : "virtual-offscreen-shell"}
          style={{ position: "relative", width, height }} data-virtual-card={canGlance ? "glance" : "far"}>
          {canGlance && glance && <glance.Card {...props} />}
          <HandleMarkers handles={handles} />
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
