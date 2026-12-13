import { useDebugMode } from "../board/debug-mode";
import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import type { BoardNode } from "../board/node-types";
import { LanGuestActions } from "../../lan/guest-actions";
import { swapMachinePart } from "./construction/construction-actions";
import { getInventory, setInventory } from "../../inventory/store";
import { ResourceArt } from "../../items/ResourceArt";
import type { MachineNode } from "./MachineCard";
import { quantityParts, installedVariant } from "./construction/construction";
import { loadItemResource, useMachinePicture } from "./useMachinePicture";
import "./construction/construction.css";

function InstalledPart({ id, label, count }: { id: string; label: string; count: number }) {
  const resource = useMachinePicture(id);
  return (
    <span className="structure-installed" title={id}>
      <span className="construction-part-icon">
        {resource && <ResourceArt resource={resource} iconPixelSize={26} />}
      </span>
      {label} ×{count}
    </span>
  );
}

export function StructurePanel({ node, worldNodes, onClose }: { node: MachineNode; worldNodes: BoardNode[]; onClose: () => void }) {
  const guest = useContext(LanGuestActions);
  const debug = useDebugMode() && !guest;
  const world = useRef(worldNodes);
  world.current = worldNodes;
  const { getNode, updateNodeData } = useReactFlow<BoardNode>();
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", escape);
    return () => {
      active.current = false;
      window.removeEventListener("keydown", escape);
    };
  }, [onClose]);
  const copies = node.data.aePatterns?.copies ?? 1;
  const parts = quantityParts(node.data.machineItemId, 1, undefined, node.data.constructionQuantities);
  if (!parts) return null;

  const swap = async (key: string, oldId: string, newId: string) => {
    if (busy || oldId === newId) return;
    setBusy(true);
    if (guest) {
      guest({ type: "structure", id: node.id, key, oldId, replacementId: newId }, (accepted) => {
        if (!active.current) return;
        setBusy(false);
        if (accepted) setMessage("已替换，旧部件已退回背包");
      });
      return;
    }
    try {
      const resource = debug ? { id: oldId, kind: "item" as const, recipeCount: 0 } : await loadItemResource(oldId);
      if (!active.current) return;
      const current = getNode(node.id);
      if (current?.type !== "machine" || current.data.pendingConstruction) return;
      const next = swapMachinePart(current, getInventory(), world.current, key, newId, resource, debug);
      if (typeof next === "string") {
        setMessage(next);
        return;
      }
      updateNodeData(current.id, next.node.data);
      setInventory(next.inventory);
      setMessage(debug ? "已更换部件" : "已替换，旧部件已退回背包");
    } catch {
      if (active.current) setMessage("旧部件信息读取失败，请重试");
    } finally {
      if (active.current) setBusy(false);
    }
  };

  return createPortal(
    <div
      className="ae-overlay ui-zoom"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="ae-window structure-panel" role="dialog" aria-label="调整结构">
        <header>
          <strong>{node.data.title} · 调整结构</strong>
          <button onClick={onClose}>关闭</button>
        </header>
        <div className="structure-grid">
          <strong>当前部件</strong>
          <strong>替换为</strong>
          <strong>操作</strong>
          {parts.map((part) => {
            const installed = installedVariant(
              part,
              node.data.installedStructure,
              node.data.blastCoilId,
            );
            const choice = choices[part.id] ?? installed?.id ?? "";
            return (
              <div className="structure-row" key={part.id}>
                {installed ? (
                  <InstalledPart {...installed} count={part.count * copies} />
                ) : (
                  <span>{part.label} · 未记录</span>
                )}
                {part.options ? (
                  <select
                    aria-label={`替换 ${part.label}`}
                    value={choice}
                    disabled={!installed || busy}
                    onChange={(event) =>
                      setChoices((previous) => ({ ...previous, [part.id]: event.target.value }))
                    }
                  >
                    {!installed && <option value="">未记录</option>}
                    {part.options.map((variant) => (
                      <option key={variant.id} value={variant.id}>
                        {variant.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span>固定部件</span>
                )}
                {part.options ? (
                  <button
                    type="button"
                    disabled={busy || !installed || choice === installed.id}
                    onClick={() => {
                      if (installed) void swap(part.id, installed.id, choice);
                    }}
                  >
                    替换
                  </button>
                ) : (
                  <span />
                )}
              </div>
            );
          })}
        </div>
        {message && <p role="status">{message}</p>}
      </section>
    </div>,
    document.body,
  );
}
