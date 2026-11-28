import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { useReactFlow, useUpdateNodeInternals, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import { clickSlot, HOTBAR_START, type Stack } from "../../inventory/model";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import { inventoryTipLines } from "../../inventory/stack-tip";
import { ResourceArt } from "../../items/ResourceArt";
import { itemTipLines, McFloatingTip } from "../../items/nei/McTip";
import { resourceLabel } from "../../items/types";
import { wasRecentWireDrop } from "../../original/connection-drag";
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
import { castingFluidCapacity, fluidEqual, fluidResource, fuels, meltingRecipe, moltenCapacity, smelteryKind, type Fluid } from "./model";
import { interactSmeltery, type SmelteryAction } from "./actions";
import { CASTING_INPUT, CASTING_ITEM_INPUT, FUEL_INPUT, MELTING_INPUT, castingOutputResource, fuelCapacity, smelteryPorts } from "./ports";
import "./smeltery.css";

const fluidNames = new Map(smelteryResources.filter((entry) => entry.kind === "fluid")
  .map((entry) => [entry.id, entry.translatedName]));
const liquidName = (id: string) => chineseResourceName(fluidResource(id)) ?? fluidNames.get(id) ?? id;
const liquidArt = (id: string) => ({
  ...fluidResource(id), translatedName: liquidName(id), dominantColor: getFallbackFluidColor(id),
});

function useSmelteryAction(id: string) {
  const guest = useContext(LanGuestActions);
  const { getNode, updateNodeData } = useReactFlow<MachineNode>();
  return (action: SmelteryAction) => {
    if (guest) { guest({ type: "tinkers-smeltery", id, action }); return; }
    const node = getNode(id);
    const result = node && interactSmeltery(node, getInventory(), action);
    if (!result) return;
    updateNodeData(id, result.data);
    setInventory(result.inventory);
    const output = action.target === "output" ? result.inventory.held : undefined;
    if (output) recordQuestCraft(output.resource.id, output.count);
  };
}

export function SmelteryCard(props: NodeProps<MachineNode>) {
  const { id, data, selected } = props;
  const node = { id, data, type: "machine" } as MachineNode;
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState<"fuel" | number | null>(null);
  const picture = useMachinePicture(data.machineItemId);
  const updateInternals = useUpdateNodeInternals();
  const act = useSmelteryAction(id);
  const furnace = data.smeltery;
  const caster = data.caster;
  const kind = smelteryKind(data.machineItemId);
  const inputs = smelteryPorts(node, "inputs");
  const outputs = smelteryPorts(node, "outputs");
  const cast = caster?.cast;
  const output = caster?.output;
  const keptProduct = castingOutputResource(caster);
  const display = useStackDisplay([cast ?? null, output ?? null, keptProduct ? { resource: keptProduct, count: 1 } : null]);
  useLayoutEffect(() => { updateInternals(id); }, [id, inputs.length, outputs.length, furnace?.drains, picker, updateInternals]);
  const useInput = (key: string, right: boolean) => {
    if (key === MELTING_INPUT) act({ target: "ore-auto" });
    else if (key === FUEL_INPUT) act({ target: "fuel", right });
    else if (key === CASTING_ITEM_INPUT) act({ target: "cast", right });
    else act({ target: "casting-fluid", right });
  };
  return <div className="cc-card base-empty-card smeltery-machine-card" data-node-glance-root="" data-selected={selected ? "" : undefined}
    onDoubleClick={furnace ? (event) => {
      if (!(event.target as HTMLElement).closest(".nodrag")) setOpen(true);
    } : undefined}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      {furnace && <button type="button" className="cc-key nodrag" data-glyph="gear" aria-label="燃料设置" title="燃料设置"
        aria-expanded={picker === "fuel"} onClick={() => setPicker(picker === "fuel" ? null : "fuel")} />}
      <div className="cc-name">{data.title}</div>
    </div>
    {picker === "fuel" && furnace && <label className="nodrag smeltery-inline-picker smeltery-fuel-picker">输入燃料
      <select value={furnace.fuelId ?? ""} onChange={(event) => {
        act({ target: "fuel-settings", id: event.target.value || null }); setPicker(null);
      }}>
        <option value="">自动接受燃料</option>
        {[...fuels.keys()].map((key) => <option key={key} value={key}>{liquidName(key)}</option>)}
      </select>
    </label>}
    <div className="smeltery-card-ports">
      <div className="cc-rail" data-side="input">{inputs.map((key) => {
        const isItem = key === MELTING_INPUT || key === CASTING_ITEM_INPUT;
        const label = furnace ? isItem ? "物品输入" : "流体燃料输入" : isItem ? "铸模或样件" : "熔液输入";
        const fuel = key === FUEL_INPUT;
        const liquid = fuel ? furnace?.fuel : key === CASTING_INPUT ? caster?.fluid : undefined;
        const fluidId = liquid?.id ?? (fuel ? furnace?.fuelId : undefined);
        const capacity = fuel && furnace ? fuelCapacity(furnace.layout.tanks) :
          liquid && (kind === "table" || kind === "basin") ? castingFluidCapacity(kind, caster, liquid) : 0;
        const item = key === CASTING_ITEM_INPUT ? cast : undefined;
        const resource = item ? display(item.resource) : fluidId ? liquidArt(fluidId) : undefined;
        const count = item ? item.count.toLocaleString() : (liquid?.amount ?? 0).toLocaleString() + " L";
        const title = isItem ? (key === CASTING_ITEM_INPUT ? label + " · " + (item?.count ?? 0) + " / 1" : label) :
          capacity ? label + " · " + (liquid?.amount ?? 0).toLocaleString() + " / " + capacity.toLocaleString() + " L" :
          liquid ? label + " · " + liquid.amount.toLocaleString() + " L · 当前配方不接收" : label;
        return <div key={key} className={"cc-row nodrag " + (resource ? "" : "machine-recipe-picker")}
          data-side="input" data-port="" title={title}
          onClick={(event) => { event.stopPropagation(); if (!wasRecentWireDrop()) useInput(key, false); }}
          onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); useInput(key, true); }}>
          {resource ? <><span className="cc-icon recipe-resource-art"><ResourceArt resource={resource} iconPixelSize={32} /></span>
            <span className="cc-num">{count}</span><span className="cc-pname">{resourceLabel(resource)}</span></> : <span aria-hidden>＋</span>}
          <PortHandle side="input" id={portId("input", key)} />
        </div>;
      })}</div>
      <div className="cc-pic" role={furnace ? "button" : undefined} tabIndex={furnace ? 0 : undefined}
        aria-label={furnace ? "打开" + data.title : undefined}
        onKeyDown={furnace ? (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault(); setOpen(true);
        } : undefined}>
        {picture && <span className="cc-machine base-machine-art"><ResourceArt resource={picture} iconPixelSize={109} /></span>}
        {!furnace && (kind === "table" || kind === "basin") && <div className="furnace-work nodrag">
          {caster?.cooling ? <CastingCoolingProgress cooling={caster.cooling} /> :
            <div className="furnace-progress">
              <span className="furnace-progress-time">{output ? "成品待取" : "等待浇铸"}</span>
            </div>}
        </div>}
      </div>
      <div className="cc-rail" data-side="output">
        {furnace ? outputs.map((key, index) => {
          const fluid = furnace.drains[index];
          const amount = furnace.layers.filter((layer) => layer.id === fluid).reduce((sum, layer) => sum + layer.amount, 0);
          return <div key={key}>
            <div className={"cc-row nodrag " + (fluid ? "" : "machine-recipe-picker")} data-side="output" data-port=""
              title={"排液口 " + (index + 1)} onClick={(event) => {
                event.stopPropagation();
                if (!wasRecentWireDrop()) setPicker(picker === index ? null : index);
              }}>
              {fluid ? <><span className="cc-icon recipe-resource-art"><ResourceArt resource={liquidArt(fluid)} iconPixelSize={32} /></span>
                <span className="cc-num">{amount.toLocaleString()} L</span><span className="cc-pname">{liquidName(fluid)}</span></> : <span aria-hidden>＋</span>}
              {fluid && <PortHandle side="output" id={portId("output", key)} />}
            </div>
            {picker === index && <select className="nodrag smeltery-inline-picker" aria-label={"排液口 " + (index + 1)}
              value={fluid ?? ""} onChange={(event) => {
                act({ target: "drain", index, fluid: event.target.value || null }); setPicker(null);
              }}>
              <option value="">{furnace.layers.length ? "选择熔液" : "暂无熔液"}</option>
              {[...new Set([...furnace.layers.map((layer) => layer.id), ...(fluid ? [fluid] : [])])].map((value) =>
                <option key={value} value={value}>{liquidName(value)}</option>)}
            </select>}
          </div>;
        }) : <div className={"cc-row nodrag " + (keptProduct ? "" : "machine-recipe-picker")} data-side="output" data-port=""
          title="浇铸成品" onClick={(event) => {
            event.stopPropagation();
            if (!wasRecentWireDrop()) act({ target: "output" });
          }}>
          {keptProduct ? <><span className="cc-icon recipe-resource-art"><ResourceArt resource={display(keptProduct)} iconPixelSize={32} /></span>
            <span className="cc-num">{output?.count ?? 0}</span><span className="cc-pname">{resourceLabel(display(keptProduct))}</span></> : <span aria-hidden>＋</span>}
          {outputs.map((key) => <PortHandle key={key} side="output" id={portId("output", key)} />)}
        </div>}
      </div>
    </div>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} aria-hidden
      style={picture?.iconPath ? { backgroundImage: `url(${JSON.stringify(picture.iconPath)})` } : undefined} />
    {open && furnace && <SmelteryWindow id={id} title={data.title} furnace={furnace} close={() => setOpen(false)} />}
  </div>;
}

