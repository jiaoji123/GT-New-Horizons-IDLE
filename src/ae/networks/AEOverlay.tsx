import { memo } from "react";
import { useVisibleWires } from "../../factory/wires/WireVisibility";
import { ViewportPortal } from "@xyflow/react";
import type { BoardNode } from "../../factory/board/node-types";
import type { AENode, AELink } from "../storage/model";
import { useWireRoutes } from "../../factory/wires/routes";
import { edgeCasingWidth } from "../../original/edge-geometry";
import { getRouteArrows } from "../../original/wire-drawing";
import { aeCableId } from "./cables";
import { aeCanvasTarget, factoryOwners } from "./factory-links";

function NetworkBadge({ core, target, link }: { core: AENode; target: BoardNode; link: AELink }) {
  const status = core.data.ae.enabled ? "已连接" : "已关闭";
  return (
    <span
      className="ae-badge"
      style={{ left: target.position.x, top: target.position.y - 22 }}
      title={`网络 ${core.data.ae.address}\n核心 ${core.data.title}\n供料 ${link.supply} · 收货 ${link.receive}`}
    >
      AE {status}
    </span>
  );
}
function sameOverlayNodes(previous: BoardNode[], next: BoardNode[]) {
  return previous.length === next.length && previous.every((node, index) => {
    const other = next[index];
    if (node === other) return true;
    if (node.id !== other.id || node.type !== other.type || node.board !== other.board ||
      node.position.x !== other.position.x || node.position.y !== other.position.y) return false;
    if (node.type === "ae" && other.type === "ae") {
      return node.data.title === other.data.title && node.data.ae.links === other.data.ae.links &&
        node.data.ae.address === other.data.ae.address && node.data.ae.enabled === other.data.ae.enabled &&
        node.data.ae.showLines === other.data.ae.showLines;
    }
    if (node.type === "pack" && other.type === "pack") return node.data.pack.boardId === other.data.pack.boardId;
    if (node.type === "machine" && other.type === "machine") return node.data.machineItemId === other.data.machineItemId;
    return true;
  });
}

export const AEOverlay = memo(function AEOverlay({ nodes, board, folded }: {
  nodes: BoardNode[]; board: string; folded: ReadonlyMap<string, string>;
}) {
  const owners = factoryOwners(nodes);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const visible = useVisibleWires();
  const { routes } = useWireRoutes();
  return (
    <ViewportPortal>
      <div className="ae-map">
        {nodes
          .filter((node): node is AENode => node.type === "ae")
          .flatMap((core) => {
            const drawn = new Set<string>();
            return core.data.ae.links.map((link) => {
              const real = byId.get(link.target);
              if (!real) return null;
              const coreVisible = (core.board ?? "main") === board;
              const target = coreVisible ? aeCanvasTarget(real, board, owners)
                : (real.board ?? "main") === board ? real : undefined;
              if (!target) return null;
              const display = byId.get(folded.get(target.id) ?? target.id);
              const from = folded.get(core.id) ?? core.id;
              if (!display || display.id === from || drawn.has(display.id)) return null;
              drawn.add(display.id);
              const cableId = aeCableId(core.id, target.id);
              const route = coreVisible && (!visible || visible.has(cableId)) ? routes.get(cableId) : undefined;
              return (
                <div key={`${core.id}:${target.id}`}>
                  {core.data.ae.showLines && route && (
                    <svg width="1" height="1">
                      <path
                        d={route.path}
                        fill="none"
                        stroke="#342541"
                        strokeWidth={edgeCasingWidth(route.width)}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      <path
                        d={route.path}
                        fill="none"
                        stroke={core.data.ae.enabled ? "#b18ae8" : "#82728e"}
                        strokeWidth={route.width}
                        strokeDasharray="9 6"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {getRouteArrows(route.points, route.width, false, route.spans).map(
                        (points, index) => (
                          <polygon
                            key={index}
                            points={points}
                            fill="#d6b6ff"
                            stroke="#483354"
                            strokeWidth={1.5}
                          />
                        ),
                      )}
                    </svg>
                  )}
                  <NetworkBadge core={core} target={display} link={link} />
                </div>
              );
            });
          })}
      </div>
    </ViewportPortal>
  );
}, (previous, next) => previous.board === next.board && previous.folded === next.folded && sameOverlayNodes(previous.nodes, next.nodes));
