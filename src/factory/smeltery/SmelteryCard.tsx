import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow, useUpdateNodeInternals, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import { clickSlot, HOTBAR_START, type Stack } from "../../inventory/model";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import { inventoryTipLines } from "../../inventory/stack-tip";
import { ResourceArt } from "../../items/ResourceArt";
import { McFloatingTip } from "../../items/nei/McTip";
import { resourceLabel } from "../../items/types";
import { getFallbackFluidColor } from "../../original/clean/fluid-colors";
import smelteryResources from "../../recipes/tinkers/smeltery-resources.json";
import { chineseResourceName } from "../../localization/resource-names";
import { openRecipeBrowser, useRecipeBrowser } from "../../recipes/browser/browser-state";
import { recordQuestCraft } from "../../quests/progress";
import { LanGuestActions } from "../../lan/guest-actions";
import { openCardActions } from "../board/BoardContextMenu";
import type { MachineNode } from "../machines/MachineCard";
import { useMachinePicture } from "../machines/useMachinePicture";
import { portId } from "../wires/model";
import { PortHandle } from "../wires/PortHandle";
import { fluidResource, meltingRecipe, moltenCapacity, smelteryKind } from "./model";
import { interactSmeltery, type SmelteryAction } from "./actions";
import { fuelCapacity, smelteryPorts } from "./ports";
import "./smeltery.css";

export function SmelteryCard(props: NodeProps<MachineNode>) {
  const { id, data, selected } = props;
  const node = { id, data, type: "machine" } as MachineNode;
  const [open, setOpen] = useState(false);
  const picture = useMachinePicture(data.machineItemId);
  const updateInternals = useUpdateNodeInternals();
  const inputs = smelteryPorts(node, "inputs");
  const outputs = smelteryPorts(node, "outputs");
  useLayoutEffect(() => { updateInternals(id); }, [id, inputs.length, outputs.length, updateInternals]);
  return <div className="cc-card base-empty-card" data-node-glance-root="" data-selected={selected ? "" : undefined}
    onDoubleClick={(event) => { if (!(event.target as HTMLElement).closest("button")) setOpen(true); }}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <div className="cc-name">{data.title}</div>
    </div>
    <div className="cc-pic" role="button" tabIndex={0} aria-label={"打开" + data.title}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault(); setOpen(true);
      }}>
      {picture && <ResourceArt resource={picture} iconPixelSize={96} />}
    </div>
    <div className="smeltery-card-ports">
      <div>{inputs.map((key, index) => <div key={key} className="smeltery-card-port">
        <PortHandle side="input" id={portId("input", key)} />
        {data.smeltery ? index === 0 ? "投料" : "燃料" : "熔液"}
      </div>)}</div>
      <div>{outputs.map((key, index) => <div key={key} className="smeltery-card-port">
        {data.smeltery ? "排液口 " + (index + 1) : "成品"}
        <PortHandle side="output" id={portId("output", key)} disabled={!!data.smeltery && !data.smeltery.drains[index]} />
      </div>)}</div>
    </div>
    {open && <SmelteryWindow id={id} data={data} close={() => setOpen(false)} />}
  </div>;
}

