import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ResourceArt } from "../../items/ResourceArt";
import { resourceLabel } from "../../items/types";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import { LanGuestActions } from "../../lan/guest-actions";
import { recordQuestCraft } from "../../quests/progress";
import {
  assembledTool, assemblyPart, assemblyTools, isToolForge, previewAssembly, takeAssembly,
  tinkersStationLabel, type AssemblySelection,
} from "./assembly";
import layout from "./assembly-layout.json";
import { ArrowRight } from "lucide-react";
import "./tool-assembly.css";

const partLabels: Record<string, string> = {
  pickaxehead: "镐头", shovelhead: "锹头", hatchethead: "斧刃", swordblade: "剑刃",
  toolrod: "手柄", binding: "绑定结", wideguard: "宽护手", handguard: "护手", crossbar: "十字柄",
  frypanhead: "盘面", signhead: "牌板", knifeblade: "刀刃", fullguard: "大型护手", chiselhead: "凿头",
  scytheblade: "镰刀刀刃", toughrod: "坚韧手柄", toughbinding: "坚韧绑定结", broadaxehead: "宽斧刃",
  heavyplate: "大板", largeswordblade: "宽剑刃", excavatorhead: "开掘铲头", hammerhead: "锤头",
  arrowhead: "箭头", shurikenpart: "手里剑部件", bowlimbpart: "弓臂", bowstring: "弓弦",
  crossbowbodypart: "弩身", crossbowlimbpart: "弩臂", arrowshaft: "箭杆", fletching: "箭羽", boltpart: "弩箭杆",
};

const graphicsByTool: Readonly<Record<string, { icon: number[]; glyphs: number[][]; positions: number[][] }>> = layout;
const spritePosition = ([x, y]: number[]) => ({ backgroundPosition: (-x * 36) + "px " + (-y * 36) + "px" });

export function ToolAssembly({ nodeId, stationId, close }: { nodeId: string; stationId: string; close: () => void }) {
  const guest = useContext(LanGuestActions);
  const { inventory } = useInventory();
  const display = useStackDisplay(inventory.slots);
  const [toolId, setTool] = useState(assemblyTools[0].id);
  const [selection, select] = useState<AssemblySelection[]>([]);
  const [active, setActive] = useState(0);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const windowRef = useRef<HTMLElement>(null);
  const tool = assemblyTools.find((entry) => entry.id === toolId)!;
  useEffect(() => { windowRef.current?.focus(); }, []);
  const parts = tool.parts.map((_, index) => {
    const choice = selection[index];
    if (!choice) return undefined;
    const stack = inventory.slots[choice.slot];
    return stack && stack.resource.id === choice.itemId && stack.resource.nbt === choice.nbt ? stack.resource : undefined;
  });
  const preview = previewAssembly(tool, parts);
  const result = preview && assembledTool(preview);
  const graphics = graphicsByTool[tool.id];
  const choices = Object.keys(graphicsByTool).flatMap((id) => {
    const entry = assemblyTools.find((candidate) => candidate.id === id);
    return entry && (isToolForge(stationId) || !entry.forge) ? [entry] : [];
  });
  const accept = (slot: number) => {
    const stack = inventory.slots[slot];
    if (!stack || !assemblyPart(stack.resource, tool.parts[active])) return;
    const reserved = selection.filter((entry, index) => index !== active && entry?.slot === slot).length;
    if (reserved >= stack.count) return;
    const updated = Array.from({ length: tool.parts.length }, (_, i) =>
      i === active ? { slot, itemId: stack.resource.id, nbt: stack.resource.nbt } : selection[i] ?? null);
    select(updated);
    const next = updated.findIndex((choice) => !choice);
    if (next >= 0) setActive(next);
    setMessage("");
  };
  const take = () => {
    const bag = getInventory();
    if (!preview || pending) return;
    const next = takeAssembly(bag, stationId, tool.id, selection);
    if (!next) {
      setMessage(bag.held ? "请先放下手持物品" : "组装部件已变动，请重新选择");
      return;
    }
    if (guest) {
      setPending(true);
      guest({ type: "tinkers-assemble", id: nodeId, tool: tool.id, parts: selection }, (accepted) => {
        setPending(false);
        if (accepted) { select([]); setActive(0); setMessage("已取出成品"); }
        else setMessage("组装失败，部件或手持物品已变动");
      });
    } else {
      setInventory(next);
      recordQuestCraft(tool.id, 1);
      select([]);
      setActive(0);
      setMessage("已取出成品");
    }
  };
  return createPortal(
    <div className="tinkers-assembly-overlay" onPointerDown={(event) => {
      event.stopPropagation();
      if (event.target === event.currentTarget) close();
    }} onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
      <section className="tinkers-assembly-window" ref={windowRef} tabIndex={-1}
        role="dialog" aria-modal="true" aria-label={tinkersStationLabel(stationId)} onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") close();
        }}>
        <div className="tinkers-assembly-tools" aria-label="工具">
          {choices.map((entry) =>
            <button type="button" className="tinkers-item-slot" key={entry.id}
              aria-label={entry.name} title={entry.name} aria-pressed={entry.id === tool.id} onClick={() => {
                setTool(entry.id); select([]); setActive(0); setMessage("");
              }}><span className="tinkers-atlas-icon" style={spritePosition(graphicsByTool[entry.id].icon)} aria-hidden /></button>)}
        </div>
        <div className="tinkers-assembly-workspace">
          <header><strong>{tinkersStationLabel(stationId)}</strong><button type="button" onClick={close} aria-label="关闭">×</button></header>
          <div className="tinkers-assembly-layout">
            <div className="tinkers-assembly-parts" aria-label="装配槽">
              {tool.parts.map((id, index) => {
                const label = partLabels[id.split(":")[1]] ?? id;
                const part = parts[index];
                const [x, y] = graphics.positions[index];
                return <button type="button" className="tinkers-item-slot" key={index} aria-pressed={index === active}
                  aria-label={label} title={part ? resourceLabel(part) : label}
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
            </div>
            <ArrowRight className="tinkers-assembly-arrow" size={34} aria-hidden />
            <div className="tinkers-assembly-result">
              <button type="button" className="tinkers-item-slot" aria-label="取出成品" title="取出成品" onClick={take} disabled={!preview || pending}>
                {preview && <ResourceArt resource={preview} iconPixelSize={44} showBeforeFit />}
              </button>
            </div>
          </div>
          <div>物品栏</div>
          <div className="tinkers-assembly-inventory" aria-label="背包">
          {inventory.slots.map((stack, index) => {
            const item = stack && display(stack.resource);
            const remaining = stack ? stack.count - selection.filter((choice) =>
              choice?.slot === index && choice.itemId === stack.resource.id).length : 0;
            return <button type="button" className="tinkers-item-slot" key={index} disabled={!item || remaining <= 0 || !assemblyPart(item, tool.parts[active])}
              title={item ? resourceLabel(item) : undefined} onClick={() => accept(index)}>
              {item && <ResourceArt resource={item} iconPixelSize={30} showBeforeFit />}
              {remaining > 1 && <small>{remaining}</small>}
            </button>;
          })}
        </div>
        </div>
        <aside className="tinkers-assembly-details">
          <h3>{tool.name}</h3>
          <p>{tool.parts.map((id) => partLabels[id.split(":")[1]] ?? id).join(" · ")}</p>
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
        </aside>
      </section>
    </div>, document.body,
  );
}
