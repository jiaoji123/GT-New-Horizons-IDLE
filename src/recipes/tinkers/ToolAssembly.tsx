import { useEdges, useNodes } from "@xyflow/react";
import type { BoardNode } from "../../factory/board/node-types";
import type { Wire } from "../../factory/wires/model";
import { linkedPartPatterns } from "./pattern-chest";
import { useContext, useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { inventoryTipLines } from "../../inventory/stack-tip";
import { clickSlot, HOTBAR_START, type Stack } from "../../inventory/model";
import { McFloatingTip } from "../../items/nei/McTip";
import { openRecipeBrowser, useRecipeBrowser } from "../browser/browser-state";
import { ResourceArt } from "../../items/ResourceArt";
import { BackpackItemArt } from "../../inventory/BackpackItemArt";
import { resourceLabel, type IndexedResource } from "../../items/types";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import { LanGuestActions } from "../../lan/guest-actions";
import { recordQuestCraft } from "../../quests/progress";
import {
  assembledTool, assemblyPart, assemblyTools, isToolForge, previewAssembly, takeAssembly,
  tinkersPartLabels, tinkersStationLabel, type AssemblySelection,
} from "./assembly";
import { isPartMaterial, isPartPattern, partPreview, takePart } from "./part-builder";
import { BLANK_PATTERN, isPartBuilder, isStencilTable, stencilPatterns, takeStencil } from "./tinkers-stations";
import stencilGlyphs from "./stencil-glyphs.json";
import info from "./assembly-info.json";
import layout from "./assembly-layout.json";
import { ArrowRight } from "lucide-react";
import "./tool-assembly.css";

const stencilIcons: Readonly<Record<string, number[]>> = stencilGlyphs;
const toolInfo: Readonly<Record<string, string>> = info;

const maintenanceSlots = [
  { label: "工具", x: 56, y: 37, glyph: [0, 13] },
  { label: "修复材料", x: 38, y: 28, glyph: [1, 13] },
  { label: "强化材料", x: 38, y: 46, glyph: [2, 13] },
  { label: "额外材料", x: 14, y: 37, glyph: [13, 13] },
];

const graphicsByTool: Readonly<Record<string, { icon: number[]; glyphs: number[][]; positions: number[][] }>> = layout;
const spritePosition = ([x, y]: number[]) => ({ backgroundPosition: (-x * 36) + "px " + (-y * 36) + "px" });

export function ToolAssembly({ nodeId, stationId, close }: { nodeId: string; stationId: string; close: () => void }) {
  const guest = useContext(LanGuestActions);
  const { inventory } = useInventory();
  const display = useStackDisplay(inventory.slots);
  const [toolId, setTool] = useState<string | null>(null);
  const stencilTable = isStencilTable(stationId);
  const partTable = isPartBuilder(stationId);
  const [partSlots, setPartSlots] = useState<(number | undefined)[]>([]);
  const [linkedSlots, setLinkedSlots] = useState<(string | undefined)[]>([]);
  const edges = useEdges<Wire>();
  const nodes = useNodes<BoardNode>();
  const linked = partTable ? linkedPartPatterns(nodeId, edges, (id) => nodes.find((node) => node.id === id)) : new Map<string, Stack>();
  const selectLinked = (id: string) => {
    const row = active >> 1;
    setLinkedSlots((current) => [0, 1].map((i) => i === row ? id : current[i]));
    setPartSlots((current) => current.map((slot, i) => i === row * 2 ? undefined : slot));
    setActive(row * 2 + 1);
    setMessage("");
  };
  const partInputs = Array.from({ length: 4 }, (_, index) => {
    const slot = partSlots[index];
    const linkedId = index % 2 === 0 ? linkedSlots[index >> 1] : undefined;
    return linkedId ? linked.get(linkedId) : slot === undefined ? undefined : inventory.slots[slot];
  });
  const partOutputs = [partPreview(partInputs[0], partInputs[1]), partPreview(partInputs[2], partInputs[3])];
  const [pattern, setPattern] = useState<IndexedResource>();
  const [blankSlot, setBlankSlot] = useState<number>();
  const blankStack = blankSlot === undefined ? null : inventory.slots[blankSlot];
  const blank = blankStack?.resource.id === BLANK_PATTERN ? blankStack : null;
  const maintenance = !partTable && !stencilTable && toolId === null;
  const [selection, select] = useState<AssemblySelection[]>([]);
  const [active, setActive] = useState(0);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const browser = useRecipeBrowser();
  const [hover, setHover] = useState<{ stack: Stack; x: number; y: number } | null>(null);
  const windowRef = useRef<HTMLElement>(null);
  const tool = assemblyTools.find((entry) => entry.id === toolId) ?? assemblyTools[0];
  useEffect(() => {
    if (!browser.open) windowRef.current?.focus();
  }, [browser.open]);
  const parts = tool.parts.map((_, index) => {
    const choice = selection[index];
    if (!choice) return undefined;
    const stack = inventory.slots[choice.slot];
    return stack && stack.resource.id === choice.itemId && stack.resource.nbt === choice.nbt ? stack.resource : undefined;
  });
  const preview = partTable ? undefined : stencilTable ? (blank ? pattern : undefined)
    : maintenance ? undefined : previewAssembly(tool, parts);
  const result = !stencilTable && preview ? assembledTool(preview) : undefined;
  const graphics = graphicsByTool[tool.id];
  const choices = Object.keys(graphicsByTool).flatMap((id) => {
    const entry = assemblyTools.find((candidate) => candidate.id === id);
    return entry && (isToolForge(stationId) || !entry.forge) ? [entry] : [];
  });
  const setItemHover = (event: PointerEvent, stack: Stack) => {
    setHover({ stack, x: event.clientX, y: event.clientY });
  };
  useEffect(() => {
    if (browser.open) return;
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      // Native button activation and the shared held-item return still work inside the window.
      if (key === "enter" || key === " " || key === "tab" || (key === "escape" && getInventory().held)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat || event.isComposing) return;
      if (key === "escape") close();
      if (hover && !getInventory().held && (key === "r" || key === "u") &&
          !event.altKey && !event.ctrlKey && !event.metaKey && windowRef.current?.matches(":hover")) {
        setHover(null);
        openRecipeBrowser(hover.stack.resource, key === "r" ? "recipes" : "uses");
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [hover, browser.open, close]);

  const placeHeld = (slot: number, right: boolean) => {
    setHover(null);
    if (guest) guest({ type: "bag", slot, right });
    else setInventory((bag) => bag.held ? clickSlot(bag, slot, right) : bag);
  };

  const accept = (slot: number, target = active) => {
    if (maintenance) return;
    const stack = inventory.slots[slot];
    if (!stack) return;
    if (partTable) {
      if (!(target % 2 ? isPartMaterial(stack.resource.id) : isPartPattern(stack.resource.id))) {
        setMessage(target % 2 ? "请选择可用的固体材料。金属部件请使用浇铸配方。" : "请选择部件模具");
        return;
      }
      const updated = Array.from({ length: 4 }, (_, i) =>
        i === target ? slot : partSlots[i]);
      setPartSlots(updated);
      if (!(target % 2)) {
        setLinkedSlots((current) => current.map((id, i) => i === (target >> 1) ? undefined : id));
        setActive(target + 1);
      }
      setMessage("");
      return;
    }
    if (stencilTable) {
      if (stack.resource.id !== BLANK_PATTERN) {
        setMessage("请放入空白模具");
        return;
      }
      setBlankSlot(slot);
      setMessage("");
      return;
    }
    if (!assemblyPart(stack.resource, tool.parts[target])) {
      setMessage("该物品无法放入此部件槽");
      return;
    }
    const reserved = selection.filter((entry, index) => index !== target && entry?.slot === slot).length;
    if (reserved >= stack.count) return;
    const updated = Array.from({ length: tool.parts.length }, (_, i) =>
      i === target ? { slot, itemId: stack.resource.id, nbt: stack.resource.nbt } : selection[i] ?? null);
    select(updated);
    const next = updated.findIndex((choice) => !choice);
    if (next >= 0) setActive(next);
    setMessage("");
  };
  const take = () => {
    const bag = getInventory();
    if (!preview || pending) return;
    const output = stencilTable ? pattern : undefined;
    const next = stencilTable
      ? output && blankSlot !== undefined && takeStencil(bag, stationId, output.id, blankSlot)
      : takeAssembly(bag, stationId, tool.id, selection);
    if (!next) {
      setMessage(bag.held ? "请先放下手持物品" : "组装部件已变动，请重新选择");
      return;
    }
    if (guest) {
      setPending(true);
      guest(output && blankSlot !== undefined
        ? { type: "tinkers-stencil", id: nodeId, output: output.id, slot: blankSlot }
        : { type: "tinkers-assemble", id: nodeId, tool: tool.id, parts: selection }, (accepted) => {
        setPending(false);
        if (accepted) { select([]); setActive(0); setMessage("已取出成品"); }
        else setMessage("组装失败，部件或手持物品已变动");
      });
    } else {
      setInventory(next);
      recordQuestCraft(output?.id ?? tool.id, 1);
      select([]);
      setActive(0);
      setMessage("已取出成品");
    }
  };
  const takePartRow = (row: number) => {
    const patternSlot = partSlots[row * 2], materialSlot = partSlots[row * 2 + 1];
    const patternId = linkedSlots[row];
    const pattern = patternId ? linked.get(patternId) : patternSlot;
    if (pending || pattern === undefined || materialSlot === undefined) return;
    const bag = getInventory();
    const next = takePart(bag, stationId, pattern, materialSlot);
    if (!next?.held) {
      setMessage(bag.held ? "请先放下手持物品" : "请检查材料数量及背包的余料空间");
      return;
    }
    if (guest) {
      setPending(true);
      guest({ type: "tinkers-part", id: nodeId, materialSlot,
        ...(typeof pattern === "number" ? { patternSlot: pattern } : { patternId: pattern.resource.id }) }, (accepted) => {
        setPending(false);
        setMessage(accepted ? "已取出部件" : "材料已变动或背包空间不足");
      });
    } else {
      setInventory(next);
      recordQuestCraft(next.held.resource.id, 1);
      setMessage("已取出部件");
    }
  };

  return createPortal(
    <div className="tinkers-assembly-overlay" data-browser-open={browser.open || undefined}
      onPointerDown={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) event.preventDefault();
      }}
      onPointerUp={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onMouseUp={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}>
      <section data-part-table={partTable || undefined} data-pattern-chests={linked.size > 0 || undefined} data-stencil-table={stencilTable || undefined} className="tinkers-assembly-window" ref={windowRef} tabIndex={-1}
        role="dialog" aria-modal="true" aria-label={tinkersStationLabel(stationId)}
        onKeyDown={(event) => event.stopPropagation()} onKeyUp={(event) => event.stopPropagation()}>
        {linked.size > 0 && <div className="tinkers-assembly-tools tinkers-linked-patterns" aria-label="模具箱子">
          {[...linked.values()].map((stack) => {
            const resource = display(stack.resource);
            return <button type="button" className="tinkers-item-slot" key={resource.id}
              aria-label={resourceLabel(resource)} aria-pressed={linkedSlots[active >> 1] === resource.id}
              onClick={() => selectLinked(stack.resource.id)}
              onPointerMove={(event) => setItemHover(event, stack)} onPointerLeave={() => setHover(null)}>
              <ResourceArt resource={resource} iconPixelSize={32} showBeforeFit />
            </button>;
          })}
        </div>}
        {!partTable && <div className="tinkers-assembly-tools" aria-label="工具">
          {stencilTable ? stencilPatterns.map((entry) => (
            <button type="button" className="tinkers-item-slot tinkers-stencil-choice" key={entry.id}
              aria-label={resourceLabel(entry)} title={resourceLabel(entry)} aria-pressed={entry.id === pattern?.id}
              onClick={() => { setPattern(entry); setMessage(""); }}>
              <span className="tinkers-atlas-icon" style={spritePosition(stencilIcons[entry.id])} aria-hidden />
            </button>
          )) : <>
          <button type="button" className="tinkers-item-slot" aria-label="修复和强化" title="修复和强化"
            aria-pressed={maintenance} onClick={() => {
              setTool(null); select([]); setActive(0); setMessage(""); setHover(null);
            }}><span className="tinkers-atlas-icon" style={spritePosition([3, 0])} aria-hidden /></button>
          {choices.map((entry) =>
            <button type="button" className="tinkers-item-slot" key={entry.id}
              aria-label={entry.name} title={entry.name} aria-pressed={entry.id === toolId} onClick={() => {
                setTool(entry.id); select([]); setActive(0); setMessage(""); setHover(null);
              }}><span className="tinkers-atlas-icon" style={spritePosition(graphicsByTool[entry.id].icon)} aria-hidden /></button>)}
          </>}
        </div>}
        <div className="tinkers-assembly-workspace">
          <header><strong>{tinkersStationLabel(stationId)}</strong><button type="button" onClick={close} aria-label="关闭">×</button></header>
          {partTable ? <div className="tinkers-part-layout">
            <div className="tinkers-part-grid" aria-label="部件加工输入">
              {partInputs.map((stack, index) => {
                const label = index % 2 ? "加工材料" : "部件模具";
                return <button type="button" className="tinkers-item-slot" key={index}
                  aria-label={label} aria-pressed={active === index} title={stack ? undefined : label}
                  onClick={() => setActive(index)}
                  onContextMenu={(event) => {
                    event.preventDefault(); setHover(null);
                    setPartSlots(partSlots.map((slot, i) => i === index ? undefined : slot));
                    if (index % 2 === 0)
                      setLinkedSlots((current) => current.map((id, i) => i === (index >> 1) ? undefined : id));
                  }}
                  onPointerMove={(event) => stack && setItemHover(event, stack)}
                  onPointerLeave={() => setHover(null)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const slot = event.dataTransfer.getData("application/x-fzgtnh-inventory-slot");
                    if (slot) accept(Number(slot), index);
                  }}>
                  {stack ? <ResourceArt resource={display(stack.resource)} iconPixelSize={32} showBeforeFit />
                    : <span className="tinkers-part-glyph" style={{ backgroundPosition: "-352px " + (index % 2 ? -36 * (1 + (index >> 1)) : 0) + "px" }} aria-hidden />}
                </button>;
              })}
            </div>
            <ArrowRight className="tinkers-assembly-arrow" size={34} aria-hidden />
            <div className="tinkers-part-grid" aria-label="部件与加工余料">
              {partOutputs.flatMap((result, row) => [
                <button type="button" className="tinkers-item-slot" key={row + ":output"} aria-label="取出部件"
                  disabled={!result || pending || !!inventory.held} onClick={() => takePartRow(row)}
                  onPointerMove={(event) => result && setItemHover(event, { resource: result.output, count: 1 })}
                  onPointerLeave={() => setHover(null)}>
                  {result && <ResourceArt resource={result.output} iconPixelSize={32} showBeforeFit />}
                </button>,
                <span className="tinkers-item-slot" key={row + ":remainder"} aria-label="返还余料"
                  onPointerMove={(event) => result?.remainder && setItemHover(event, { resource: result.remainder, count: 1 })}
                  onPointerLeave={() => setHover(null)}>
                  {result?.remainder && <ResourceArt resource={result.remainder} iconPixelSize={32} showBeforeFit />}
                </span>,
              ])}
            </div>
          </div> : <div className="tinkers-assembly-layout">
            {stencilTable ? (
              <button type="button" className="tinkers-item-slot tinkers-stencil-input"
                title="空白模具" aria-label="空白模具"
                onPointerMove={(event) => blank && setItemHover(event, blank)}
                onPointerLeave={() => setHover(null)}
                onContextMenu={(event) => { event.preventDefault(); setBlankSlot(undefined); setHover(null); }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const slot = event.dataTransfer.getData("application/x-fzgtnh-inventory-slot");
                  if (slot) accept(Number(slot));
                }}>
                {blank ? <img className="tinkers-stencil-item" src="/tconstruct-parts/blank-pattern.png" alt="" draggable={false} />
                  : <span className="tinkers-stencil-empty" aria-hidden />}
                {blank && <small className="inventory-count">{blank.count}</small>}
              </button>
            ) : maintenance ? (
              <div key="maintenance" className="tinkers-assembly-parts" role="group" aria-label="修复和强化槽位预览">
                {maintenanceSlots.slice(0, isToolForge(stationId) ? 4 : 3).map(({ label, x, y, glyph }) =>
                  <span key={label} className="tinkers-item-slot" title={label}
                    style={{ left: (x - 14) * 2, top: (y - 19) * 2 }}>
                    <span className="tinkers-atlas-icon" style={spritePosition(glyph)} aria-hidden />
                  </span>)}
              </div>
            ) : <div key={tool.id} className="tinkers-assembly-parts" aria-label="装配槽">
              {tool.parts.map((id, index) => {
                const label = tinkersPartLabels[id.split(":")[1]] ?? id;
                const part = parts[index];
                const [x, y] = graphics.positions[index];
                return <button type="button" className="tinkers-item-slot" key={index} aria-pressed={index === active}
                  aria-label={label} title={part ? undefined : label}
                  onPointerMove={(event) => part && setItemHover(event, { resource: part, count: 1 })}
                  onPointerLeave={() => setHover(null)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const slot = event.dataTransfer.getData("application/x-fzgtnh-inventory-slot");
                    if (slot) accept(Number(slot), index);
                  }}
                  style={{ left: (x - 14) * 2, top: (y - 19) * 2 }} onClick={() => setActive(index)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    select(selection.map((choice, i) => i === index ? null : choice));
                    setActive(index);
                  }}>
                  {part ? <ResourceArt resource={display(part)} iconPixelSize={32} showBeforeFit />
                    : <span className="tinkers-atlas-icon" style={spritePosition(graphics.glyphs[index])} aria-hidden />}
                </button>;
              })}
            </div>}
            <ArrowRight className="tinkers-assembly-arrow" size={34} aria-hidden />
            <div className="tinkers-assembly-result">
              <button type="button" className="tinkers-item-slot" aria-label="取出成品" onPointerMove={(event) => preview && setItemHover(event, { resource: preview, count: 1 })}
                onPointerLeave={() => setHover(null)} onClick={take} disabled={!preview || pending}>
                {preview && (stencilTable
                  ? <img className="tinkers-stencil-item" src={preview.iconPath} alt="" draggable={false} />
                  : <ResourceArt resource={preview} iconPixelSize={44} showBeforeFit />)}
              </button>
            </div>
          </div>}
          <div>物品栏</div>
          <div className="inventory-grid tinkers-assembly-inventory" aria-label="背包">
            {inventory.slots.map((stack, index) => {
              const item = stack && display(stack.resource);
              const remaining = stack ? stack.count - selection.filter((choice) =>
                choice?.slot === index && choice.itemId === stack.resource.id && choice.nbt === stack.resource.nbt).length : 0;
              return <button type="button" className="inventory-slot" key={index}
                data-hotbar={index >= HOTBAR_START ? "" : undefined}
                aria-label={item ? resourceLabel(item) : "空"}
                draggable={!inventory.held && !maintenance && remaining > 0}
                onDragStart={(event) => {
                  setHover(null);
                  event.dataTransfer.setData("application/x-fzgtnh-inventory-slot", String(index));
                  event.dataTransfer.effectAllowed = "copy";
                }}
                onPointerMove={(event) => stack && setItemHover(event, stack)}
                onPointerLeave={() => setHover(null)}
                onContextMenu={() => {
                  if (getInventory().held) placeHeld(index, true);
                }}
                onClick={() => {
                  if (getInventory().held) placeHeld(index, false);
                  else if (remaining > 0) accept(index);
                }}>
                {item && <BackpackItemArt resource={item} iconPixelSize={32} showBeforeFit />}
                {stack && stack.count > 1 && <small className="inventory-count">{stack.count}</small>}
              </button>;
            })}
          </div>
        </div>
        <aside className="tinkers-assembly-details">
          {partTable ? <>
            <h3>锻造工具部件</h3>
            <p>在同一行放入模具与材料，再点击右侧部件取出。模具可重复使用，余料返还背包。</p>
            <p>金属部件通过浇铸制作。</p>
            {partOutputs.map((result, row) => result &&
              <p key={row}>{resourceLabel(result.output)} · 消耗材料 ×{result.count}</p>)}
          </> : stencilTable ? <>
            <h3>{pattern ? resourceLabel(pattern) : "模具加工台"}</h3>
            <p>选择左侧模板，再从背包放入空白模具。</p>
            <p>每次取出一张模板消耗一个空白模具。</p>
          </> : maintenance ? <>
            <h3>修复和强化</h3>
            <p>在 GTNH 中，这一页用于修复耐久或为工具添加强化。</p>
            <p>修复和强化规则尚未接入。</p>
          </> : <>
          <h3>{tool.name}</h3>
          <h4>GTNH 工具说明</h4>
          <p className="tinkers-tool-description">{toolInfo[tool.id.split(":")[1]]}</p>
          <h4>装配需求</h4>
          <p>{tool.forge ? "工具装配台" : "工具组装台或工具装配台"}</p>
          <ul>
            {Array.from(new Set(tool.parts)).map((id) =>
              <li key={id}>{tinkersPartLabels[id.split(":")[1]] ?? id} ×{tool.parts.filter((part) => part === id).length}</li>)}
          </ul>
          {tool.id === "tconstruct:boltammo" && <p>弩箭杆由金属浇铸到手柄上制成。</p>}
          {result && <h4>成品属性</h4>}
            {result && <dl>
              <dt>耐久</dt><dd>{result.stats.TotalDurability.toLocaleString()}</dd>
              <dt>攻击力</dt><dd>{result.stats.Attack / 2} 心</dd>
              <dt>采掘等级</dt><dd>{result.stats.HarvestLevel}</dd>
              <dt>采掘速度</dt><dd>{result.stats.MiningSpeed / 100}</dd>
              {result.stats.DrawSpeed !== undefined && <><dt>拉弓时间</dt><dd>{result.stats.DrawSpeed} tick</dd></>}
              {result.stats.FlightSpeed !== undefined && <><dt>箭矢速度</dt><dd>{Number(result.stats.FlightSpeed.toFixed(3))}</dd></>}
              {result.stats.Mass !== undefined && <><dt>重量</dt><dd>{Number(result.stats.Mass.toFixed(4))}</dd></>}
              {result.stats.Accuracy !== undefined && <><dt>准确度</dt><dd>{result.stats.Accuracy}%</dd></>}
              {result.stats.BreakChance !== undefined && <><dt>损坏几率</dt><dd>{Number((100 * result.stats.BreakChance).toFixed(3))}%</dd></>}
            </dl>}
          {message && <small role="status">{message}</small>}
          </>}
        </aside>
      </section>
      {hover && !browser.open && !inventory.held && <McFloatingTip x={hover.x} y={hover.y} zIndex={12001}
        lines={inventoryTipLines(hover.stack, display(hover.stack.resource))} />}
    </div>, document.body,
  );
}