function SmelteryWindow({ id, data, close }: Pick<MachineNode, "id" | "data"> & { close: () => void }) {
  const { getNode, updateNodeData } = useReactFlow<MachineNode>();
  const { inventory } = useInventory();
  const guest = useContext(LanGuestActions);
  const browser = useRecipeBrowser();
  const furnace = data.smeltery, caster = data.caster;
  const [hover, setHover] = useState<{ stack: Stack; x: number; y: number } | null>(null);
  const display = useStackDisplay([...inventory.slots, ...(furnace?.slots ?? []), caster?.cast ?? null, caster?.output ?? null]);
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => { if (!browser.open) dialog.current?.focus(); }, [browser.open]);
  useEffect(() => {
    if (browser.open) return;
    const key = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLSelectElement || event.isComposing ||
        ["Tab", " ", "Enter", "Escape"].includes(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const input = event.key.toLowerCase();
      if (hover && !getInventory().held && !event.ctrlKey && !event.metaKey && !event.altKey &&
        (input === "r" || input === "u") && dialog.current?.matches(":hover")) {
        setHover(null);
        openRecipeBrowser(hover.stack.resource, input === "r" ? "recipes" : "uses");
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [hover, browser.open]);
  const act = (action: SmelteryAction) => {
    setHover(null);
    if (guest) { guest({ type: "tinkers-smeltery", id, action }); return; }
    const node = getNode(id);
    const result = node && interactSmeltery(node, getInventory(), action);
    if (!result) return;
    updateNodeData(id, result.data);
    setInventory(result.inventory);
    const output = action.target === "output" ? result.inventory.held : undefined;
    if (output) recordQuestCraft(output.resource.id, output.count);
  };
  const bagClick = (index: number, right: boolean) => {
    setHover(null);
    if (guest) guest({ type: "bag", slot: index, right });
    else setInventory((bag) => clickSlot(bag, index, right));
  };
  const slot = (label: string, stack: Stack | undefined | null, click: (right: boolean) => void,
      key: string | number, progress?: number) => (
    <button key={key} type="button" className="inventory-slot" aria-label={stack ? resourceLabel(display(stack.resource)) : label}
      title={stack ? undefined : label} onClick={() => click(false)}
      onContextMenu={(event) => { event.preventDefault(); click(true); }}
      onPointerMove={(event) => stack && setHover({ stack, x: event.clientX, y: event.clientY })}
      onPointerLeave={() => setHover(null)}>
      {stack && <ResourceArt resource={display(stack.resource)} iconPixelSize={32} showBeforeFit />}
      {stack && stack.count > 1 && <small className="inventory-count">{stack.count}</small>}
      {progress !== undefined && <span className="smeltery-heat" style={{ width: progress + "%" }} />}
    </button>
  );
  const fluidName = (key: string) => chineseResourceName(fluidResource(key)) ??
    smelteryResources.find((resource) => resource.kind === "fluid" && resource.id === key)?.translatedName ?? key;
  const fluidColor = (key: string) => {
    const resource = smelteryResources.find((entry) => entry.kind === "fluid" && entry.id === key);
    return resource && "dominantColor" in resource ? resource.dominantColor : getFallbackFluidColor(key);
  };
  return createPortal(<div className="tinkers-assembly-overlay smeltery-overlay" data-browser-open={browser.open || undefined}
    onPointerDown={(event) => event.stopPropagation()} onPointerUp={(event) => event.stopPropagation()}
    onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}
    onWheel={(event) => event.stopPropagation()}
    onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}>
    <section ref={dialog} className="smeltery-window" tabIndex={-1} role="dialog" aria-modal="true" aria-label={data.title}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") close();
      }}>
      <header><strong>{data.title}</strong><button type="button" onClick={close} aria-label="关闭">×</button></header>
      <div className="smeltery-window-body">
        {furnace && <div className="inventory-grid tinkers-assembly-inventory smeltery-ore-grid" aria-label="熔炼槽">
          {furnace.slots.map((stack, index) => {
            const temperature = stack && meltingRecipe(stack.resource.id)?.temperature;
            const threshold = temperature && temperature * 10;
            const progress = threshold ? Math.min(100, Math.max(0, ((furnace.heat[index] ?? 200) - 200) /
              Math.max(1, threshold - 200) * 100)) : undefined;
            return slot("投料槽 " + (index + 1), stack, (right) => act({ target: "ore", index, right }), index, progress);
          })}
        </div>}
        <div className="smeltery-window-main">
          {furnace ? <>
            <div className="smeltery-gauges">
              <div className="smeltery-tank" aria-label="熔液分层">
                {furnace.layers.map((layer, index) => <div className="smeltery-layer" key={index}
                  style={{ height: (100 * layer.amount / moltenCapacity(furnace.layout)) + "%", backgroundColor: fluidColor(layer.id) }}
                  title={fluidName(layer.id) + " · " + layer.amount.toLocaleString() + " L"}>
                  {fluidName(layer.id)} · {layer.amount.toLocaleString()} L
                </div>)}
              </div>
              <button type="button" className="smeltery-fuel" onClick={() => act({ target: "fuel" })}
                title={"燃料 " + (furnace.fuel?.amount ?? 0).toLocaleString() + " / " + fuelCapacity(furnace.layout.tanks) + " L"}>
                <span style={{ height: (100 * (furnace.fuel?.amount ?? 0) / fuelCapacity(furnace.layout.tanks)) + "%" }} />
              </button>
            </div>
            <small>炉温 {furnace.burn ? furnace.power : 20} °C · 熔液 {furnace.layers.reduce((sum, layer) =>
              sum + layer.amount, 0).toLocaleString()} / {moltenCapacity(furnace.layout).toLocaleString()} L</small>
            {furnace.drains.map((fluid, index) => <label key={index}>排液口 {index + 1} <select
              value={fluid ?? ""} onChange={(event) => act({ target: "drain", index, fluid: event.target.value || null })}>
              <option value="">选择熔液</option>
              {[...new Set([...furnace.layers.map((layer) => layer.id), ...(fluid ? [fluid] : [])])].map((key) =>
                <option key={key} value={key}>{fluidName(key)}</option>)}
            </select></label>)}
          </> : <div className="inventory-grid tinkers-assembly-inventory smeltery-cast-grid">
            {slot("铸模或样件", caster?.cast, (right) => act({ target: "cast", right }), "cast")}
            {slot("取出浇铸产物", caster?.output, () => act({ target: "output" }), "output")}
            <span>{caster?.fluid ? fluidName(caster.fluid.id) + " · " + caster.fluid.amount + " L" : "等待管线供液"}</span>
            {caster?.cooling && <span>冷却 {Math.ceil(caster.cooling.ticks / 20)} 秒</span>}
          </div>}
          <div>物品栏</div>
          <div className="inventory-grid tinkers-assembly-inventory" aria-label="背包">
            {inventory.slots.map((stack, index) => <div key={index} data-hotbar={index >= HOTBAR_START ? "" : undefined}>
              {slot("背包格 " + (index + 1), stack, (right) => bagClick(index, right), index)}
            </div>)}
          </div>
        </div>
      </div>
    </section>
    {hover && !browser.open && !inventory.held && <McFloatingTip x={hover.x} y={hover.y} zIndex={12001}
      lines={inventoryTipLines(hover.stack, display(hover.stack.resource))} />}
  </div>, document.body);
}
