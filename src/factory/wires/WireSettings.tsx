import { RotateCcw } from "lucide-react";
import { ResourcePicker } from "../../recipes/browser/ResourcePicker";
import { McFloatingTip, McTipLayer, itemTipLines } from "../../items/nei/McTip";
import { inventoryTipLines } from "../../inventory/stack-tip";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import { fluidInContainer } from "../../inventory/fluid-containers";
import type { IndexedResource } from "../../items/types";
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
  const [picker, setPicker] = useState(false);
  const [hover, setHover] = useState<{ resource: IndexedResource; x: number; y: number }>();
  const [markResources, setMarkResources] = useState<Record<string, IndexedResource>>({});
  const marked = filter.items.map(id => markResources[id] ??
    { id, kind, recipeCount: 0, translatedName: chineseResourceName({ id, kind }) });
  const displayResource = useStackDisplay([data.transport ?? null, ...marked.map(resource => ({ resource, count: 1 }))]);
  const trackHover = (resource?: IndexedResource) => ({
    onPointerMove: (event: React.PointerEvent) => resource && setHover({ resource, x: event.clientX, y: event.clientY }),
    onPointerLeave: () => setHover(undefined),
  });
  const mark = (resource: IndexedResource) => {
    if (resource.kind !== kind || filter.items.includes(resource.id) || filter.items.length >= 32) return false;
    setMarkResources(previous => ({ ...previous, [resource.id]: resource }));
    setFilter(previous => ({ ...previous, items: [...previous.items, resource.id] }));
    return true;
  };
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
  const currentFilter = kind === "item" ? filter : { ...filter, orePattern: "" };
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
    setHover(undefined);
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
          <button type="button" className="inventory-slot wire-settings-slot" disabled={busy}
            {...trackHover(data.transport?.resource)}
            aria-label={data.transport ? resourceLabel(data.transport.resource) : "空管道槽"}
            title="手持管道安装或替换，空手点击取回" onClick={updatePipe}>
            {data.transport && <ResourceArt resource={displayResource(data.transport.resource)} iconPixelSize={32} />}
          </button>
          <dl>
            <dt>机器默认输出速率</dt><dd>{format(rates.source)}</dd>
            <dt>升级管道输出速率</dt><dd>{data.transport ? format(rates.pipe) : "—"}</dd>
            <dt>当前输出速率</dt><dd>{format(data.rate)}</dd>
          </dl>
          <div className="wire-limit-row"><label>限速（{unit}）
            <input type="number" step="any" min={0} max={rates.maximum} value={limit}
              placeholder={"自动 · " + rates.maximum} onChange={event => { setRateEdited(true); setLimit(event.target.value); }} />
          </label>
          <button type="button" aria-label="恢复自动" title="恢复自动"
            onClick={() => { setRateEdited(true); setLimit(""); }}><RotateCcw size={15} aria-hidden /></button></div>
          {savedLimit === undefined && <p>当前使用已有速率。可手动限速或恢复自动。</p>}
        </section>
        <section>
          <div className="wire-filter-heading">
            <h3>过滤</h3>
            <button type="button" onClick={() => setFilter(previous => ({ ...previous, mode: previous.mode === "allow" ? "deny" : "allow" }))}>
              {filter.mode === "allow" ? "白名单" : "黑名单"}
            </button>
          </div>
          <div className="wire-filter-items">
            {marked.map(resource => <button type="button" className="inventory-slot wire-settings-slot" key={resource.id}
              aria-label={`取消标记 ${resourceLabel(displayResource(resource))}`} {...trackHover(resource)}
              onClick={() => {
                setHover(undefined);
                setFilter(previous => ({ ...previous, items: previous.items.filter(item => item !== resource.id) }));
              }}>
              <ResourceArt resource={displayResource(resource)} iconPixelSize={32} showBeforeFit />
            </button>)}
            <button type="button" className="inventory-slot wire-settings-slot" aria-label="添加过滤标记"
              title="手持物品标记，空手点击选择" disabled={filter.items.length >= 32}
              onClick={() => {
                const held = getInventory().held?.resource;
                if (!held) { setHover(undefined); setPicker(true); return; }
                const resource = kind === "fluid" ? fluidInContainer(held) : held;
                if (resource) mark(resource);
              }}>＋</button>
          </div>
          {kind === "item" && <label>矿典正则
            <input value={filter.orePattern} maxLength={100} placeholder="例如 ^ingot" aria-invalid={!validFilter}
              onChange={event => setFilter(previous => ({ ...previous, orePattern: event.target.value }))} />
          </label>}
        </section>
        {(message || !validFilter || !validLimit) && <p role="status">{message ||
          (!validFilter ? "正则无效或包含暂不支持的写法" : "限速不得超过 " + format(rates.maximum))}</p>}
        <footer><button type="button" onClick={onClose}>关闭</button>
          <button type="submit" disabled={busy || !validLimit || !validFilter}>保存设置</button></footer>
      </form>
      {hover && !picker && !inventory.held && <McFloatingTip x={hover.x} y={hover.y} zIndex={10040}
        lines={hover.resource === data.transport?.resource
          ? inventoryTipLines(data.transport!, displayResource(hover.resource))
          : itemTipLines({ name: resourceLabel(displayResource(hover.resource)), id: hover.resource.id,
            tooltip: displayResource(hover.resource).tooltip, extra: [hover.resource.id] })} />}
      {picker && <McTipLayer.Provider value={10041}><div className="smeltery-drawer-picker wire-resource-picker">
        <ResourcePicker role="takes" resourceKind={kind} onClose={() => setPicker(false)} onPick={mark} />
      </div></McTipLayer.Provider>}
    </div>, document.body,
  );
}
