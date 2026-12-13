import { useContext, useLayoutEffect, useState } from "react";
import { useReactFlow } from "@xyflow/react";
import { MAX_MACHINE_COPIES } from "../../../ae/crafting/machine-patterns";
import { getInventory, setInventory, useInventorySlots } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import { useDebugMode } from "../../board/debug-mode";
import type { BoardNode } from "../../board/node-types";
import { useBatchedNodeInternals } from "../../../original/virtual/batched-node-internals";
import { ConstructionPartRow } from "./ConstructionPartRow";
import { constructionStock } from "./construction";
import { applyStructureStack, structureStackParts, type StructureStackAction } from "./structure-stack";

export function StructureStackChecklist({ id, data }: { id: string; data: Extract<BoardNode, { type: "machine" }>["data"] }) {
  const { getNode, getNodes, setNodes } = useReactFlow<BoardNode>();
  const guest = useContext(LanGuestActions);
  const debug = useDebugMode() && !guest;
  const slots = useInventorySlots();
  const updateInternals = useBatchedNodeInternals();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const draft = data.structureStack!;
  const node = getNode(id);
  const parts = structureStackParts(node);
  useLayoutEffect(() => updateInternals(id), [id, updateInternals]);
  function apply(action: StructureStackAction) {
    if (busy) return;
    setMessage("");
    if (guest) {
      setBusy(true);
      guest({ type: "structure-stack", id, action }, accepted => {
        setBusy(false);
        if (!accepted) setMessage("堆叠操作未完成");
      });
      return;
    }
    const current = getNode(id);
    if (current?.type !== "machine") return;
    const result = applyStructureStack(current, getNodes(), getInventory(), action, debug);
    if (typeof result === "string") { setMessage(result); return; }
    setNodes(result.nodes);
    setInventory(result.inventory);
  }
  const min = Math.max(1, ...(parts ?? []).map(part => Math.ceil((draft.paid[part.id] ?? 0) / part.count)));
  const max = MAX_MACHINE_COPIES - (data.aePatterns?.copies ?? 1);
  return <section className="machine-structure-stack nodrag nopan nowheel" aria-label="堆叠机器">
    <header><strong>堆叠机器</strong><span>新增 {draft.copies} 台</span></header>
    <div className="machine-structure-stack-row machine-structure-stack-columns">
      <div className="construction-row"><strong>所需部件</strong><span>背包 / 剩余需求</span></div>
      <span aria-hidden />
    </div>
    {parts?.map((part, index) => {
      const total = part.count * draft.copies;
      const remaining = total - (draft.paid[part.id] ?? 0);
      const owned = constructionStock({ slots }, part.id);
      return <div className="machine-structure-stack-row" key={part.id}>
        <ConstructionPartRow id={part.id} label={part.label} remaining={remaining} owned={owned}
          total={total} fixedLabel locked onSelect={() => {}}
          quantityControl={index === 0 ? <span className="construction-quantity">
          <button type="button" aria-label="减少控制器" disabled={busy || draft.copies <= min}
            onClick={() => apply({ kind: "count", copies: draft.copies - 1 })}>−</button>
          <button type="button" aria-label="增加控制器" disabled={busy || draft.copies >= max}
            onClick={() => apply({ kind: "count", copies: draft.copies + 1 })}>＋</button>
          </span> : undefined} />
        <button type="button" disabled={busy || !remaining || (!debug && !owned)}
          onClick={() => apply({ kind: "submit", itemId: part.id })}>提交</button>
      </div>;
    })}
    <footer>
      <button type="button" disabled={busy} onClick={() => apply({ kind: "cancel" })}>取消</button>
      <button type="button" disabled={busy || !parts} onClick={() => apply({ kind: "submit" })}>一键提交</button>
    </footer>
    {message && <small role="status">{message}</small>}
  </section>;
}
