import { useBatchedNodeInternals } from "../../original/virtual/batched-node-internals";
import { useCardFluidSlot } from "../wires/use-card-fluid-slot";
import { matchesPinyinSearch } from "../../localization/pinyin-search";
import { memo, useState, useEffect } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { createPortal } from "react-dom";
import { useSaveSelection } from "../../saves/store";
import { openCardActions } from "../board/BoardContextMenu";
import { CardTitle } from "../board/CardTitle";
import { LookupRow, type LookupHandlers } from "../../recipes/browser/LookupRow";
import { PortHandle } from "../wires/PortHandle";
import { wasRecentWireDrop } from "../../original/connection-drag";
import { portId } from "../wires/model";
import { ResourcePicker } from "../../recipes/browser/ResourcePicker";
import { LINK_ADD, linkKey, linkCapacity, type FactoryLinkNode } from "./model";
import "./factory-links.css";
const handlers: LookupHandlers = {
  onBrowseResource: () => {}, onHoverSlot: () => {},
  onChipMenu: (event) => { event.preventDefault(); event.stopPropagation(); },
};
export const FactoryLinkCard = memo(function FactoryLinkCard({ id, data, selected }: NodeProps<FactoryLinkNode>) {
  const transferFluid = useCardFluidSlot(id);
  const { factories, factoryId, reciprocal } = useSaveSelection(state => ({
    factories: state.factories.map(plan => ({ id: plan.id, name: plan.name })),
    factoryId: state.factoryId,
    reciprocal: !!state.factories.find(plan => plan.id === data.targetFactory)?.board.nodes.some(node =>
      node.type === "factoryLink" && node.data.targetFactory === state.factoryId),
  }), (a, b) => a.factoryId === b.factoryId && a.reciprocal === b.reciprocal && a.factories.length === b.factories.length &&
    a.factories.every((plan, index) => plan.id === b.factories[index].id && plan.name === b.factories[index].name));
  const { updateNodeData } = useReactFlow<FactoryLinkNode>();
  const updateInternals = useBatchedNodeInternals();
  const [choose, setChoose] = useState(false);
  const [search, setSearch] = useState("");
  const [pick, setPick] = useState(false);
  const target = factories.find((plan) => plan.id === data.targetFactory);
  const shape = Object.keys(data.inputs).join("|") + "/" + Object.keys(data.outputs).join("|");
  useEffect(() => { updateInternals(id); }, [id, shape, updateInternals]);
  useEffect(() => {
    if (!choose) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.stopPropagation(); setChoose(false); }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [choose]);
  const rail = (side: "input" | "output") => (
    <div className="cc-rail" data-side={side}>
      {Object.entries(side === "input" ? data.inputs : data.outputs).map(([key, slot]) => (
        <LookupRow key={key} side={side} resource={{ ...slot.resource, amount: 1 }}
          amount={String(Math.floor(slot.count))} handleId={portId(side, key)}
          keyboardBrowseOnly handlers={handlers}
          onSlotTransfer={slot.resource.kind === "fluid"
            ? (right) => transferFluid(side === "input" ? "inputs" : "outputs", key, right) : undefined}
          tip={`缓存 ${Math.floor(slot.count)} / ${linkCapacity(slot.resource.kind)}`} />
      ))}
      <button type="button" className="cc-row machine-recipe-picker nodrag" data-port="" data-side={side}
        onClick={(event) => {
          event.stopPropagation();
          if (!wasRecentWireDrop()) side === "input" ? setPick(true) : setChoose(true);
        }}
        aria-label={side === "input" ? "添加传输资源" : "选择工厂"}>
        <span aria-hidden>＋</span>
        {side === "input" && <PortHandle id={portId("input", LINK_ADD)} side="input" />}
      </button>
    </div>
  );
  return <>
    <div className="cc-card base-empty-card pack-card factory-link-card" data-node-glance-root=""
      data-selected={selected ? "" : undefined}>
      <div className="cc-head card-drag">
        <button className="cc-key nodrag" data-glyph="menu" aria-label="工厂互联卡操作"
          onClick={(event) => openCardActions(id, event.currentTarget)} />
        <CardTitle id={id}>{data.title}</CardTitle>
      </div>
      {rail("input")}
      <div className="cc-pic" onDoubleClick={() => setChoose(true)}>
        <img className="cc-art" src="/power-art/factory-pack.png" alt="工厂" draggable={false} />
        <div className="cc-count base-machine-count" data-run="×1" />
        <div className="pack-settings nodrag"><span>{target?.name ?? "双击选择工厂"}</span>
          <span>{reciprocal ? "已双向连接" : "等待双方互选"}</span></div>
      </div>
      {rail("output")}
      <div className="cc-glance" data-node-detail="glance" data-count="×1"
        data-name={target ? data.title + " · " + target.name : data.title}
        aria-hidden style={{ backgroundImage: "url(/power-art/factory-pack.png)" }}
        onDoubleClick={() => setChoose(true)} />
    </div>
    {choose && createPortal(<div className="save-backdrop" onPointerDown={() => setChoose(false)}>
      <section className="save-manager ui-zoom factory-link-picker" role="dialog" aria-label="选择工厂"
        onPointerDown={(event) => event.stopPropagation()}>
        <header><strong>选择工厂</strong><button onClick={() => setChoose(false)}>×</button></header>
        <input autoFocus placeholder="搜索工厂名称" value={search} onChange={(event) => setSearch(event.target.value)} />
        <div>{factories.filter((plan) => plan.id !== factoryId && matchesPinyinSearch(plan.name, search))
          .map((plan) => <button key={plan.id} onClick={() => { updateNodeData(id, { targetFactory: plan.id }); setChoose(false); }}>{plan.name}</button>)}</div>
      </section>
    </div>, document.body)}
    {pick && createPortal(<ResourcePicker role="takes" onClose={() => setPick(false)} onPick={(resource) => {
      if (resource.kind !== "item" && resource.kind !== "fluid") return;
      const key = linkKey(resource);
      updateNodeData(id, { inputs: { ...data.inputs, [key]: data.inputs[key] ?? { resource, count: 0 } } });
      setPick(false);
    }} />, document.body)}
  </>;
});