function CastingCoolingProgress({ cooling }: {
  cooling: NonNullable<NonNullable<MachineNode["data"]["caster"]>["cooling"]>;
}) {
  const total = cooling.totalTicks ?? cooling.ticks;
  const elapsed = total - cooling.ticks;
  const secondsLeft = (Math.ceil(cooling.ticks / 2) / 10).toFixed(1);
  return <div className="furnace-progress" role="progressbar"
    aria-label="浇铸冷却" aria-valuemin={0} aria-valuemax={total || 1} aria-valuenow={elapsed}
    aria-valuetext={"剩余 " + secondsLeft + " 秒"}>
    <div className="furnace-progress-fill" style={{ width: (total ? 100 * elapsed / total : 100) + "%" }} />
    <span className="furnace-progress-time">冷却 · 剩余 {secondsLeft} 秒</span>
  </div>;
}

function SmelteryWindow({ id, title, furnace, close }: {
  id: string;
  title: string;
  furnace: NonNullable<MachineNode["data"]["smeltery"]>;
  close: () => void;
}) {
  const { inventory } = useInventory();
  const guest = useContext(LanGuestActions);
  const browser = useRecipeBrowser();
  const [hover, setHover] = useState<{ stack: Stack; x: number; y: number } | null>(null);
  const [fluidHover, setFluidHover] = useState<(Pick<Fluid, "id" | "nbt"> & { x: number; y: number }) | null>(null);
  const hoveredLayer = fluidHover && furnace.layers.find((layer) => fluidEqual(layer, fluidHover));
  const display = useStackDisplay([...inventory.slots, ...furnace.slots]);
  const dialog = useRef<HTMLElement>(null);
  const quickMove = useRef<{ pointer: number; visited: Set<string> } | null>(null);
  const skipPointerClick = useRef(false);
  const firstPickup = useRef<number | null>(null);
  useEffect(() => {
    const cancel = () => { quickMove.current = null; };
    const release = (event: PointerEvent) => {
      if (event.pointerId === quickMove.current?.pointer) cancel();
    };
    const keyup = (event: KeyboardEvent) => { if (event.key === "Shift") cancel(); };
    // The window stops pointer events from reaching the canvas, so release in capture.
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    window.addEventListener("keyup", keyup, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      window.removeEventListener("keyup", keyup, true);
      window.removeEventListener("blur", cancel);
    };
  }, []);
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
  const runAction = useSmelteryAction(id);
  const act = (action: SmelteryAction) => {
    setHover(null);
    runAction(action);
  };
  const bagClick = (index: number, right: boolean) => {
    setHover(null);
    if (guest) guest({ type: "bag", slot: index, right });
    else setInventory((bag) => clickSlot(bag, index, right));
  };
  const slot = (area: "ore" | "bag", index: number, label: string, stack: Stack | null, progress?: number) => {
    const key = area + ":" + index;
    const move = () => {
      const transfer = () => act({ target: "ore-shift", area, index });
      if (guest) transfer();
      // A pointer can cross several slots in one frame. Commit each local transfer before the next reads the furnace.
      else flushSync(transfer);
    };
    const click = (right: boolean) => {
      if (area === "ore") act({ target: "ore", index, right });
      else bagClick(index, right);
    };
    return <button key={key} type="button" className="inventory-slot"
      aria-label={stack ? resourceLabel(display(stack.resource)) : label} title={stack ? undefined : label}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        skipPointerClick.current = false;
        if (!event.shiftKey || getInventory().held) return;
        event.preventDefault();
        firstPickup.current = null;
        skipPointerClick.current = true;
        quickMove.current = { pointer: event.pointerId, visited: new Set([key]) };
        if (stack) move();
      }}
      onPointerEnter={(event) => {
        const drag = quickMove.current;
        if (!drag || drag.pointer !== event.pointerId || getInventory().held ||
            !event.shiftKey || !(event.buttons & 1) || drag.visited.has(key)) return;
        drag.visited.add(key);
        if (stack) move();
      }}
      onClick={(event) => {
        if (event.detail > 0 && skipPointerClick.current) {
          skipPointerClick.current = false;
          return;
        }
        if (event.shiftKey) {
          firstPickup.current = null;
          move();
          return;
        }
        if (area === "ore" && event.detail === 2 && firstPickup.current === index) {
          firstPickup.current = null;
          act({ target: "ore-gather" });
          return;
        }
        firstPickup.current = area === "ore" && event.detail === 1 && stack && !getInventory().held ? index : null;
        click(false);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        firstPickup.current = null;
        if (event.shiftKey) move();
        else click(true);
      }}
      onPointerMove={(event) => stack && !quickMove.current && setHover({ stack, x: event.clientX, y: event.clientY })}
      onPointerLeave={() => setHover(null)}>
        {stack && <ResourceArt resource={display(stack.resource)} iconPixelSize={32} showBeforeFit />}
        {stack && stack.count > 1 && <small className="inventory-count">{stack.count}</small>}
        {progress !== undefined && <span className="smeltery-heat" style={{ width: progress + "%" }} />}
      </button>;
  };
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
    <section ref={dialog} className="smeltery-window" tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") close();
      }}>
      <header><strong>{title}</strong><button type="button" onClick={close} aria-label="关闭">×</button></header>
      <div className="smeltery-window-body">
        <div className="inventory-grid tinkers-assembly-inventory smeltery-ore-grid" aria-label="熔炼槽">
          {furnace.slots.map((stack, index) => {
            const temperature = stack && meltingRecipe(stack.resource.id)?.temperature;
            const threshold = temperature && temperature * 10;
            const progress = threshold ? Math.min(100, Math.max(0, ((furnace.heat[index] ?? 200) - 200) /
              Math.max(1, threshold - 200) * 100)) : undefined;
            return slot("ore", index, "投料槽 " + (index + 1), stack, progress);
          })}
        </div>
        <div className="smeltery-window-main">
          <div className="smeltery-gauges">
            <div className="smeltery-tank" aria-label="熔液分层">
              {furnace.layers.map((layer) => <button type="button" className="smeltery-layer"
                key={JSON.stringify([layer.id, layer.nbt ?? ""])}
                style={{ height: (100 * layer.amount / moltenCapacity(furnace.layout)) + "%", backgroundColor: fluidColor(layer.id) }}
                aria-label={fluidName(layer.id) + " · " + layer.amount.toLocaleString() + " L，移到底部"}
                onPointerMove={(event) => setFluidHover({ id: layer.id, nbt: layer.nbt, x: event.clientX, y: event.clientY })}
                onPointerLeave={() => setFluidHover(null)}
                onClick={() => {
                  setFluidHover(null);
                  act({ target: "layer-bottom", id: layer.id, nbt: layer.nbt });
                }}
              />)}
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
          <div>物品栏</div>
          <div className="inventory-grid tinkers-assembly-inventory" aria-label="背包">
            {inventory.slots.map((stack, index) => <div key={index} data-hotbar={index >= HOTBAR_START ? "" : undefined}>
              {slot("bag", index, "背包格 " + (index + 1), stack)}
            </div>)}
          </div>
        </div>
      </div>
    </section>
    {fluidHover && hoveredLayer && !browser.open && <McFloatingTip x={fluidHover.x} y={fluidHover.y} zIndex={12001}
      lines={itemTipLines({ name: fluidName(hoveredLayer.id), id: hoveredLayer.id,
        extra: [hoveredLayer.amount.toLocaleString() + " L"] })} />}
    {hover && !browser.open && !inventory.held && <McFloatingTip x={hover.x} y={hover.y} zIndex={12001}
      lines={inventoryTipLines(hover.stack, display(hover.stack.resource))} />}
  </div>, document.body);
}
