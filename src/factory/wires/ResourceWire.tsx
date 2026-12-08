import { WorldHatchTopology } from "../board/world-nodes";
import { loadItemResource } from "../machines/useMachinePicture";
import { isSmelteryDrain } from "../smeltery/ports";
import { CROP_FIELD_SOURCE } from "../agriculture/breeding/crop-manager";
import { resourceLabel, type IndexedResource } from "../../items/types";
import { LanGuestActions } from "../../lan/guest-actions";
import { displayPower, powerText, useBoardDisplay } from "../board/display-settings";
import { findConnectionSnap, isPointOverCard } from "./snap";
import { memo, useContext, useMemo, useRef, useState, useEffect, useSyncExternalStore } from "react";
import {
  getSmoothStepPath,
  BaseEdge,
  useReactFlow,
  type EdgeProps,
  type ConnectionLineComponentProps,
  Position,
} from "@xyflow/react";
import { FlowEdgeLabelPortal } from "../../original/virtual/flow-portals";
import { edgeCasingWidth } from "../../original/edge-geometry";
import {
  getRouteArrows,
  getPointAtPolylineRatio,
  polylineArcPositionOf,
  brightenHexColor,
  darkenHexColor,
} from "../../original/wire-drawing";
import { useWireVisible } from "./WireVisibility";
import { useWireRoutes, clearWaypoint } from "./routes";
import { PART_BUILDER_PORT, PATTERN_CHEST_PORT, CRAFTING_STATION_PORT, isPatternChestWire, readPort, rateFactors, type Wire } from "./model";
import { electricInput, electricOutput } from "../energy/power-devices";
import { usePowerFlow } from "../energy/network-status";
import { getPublishedNodeDetailLevel, NODE_DETAIL_FULL, subscribeNodeDetailLevel } from "../../original/node-detail";
import type { BoardNode } from "../board/node-types";
import { groupInput, groupOutput } from "../board/groups/group-model";
let lastRemoval = 0;
/** A straight route drawn as a yellow zigzag for power: the wave is what makes an EU line read as electricity. */
function wavyPath(points: Array<{ x: number; y: number }>, amplitude = 3.2, step = 9): string {
  if (points.length < 2) return "";
  let total = 0;
  for (let i = 1; i < points.length; i++)
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  if (!Number.isFinite(total)) return "";
  step = Math.max(step, total / 1024);
  let d = `M${points[0].x} ${points[0].y}`,
    phase = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dy = b.y - a.y,
      length = Math.hypot(dx, dy);
    if (length < 0.5) continue;
    const nx = -dy / length,
      ny = dx / length,
      count = Math.max(1, Math.ceil(length / step));
    for (let j = 1; j <= count; j++) {
      const t = j / count,
        offset = (phase + j) % 2 === 0 ? amplitude : -amplitude;
      d += `L${a.x + dx * t + nx * offset} ${a.y + dy * t + ny * offset}`;
    }
    phase += count;
  }
  const last = points[points.length - 1];
  return `${d}L${last.x} ${last.y}`;
}
export const ResourceWire = memo(function ResourceWire(props: EdgeProps<Wire>) {
  const visible = useWireVisible(props.id);
  const { hiddenWires } = useBoardDisplay();
  const { getNode } = useReactFlow<BoardNode, Wire>();
  if (props.sourceHandleId === groupOutput || props.targetHandleId === groupInput) {
    if (!visible && !props.selected) return null;
    const [path] = getSmoothStepPath(props);
    return <BaseEdge id={props.id} path={path} style={{ stroke: props.data?.paused ? "#d65c5c" : "#8797ae", strokeWidth: 2 }} />;
  }
  if (hiddenWires.length) {
    const source = readPort(getNode(props.source), props.sourceHandleId);
    const target = readPort(getNode(props.target), props.targetHandleId);
    const kind = source?.resource.kind ?? target?.resource.kind;
    if (hiddenWires.some((entry) => entry === kind)) return null;
  }
  return visible || props.selected ? <DrawnResourceWire {...props} /> : null;
});
const DrawnResourceWire = memo(function DrawnResourceWire(props: EdgeProps<Wire>) {
  const { id, data, source, sourceHandleId, selected } = props;
  const cropLink = sourceHandleId === CROP_FIELD_SOURCE;
  const patternLink = props.targetHandleId === PART_BUILDER_PORT;
  const stationLink = patternLink || props.targetHandleId === CRAFTING_STATION_PORT;
  const dashed = cropLink || stationLink || data?.awaitingDevice ? "10 8" : undefined;
  const powerFlow = usePowerFlow(id);
  const { powerUnit } = useBoardDisplay();
  const { getNode, updateEdgeData, screenToFlowPosition, setEdges } = useReactFlow<
    BoardNode,
    Wire
  >();
  const { routes, obstacles, preview } = useWireRoutes(),
    route = routes.get(id);
  const [hover, setHover] = useState(false),
    [draft, setDraft] = useState<{ x: number; y: number }[]>();
  const transportId = data?.transport?.resource.id;
  const [transportDetails, setTransportDetails] = useState<IndexedResource>();
  useEffect(() => {
    if (!hover || !transportId) return;
    let active = true;
    void loadItemResource(transportId).then((resource) => {
      if (active) setTransportDetails(resource);
    }, () => {});
    return () => { active = false; };
  }, [hover, transportId]);
  const transportName = data?.transport
    ? resourceLabel(transportDetails?.id === transportId ? transportDetails : data.transport.resource)
    : "";
  const press = useRef<{ index: number; at: number } | undefined>(undefined);
  const drag = useRef<number | null>(null);
  useEffect(() => {
    if (!hover) return;
    const rows = [
      [source, sourceHandleId],
      [props.target, props.targetHandleId],
    ].flatMap(([node, handle]) => {
      if (!node || !handle) return [];
      const row = document
        .querySelector(
          `.react-flow__node[data-id="${CSS.escape(node)}"] .react-flow__handle[data-handleid="${CSS.escape(handle)}"]`,
        )
        ?.closest(".cc-row");
      if (row) {
        row.setAttribute("data-lit", "");
        return [row];
      }
      return [];
    });
    return () => {
      for (const row of rows) row.removeAttribute("data-lit");
    };
  }, [hover, source, sourceHandleId, props.target, props.targetHandleId]);
  const detail = useSyncExternalStore(subscribeNodeDetailLevel, getPublishedNodeDetailLevel);
  const detailed = !preview && (detail === NODE_DETAIL_FULL || hover || selected || draft !== undefined);
  const sourceNode = getNode(source);
  const resource = readPort(sourceNode, sourceHandleId)?.resource;
  let powerTier: number | undefined;
  if (detailed && powerUnit && resource?.kind === "power") {
    const targetNode = getNode(props.target);
    const sourceTier = sourceNode?.type === "power" ? sourceNode.data.tier
      : sourceNode?.type === "machine" ? electricOutput(sourceNode)?.tier : undefined;
    const targetTier = targetNode?.type === "power" ? targetNode.data.tier
      : targetNode?.type === "machine" ? electricInput(targetNode)?.tier : undefined;
    powerTier = sourceTier ?? targetTier;
  }
  const power = resource?.kind === "power";
  const rawColor = resource?.dominantColor;
  const color = cropLink ? "#88c78b" : stationLink ? "#e6c676" : power
    ? /过压|电压不匹配/.test(powerFlow.problem)
      ? "#ef4444"
      : "#f5c542"
    : rawColor && /^#[a-f0-9]{6}$/i.test(rawColor)
      ? rawColor
      : "#94b4cc";
  const path = route?.path || getSmoothStepPath(props)[0],
    width = route?.width || 4;
  const { sourceX, sourceY, targetX, targetY } = props;
  const routePoints = route?.points;
  const points = useMemo(() => routePoints ?? [{ x: sourceX, y: sourceY }, { x: targetX, y: targetY }],
    [routePoints, sourceX, sourceY, targetX, targetY]);
  const center = useMemo(() => detailed ? getPointAtPolylineRatio(points, 0.5) : undefined, [detailed, points]);
  const wave = useMemo(() => power && detailed ? wavyPath(points) : undefined, [power, detailed, points]);
  const spans = route?.spans;
  const arrows = useMemo(() => detailed && !dashed ? getRouteArrows(points, width, false, spans) : [],
    [detailed, dashed, points, width, spans]);
  const waypoints = draft ?? data?.waypoints ?? [];
  const guest = useContext(LanGuestActions);
  const setWaypoints = (points: typeof waypoints) => {
    if (guest) guest({ type: "wire-points", id, points });
    else updateEdgeData(id, { waypoints: points });
  };
  return (
    <g
      className="resource-wire"
      data-hovered={hover || undefined}
      style={{ "--wire-highlight-width": width + 6 } as React.CSSProperties}
      data-selected={selected || undefined}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <path
        className="wire-casing"
        data-overview={!detailed || undefined}
        d={path}
        fill="none"
        stroke={selected || hover ? brightenHexColor(color, 0.3) : darkenHexColor(color, 0.6)}
        strokeWidth={selected || hover ? width + 6 : edgeCasingWidth(width)}
        strokeDasharray={dashed}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {power && detailed ? (
        <path
          className="wire-power-wave"
          d={wave}
          fill="none"
          stroke={selected || hover ? brightenHexColor(color, 0.35) : color}
          strokeWidth={Math.max(2, width - 1)}
          strokeDasharray={dashed}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : (
        <path
          d={path}
          fill="none"
          stroke={color}
          strokeWidth={width}
          strokeDasharray={dashed}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {arrows.map((polygon, i) => (
        <polygon
          key={i}
          points={polygon}
          fill={brightenHexColor(color, 0.55)}
          stroke={darkenHexColor(color, 0.6)}
          strokeWidth={1.5}
          strokeLinejoin="round"
          style={{ pointerEvents: "none" }}
        />
      ))}
      {power && detailed && <path
        className="wire-power-camera"
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dashed}
        strokeLinejoin="round"
        strokeLinecap="round"
      />}
      <path
        className="resource-wire-hit"
        d={path}
        fill="none"
        stroke="transparent"
        strokeWidth={Math.max(14, width + 6)}
        onPointerDown={(event) => event.stopPropagation()}
        onDoubleClick={(event) => {
          event.stopPropagation();
          if (Date.now() - lastRemoval < 500) return;
          const point = clearWaypoint(
            screenToFlowPosition({ x: event.clientX, y: event.clientY }),
            obstacles,
          );
          const current = data?.waypoints || [],
            position = polylineArcPositionOf(points, point);
          const at = current.filter((p) => polylineArcPositionOf(points, p) <= position).length;
          setWaypoints([...current.slice(0, at), point, ...current.slice(at)]);
        }}
      />
      {detailed && waypoints.map((point, index) => (
        <circle
          className="nodrag nopan wire-waypoint"
          key={index}
          cx={point.x}
          cy={point.y}
          r={width / 2 + 4}
          fill={brightenHexColor(color, 0.15)}
          stroke="#111827"
          strokeWidth={2}
          onPointerDown={(event) => {
            event.stopPropagation();
            event.preventDefault();
            const now = Date.now(),
              previous = press.current;
            press.current = { index, at: now };
            if (previous?.index === index && now - previous.at < 400) {
              lastRemoval = now;
              press.current = undefined;
              setWaypoints(waypoints.filter((_, i) => i !== index));
              return;
            }
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = index;
            setDraft(waypoints.map((p) => ({ ...p })));
          }}
          onPointerMove={(event) => {
            if (drag.current !== index) return;
            event.stopPropagation();
            const p = clearWaypoint(
              screenToFlowPosition({ x: event.clientX, y: event.clientY }),
              obstacles,
            );
            setDraft((current) => current?.map((old, i) => (i === index ? p : old)));
          }}
          onPointerUp={(event) => {
            if (drag.current === null) return;
            event.stopPropagation();
            drag.current = null;
            if (draft) setWaypoints(draft);
            setDraft(undefined);
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDraft(undefined);
          }}
        >
          <title>拖动调整路径，双击移除控制点</title>
        </circle>
      ))}
      {center && data && (
        <FlowEdgeLabelPortal>
          <span
            className="wire-speed-label nodrag nopan"
            data-paused={data.paused ? "" : undefined}
            data-wire-install-id={cropLink || stationLink ? undefined : id}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            title={cropLink ? "育种田连接" : patternLink ? "模具箱子连接" : stationLink ? "合成站箱子连接" : (transportName ? transportName + "\n" : "") + (
              resource?.kind === "power"
                ? `实际 ${powerText(powerFlow.eut, powerUnit, powerTier)} · 上限 ${powerText(data.rate / 20, powerUnit, powerTier)}${powerFlow.problem ? `\n${powerFlow.problem}` : ""}`
                : "拖入对应管道设置传输速度")
            }
            style={{ transform: `translate(-50%, -50%) translate(${center.x}px, ${center.y}px)` }}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              setEdges((edges) =>
                edges.map((edge) => ({
                  ...edge,
                  selected: edge.id === id || (!!event.shiftKey && !!edge.selected),
                })),
              );
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              event.stopPropagation();
              window.dispatchEvent(
                new CustomEvent("fzgtnh-base:wire-menu", {
                  detail: { id, x: event.clientX, y: event.clientY },
                }),
              );
            }}
          >
            {cropLink ? "育种田" : patternLink ? "模具连接" : stationLink ? "合成供料" : resource?.kind === "power" && data.powerLimit ? (
              <>{data.powerLimit.amps.toLocaleString()} A × {data.powerLimit.voltage.toLocaleString()} EU/包</>
            ) : resource?.kind === "power" ? (
              powerTier !== undefined
                ? `${displayPower(powerFlow.eut, powerUnit, powerTier).text} / ${powerText(data.rate / 20, powerUnit, powerTier)}`
                : `${Number(((powerFlow.eut * 20) / rateFactors[data.unit]).toPrecision(6))} / ${String(data.rate / rateFactors[data.unit])} EU${data.unit}`
            ) : (
              <>
                {Number((data.rate / rateFactors[data.unit]).toPrecision(5)).toLocaleString(
                  undefined,
                  { maximumFractionDigits: 2 },
                )}
                {resource?.kind === "fluid" || isSmelteryDrain(sourceHandleId) ? " L" : ""}
                {data.unit}
                {data.paused && " (关闭)"}
              </>
            )}
          </span>
        </FlowEdgeLabelPortal>
      )}
    </g>
  );
});
// Original connection preview appearance, adapted to physical buffers and the local port model.
export function ResourceConnectionLine(props: ConnectionLineComponentProps<BoardNode>) {
  const { getNodes, getInternalNode, getEdges } = useReactFlow<BoardNode, Wire>();
  const topology = useContext(WorldHatchTopology);
  const snap = findConnectionSnap(
    { x: props.toX, y: props.toY },
    { nodeId: props.fromNode.id, handleId: props.fromHandle.id || "" },
    getNodes(),
    getInternalNode,
    topology ?? undefined,
  );
  const deleting =
    snap && !isPatternChestWire(snap.connection) &&
    getEdges().some(
      (edge) =>
        edge.source === snap.connection.source &&
        edge.target === snap.connection.target &&
        edge.sourceHandle === snap.connection.sourceHandle &&
        edge.targetHandle === snap.connection.targetHandle,
    );
  const path = getSmoothStepPath({
    sourceX: props.fromX,
    sourceY: props.fromY,
    sourcePosition: props.fromPosition,
    targetX: snap?.x ?? props.toX,
    targetY: snap?.y ?? props.toY,
    targetPosition: snap
      ? snap.side === "input"
        ? Position.Left
        : Position.Right
      : props.toPosition,
  })[0];
  const valid = !!snap || props.connectionStatus === "valid";
  const resource = readPort(props.fromNode, props.fromHandle.id)?.resource;
  // A port that can spawn a container on blank canvas shows the valid green: items make an item container, fluids
  // make the fluid container.
  const spawn =
    !valid && props.fromHandle.id !== CROP_FIELD_SOURCE &&
    props.fromHandle.id !== PATTERN_CHEST_PORT && props.fromHandle.id !== PART_BUILDER_PORT &&
    (resource?.kind === "item" || resource?.kind === "fluid") &&
    !isPointOverCard({ x: props.toX, y: props.toY }, getNodes(), getInternalNode);
  const color = valid || spawn ? "#22c55e" : "#ef4444";
  if (deleting) return <g className="react-flow__connection" />;
  return (
    <g className="react-flow__connection">
      <path
        d={path}
        fill="none"
        stroke="#052e36"
        strokeWidth={9}
        strokeLinecap="round"
        opacity={0.75}
      />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray={valid ? undefined : "10 8"}
      />
      {valid && (
        <path
          className="connection-march"
          d={path}
          fill="none"
          stroke="#fff"
          strokeWidth={2}
          strokeDasharray="2 10"
        />
      )}
      <circle
        cx={snap?.x ?? props.toX}
        cy={snap?.y ?? props.toY}
        r={6}
        fill={spawn ? "none" : color}
        stroke="#052e36"
        strokeWidth={2}
      />
    </g>
  );
}
