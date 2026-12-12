import { useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import { ResourceArt } from "../../items/ResourceArt";
import { resourceLabel } from "../../items/types";
import { chineseResourceName } from "../../localization/resource-names";
import { LanGuestActions } from "../../lan/guest-actions";
import type { BoardNode } from "../board/node-types";
import type { Wire } from "./model";
import { configureMaterialWire, installWireTransport, materialWireRates, removeMaterialWireTransport } from "./transport-devices";
import { emptyWireFilter, validWireFilter } from "./wire-filter";

export function WireSettings({ edge, kind, onClose }: { edge: Wire; kind: "item" | "fluid"; onClose: () => void }) {
  const { getEdge, updateEdgeData } = useReactFlow<BoardNode, Wire>();
  const guest = useContext(LanGuestActions);
  const { inventory } = useInventory();
  const data = edge.data!;
  const [limit, setLimit] = useState(data.materialRateLimit == null ? "" : String(data.materialRateLimit));
  const [rateEdited, setRateEdited] = useState(false);
  const [filter, setFilter] = useState(data.filter ?? emptyWireFilter);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const rates = materialWireRates(data);
  useEffect(() => {
    setLimit(previous => previous && Number(previous) > rates.maximum ? String(rates.maximum) : previous);
  }, [rates.maximum]);
  const unit = kind === "item" ? "个/秒" : "L/秒";
  const format = (rate: number) => rate.toLocaleString("zh-CN", { maximumFractionDigits: 6 }) + " " + unit;
  const numericLimit = limit.trim() === "" ? null : Number(limit);
  const savedLimit = !rateEdited && data.materialRateLimit === undefined && data.rate !== rates.maximum ? undefined : numericLimit;
  const validLimit = numericLimit === null || Number.isFinite(numericLimit) && numericLimit >= 0 && numericLimit <= rates.maximum;
  const currentFilter = kind === "item" ? filter : undefined;
  const validFilter = !currentFilter || validWireFilter(currentFilter);
  const settled = (accepted: boolean) => {
    setBusy(false);
    if (!accepted) setMessage("主机未接受操作，请检查手持物品或连线设置");
  };
  const updatePipe = () => {
    const current = getEdge(edge.id);
    if (!current || busy) return;
    const bag = getInventory();
    const installing = !!bag.held;
    if (!installing && !current.data?.transport) return;
    setMessage("");
    if (guest) {
      setBusy(true);
      guest({ type: installing ? "wire-install" : "wire-remove-pipe", id: edge.id }, settled);
      return;
    }
    try {
      const next = installing ? installWireTransport(current, bag, kind) : removeMaterialWireTransport(current, bag, kind);
      updateEdgeData(edge.id, next.wire.data!);
      setInventory(next.inventory);
      window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };
  return createPortal(
    <div className="wire-settings-layer">
      <form className="wire-rate-dialog wire-settings-dialog ui-zoom" role="dialog" aria-label="连线设置"
        onPointerDown={event => event.stopPropagation()}
        onKeyDown={event => {
          if (event.key === "Escape") { event.stopPropagation(); event.preventDefault(); onClose(); }
        }}
        onSubmit={event => {
          event.preventDefault();
          if (busy || !validLimit || !validFilter) return;
          const current = getEdge(edge.id);
          if (!current) return;
          if (guest) {
            setBusy(true);
            guest({ type: "wire-material-settings", id: edge.id, limit: savedLimit, filter: currentFilter }, accepted => {
              settled(accepted);
              if (accepted) onClose();
            });
            return;
          }
          try {
            const next = configureMaterialWire(current, kind, savedLimit, currentFilter);
            updateEdgeData(edge.id, next.data!);
            onClose();
          } catch (error) {
            setMessage(error instanceof Error ? error.message : String(error));
          }
        }}>
        <header>连线设置<button type="button" aria-label="关闭连线设置" onClick={onClose}>×</button></header>
        <section>
          <h3>管道与速率</h3>
          <button type="button" className="wire-settings-slot" disabled={busy || !data.transport && !inventory.held}
            aria-label={data.transport ? resourceLabel(data.transport.resource) : "空管道槽"}
            title="手持管道安装或替换，空手点击取回" onClick={updatePipe}>
            {data.transport && <ResourceArt resource={data.transport.resource} iconPixelSize={32} />}
          </button>
          <dl>
            <dt>机器默认输出速率</dt><dd>{format(rates.source)}</dd>
            <dt>升级管道输出速率</dt><dd>{data.transport ? format(rates.pipe) : "—"}</dd>
            <dt>当前输出速率</dt><dd>{format(data.rate)}</dd>
          </dl>
          <label>限速（{unit}）
            <input type="number" step="any" min={0} max={rates.maximum} value={limit}
              placeholder={"自动 · " + rates.maximum} onChange={event => { setRateEdited(true); setLimit(event.target.value); }} />
          </label>
          <button type="button" onClick={() => { setRateEdited(true); setLimit(""); }}>恢复自动</button>
          {savedLimit === undefined && <p>当前使用已有速率。可手动限速或恢复自动。</p>}
        </section>
        {kind === "item" && <section>
          <h3>过滤</h3>
          <button type="button" onClick={() => setFilter(previous => ({ ...previous, mode: previous.mode === "allow" ? "deny" : "allow" }))}>
            {filter.mode === "allow" ? "白名单" : "黑名单"}
          </button>
          <div className="wire-filter-items">
            {filter.items.map(id => <button type="button" key={id} title={id}
              onClick={() => setFilter(previous => ({ ...previous, items: previous.items.filter(item => item !== id) }))}>
              {chineseResourceName({ id, kind: "item" }) ?? id} ×
            </button>)}
            <button type="button" className="wire-settings-slot" aria-label="标记手持物品"
              title="标记当前手持物品" disabled={!inventory.held || filter.items.length >= 32}
              onClick={() => {
                const item = getInventory().held?.resource;
                if (item?.kind === "item" && !filter.items.includes(item.id))
                  setFilter(previous => ({ ...previous, items: [...previous.items, item.id] }));
              }}>＋</button>
          </div>
          <label>矿典正则
            <input value={filter.orePattern} maxLength={100} placeholder="例如 ^ingot" aria-invalid={!validFilter}
              onChange={event => setFilter(previous => ({ ...previous, orePattern: event.target.value }))} />
          </label>
        </section>}
        {(message || !validFilter || !validLimit) && <p role="status">{message ||
          (!validFilter ? "正则无效或包含暂不支持的写法" : "限速不得超过 " + format(rates.maximum))}</p>}
        <footer><button type="button" onClick={onClose}>关闭</button>
          <button type="submit" disabled={busy || !validLimit || !validFilter}>保存设置</button></footer>
      </form>
    </div>, document.body,
  );
}
