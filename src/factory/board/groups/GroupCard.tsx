import { createContext, useContext, useEffect, useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { Handle, Position, useReactFlow, type NodeProps } from "@xyflow/react";
import { ResourceArt } from "../../../items/ResourceArt";
import { resourceLabel, type IndexedResource } from "../../../items/types";
import { LanGuestActions } from "../../../lan/guest-actions";
import { mixHex } from "../../../original/clean/colors";
import type { Wire } from "../../wires/model";
import { collectTrashSinks, summarizePack } from "../../packs/pack-core";
import { loadResource } from "../../machines/useMachinePicture";
import { CardTitle, editCardTitle } from "../CardTitle";
import type { BoardNode } from "../node-types";
import { displayRate, useBoardDisplay } from "../display-settings";
import { groupInput, groupMembers, groupMinimum, groupOutput, groupStrip, groupSummaryWidth, groupSwatch, nodeSize,
  type GroupNode } from "./group-model";
import "./group.css";

export const GroupCanvas = createContext<{ nodes: readonly BoardNode[]; edges: readonly Wire[] }>({ nodes: [], edges: [] });
const sides = ["n", "e", "s", "w", "nw", "ne", "sw", "se"] as const;
type Frame = { x: number; y: number; width: number; height: number };

function FlowCell({ kind, id, rate }: { kind: "item" | "fluid"; id: string; rate: number }) {
  const { rateUnit } = useBoardDisplay();
  const [indexed, setIndexed] = useState<IndexedResource>();
  useEffect(() => {
    let live = true;
    void loadResource(kind, id).then((resource) => { if (live) setIndexed(resource); }).catch(() => {});
    return () => { live = false; };
  }, [kind, id]);
  const resource = indexed?.id === id && indexed.kind === kind ? indexed : { id, kind, recipeCount: 0 };
  const rateLabel = displayRate(rate, rateUnit, kind === "fluid");
  return <><ResourceArt resource={resource} iconPixelSize={16} />
    <span title={resourceLabel(resource)}>{resourceLabel(resource)} {rateLabel.text} {rateLabel.unit}</span></>;
}

export function GroupCard({ id, data, selected }: NodeProps<GroupNode>) {
  const guest = useContext(LanGuestActions);
  const flow = useReactFlow<BoardNode, Wire>();
  const [preview, setPreview] = useState<Frame>();
  const { nodes, edges } = useContext(GroupCanvas);
  const family = useMemo(() => groupMembers(nodes, [id]), [nodes, id]);
  const members = useMemo(() => nodes.filter((node) => family.has(node.id)), [nodes, family]);
  const machines = members.reduce((sum, node) => sum + (node.type === "machine"
    ? node.data.aePatterns?.copies ?? node.data.importedCopies ?? 1
    : node.type === "pack" ? node.data.pack.machines : 0), 0);
  const summary = useMemo(() => {
    if (!data.collapsed) return;
    const { euT, flows } = summarizePack(members, collectTrashSinks(members, edges), { useRunningRound: true });
    return { euT, inputs: flows.filter((flow) => flow.direction === "input"), outputs: flows.filter((flow) => flow.direction === "output") };
  }, [data.collapsed, edges, members]);

  function resize(side: string, event: PointerEvent<HTMLDivElement>) {
    if (guest || event.button !== 0) return;
    const node = flow.getNode(id);
    if (node?.type !== "group-frame") return;
    event.stopPropagation();
    event.preventDefault();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const at = (x: number, y: number) => flow.screenToFlowPosition({ x, y });
    const start = at(event.clientX, event.clientY);
    const initial = { ...node.position, width: data.width, height: data.height };
    const members = nodes.filter((entry) => entry.groupId === id);
    const bounds = members.reduce((result, member) => {
      const size = nodeSize(member);
      return { left: Math.min(result.left, member.position.x - 10), top: Math.min(result.top, member.position.y - 30),
        right: Math.max(result.right, member.position.x + size.width + 10),
        bottom: Math.max(result.bottom, member.position.y + size.height + 10) };
    }, { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
    let latest = initial;
    const move = (pointer: globalThis.PointerEvent) => {
      const point = at(pointer.clientX, pointer.clientY);
      const dx = Math.round(point.x - start.x), dy = Math.round(point.y - start.y);
      const right = initial.x + initial.width, bottom = initial.y + initial.height;
      const x = side.includes("w") ? Math.min(initial.x + dx, right - groupMinimum.width, bounds.left) : initial.x;
      const y = side.includes("n") ? Math.min(initial.y + dy, bottom - groupMinimum.height, bounds.top) : initial.y;
      latest = { x, y,
        width: (side.includes("e") ? Math.max(right + dx, initial.x + groupMinimum.width, bounds.right) : right) - x,
        height: (side.includes("s") ? Math.max(bottom + dy, initial.y + groupMinimum.height, bounds.bottom) : bottom) - y };
      setPreview({ ...latest, x: x - initial.x, y: y - initial.y });
    };
    const finish = (pointer: globalThis.PointerEvent) => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", finish);
      target.removeEventListener("pointercancel", finish);
      setPreview(undefined);
      if (pointer.type !== "pointercancel" && latest !== initial)
        flow.updateNode(id, { position: { x: latest.x, y: latest.y },
          data: { ...data, width: latest.width, height: latest.height } });
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", finish);
    target.addEventListener("pointercancel", finish);
  }

  const color = groupSwatch(data.color);
  const style = {
    width: data.collapsed ? groupSummaryWidth : preview?.width ?? data.width,
    height: data.collapsed ? undefined : preview?.height ?? data.height,
    transform: preview ? `translate(${preview.x}px, ${preview.y}px)` : undefined,
    "--cg-body": color + "14", "--cg-c": color, "--cg-border": mixHex("#141414", color, 0.6),
    "--cg-strip": mixHex(color, "#23252a", 0.3), "--cg-strip-h": groupStrip + "px",
    "--cg-key": "14px", "--cg-key-inset": "3px", "--cg-text-inset": "6px",
    "--cg-grip": "4px", "--cg-line-h": "14px", "--cg-row-h": "20px", "--cg-pad": "4px",
  } as CSSProperties;

  return <div className={data.collapsed ? "cg-sum" : "cg-frame"} data-factory-group={id}
    data-selected={selected || undefined} style={style}>
    {!data.collapsed && <div className="cg-floor" />}
    {data.collapsed && <>
      <Handle id={groupInput} type="target" position={Position.Left} className="cg-anchor" isConnectable={false} />
      <Handle id={groupOutput} type="source" position={Position.Right} className="cg-anchor" isConnectable={false} />
    </>}
    <div className="cg-strip" onDoubleClick={(event) => {
      if (guest || (event.target as Element).closest("input,button")) return;
      editCardTitle(id, data.title);
    }}>
      <CardTitle id={id}>{data.title}</CardTitle>
      {!data.collapsed && <span className="cg-muted">{machines} 台机器</span>}
      <button className="cg-key nodrag nopan" type="button" data-plus={data.collapsed || undefined}
        aria-label={data.collapsed ? "展开分组" : "折叠分组"} disabled={!!guest}
        onClick={(event) => {
          event.stopPropagation();
          flow.setNodes((current) => current.map((node) => node.id === id ? { ...node,
            data: { ...node.data, collapsed: !data.collapsed } } as BoardNode :
            family.has(node.id) && node.selected ? { ...node, selected: false } : node));
        }} />
    </div>
    {summary ? <>
      <div className="cg-line">{machines} 台机器{summary.euT ? ` · ${summary.euT.toLocaleString()} EU/t` : ""}</div>
      <div className="cg-rows">
        {!summary.inputs.length && !summary.outputs.length && <div className="cg-cell cg-empty">没有净输入或输出</div>}
        {(["inputs", "outputs"] as const).flatMap((side) => summary[side].map(({ resourceId, resourceKind, rate }, index) =>
          <div key={side + ":" + resourceKind + ":" + resourceId} className={`cg-cell ${side === "inputs" ? "cg-in" : "cg-out"}`}
            style={{ gridRow: index + 1 }}>
            <FlowCell kind={resourceKind} id={resourceId} rate={rate} />
          </div>))}
      </div>
    </> : !guest && sides.map((side) => <div key={side} className="cg-grip nodrag nopan" data-side={side}
      onPointerDown={(event) => resize(side, event)} />)}
  </div>;
}
