import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory, useInventory } from "../../../inventory/store";
import type { Stack } from "../../../inventory/model";
import { useStackDisplay } from "../../../inventory/useStackDisplay";
import { McTipLines, type McTipLine } from "../../../items/nei/McTip";
import { inventoryTipLines } from "../../../inventory/stack-tip";
import { getUiScale } from "../../../original/ui-scale";
import { ResourceArt } from "../../../items/ResourceArt";
import { resourceLabel } from "../../../items/types";
import { readBook } from "../../../quests/book-data";
import type { QuestIndex } from "../../../quests/types";
import { useQuestProgress } from "../../../quests/progress";
import { LanGuestActions } from "../../../lan/guest-actions";
import { openCardActions } from "../../board/BoardContextMenu";
import type { MachineNode } from "../MachineCard";
import { EMPTY_VENDING_SLOTS, VENDING_ART, vendingCurrencies, vendingDeposit, vendingPurchase, vendingSlotAction, vendingTrades, vendingWithdraw, type VendingArea, type VendingSlots } from "./vending";
import "../../containers/chests/chest-card.css";
import "./vending.css";

const categories = [
  ["all", "全部"], ["components", "部件"], ["raw", "原料"], ["farming", "农业"],
  ["chemistry", "化学"], ["magic", "魔法"], ["bees", "养蜂"], ["misc", "杂项"],
] as const;

type SlotMode = "click" | "shift" | "drag" | "gather";

function VendingWindow({ id, slots, close }: { id: string; slots: VendingSlots; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { getNode, updateNodeData } = useReactFlow<MachineNode>();
  const drag = useRef<{ area: VendingArea; indices: number[]; pointer: number; right: boolean } | undefined>(undefined);
  const quickMove = useRef<{ pointer: number; visited: Set<string> } | undefined>(undefined);
  const lastPickup = useRef<{ area: VendingArea; index: number; time: number } | undefined>(undefined);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [tip, setTip] = useState<McTipLine[]>();
  const guest = useContext(LanGuestActions);
  const { inventory } = useInventory();
  const { completed } = useQuestProgress();
  const unlocked = useMemo(() => new Set(completed), [completed]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState<string>();
  const [questIndex, setQuestIndex] = useState<QuestIndex["quests"]>();
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(Date.now);
  const search = query.trim().toLowerCase();
  const goods = useMemo(() => vendingTrades.filter((trade) =>
    (category === "all" || trade.category === category) &&
    (!search || trade.outputs.some(({ resource }) =>
      [resourceLabel(resource), resource.id, resource.displayName].some((text) => text?.toLowerCase().includes(search))))),
    [category, search]);
  const trade = goods.find((entry) => entry.id === selected) ?? goods[0];
  const balance = inventory.vendingWallet?.balance;
  const cooldown = trade ? Math.max(0, Math.ceil(((inventory.vendingWallet?.cooldowns[trade.group] ?? 0) - now) / 1000)) : 0;
  const required = trade?.quests.filter((quest) => !unlocked.has(quest)) ?? [];
  const display = useStackDisplay([...inventory.slots, ...slots.input, ...slots.output, inventory.held]);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useEffect(() => {
    let active = true;
    void readBook<QuestIndex>("index").then((index) => { if (active) setQuestIndex(index.quests); }, () => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function applySlot(area: VendingArea, indices: number[], mode: SlotMode, right = false) {
    setTip(undefined);
    if (guest) { guest({ type: "vending-slot", id, area, indices, mode, right }); return; }
    const node = getNode(id);
    if (!node) return;
    const result = vendingSlotAction(node.data.vendingSlots ?? EMPTY_VENDING_SLOTS, getInventory(), area, indices, mode, right);
    if (!result) return;
    if (result.state !== node.data.vendingSlots) updateNodeData(id, { vendingSlots: result.state });
    setInventory(result.inventory);
  }

  useEffect(() => {
    const finish = (event: PointerEvent) => {
      if (quickMove.current?.pointer === event.pointerId) quickMove.current = undefined;
      const current = drag.current;
      if (!current || current.pointer !== event.pointerId) return;
      drag.current = undefined;
      applySlot(current.area, current.indices, current.indices.length > 1 ? "drag" : "click", current.right);
    };
    const cancel = () => { drag.current = undefined; lastPickup.current = undefined; quickMove.current = undefined; };
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
    };
  });

  function deposit() {
    const bag = getInventory();
    const next = vendingDeposit(bag, -1);
    if (!next) { setMessage("背包没有可存入的硬币"); return; }
    if (guest) guest({ type: "vending-deposit", id, slot: -1 },
      (accepted) => setMessage(accepted ? "已存入钱包" : "存入失败"));
    else { setInventory(next); setMessage("已存入钱包"); }
  }

  function renderSlot(area: VendingArea, stack: Stack | null, index: number) {
    const resource = stack && display(stack.resource);
    return <button key={index} type="button" className="inventory-slot"
      aria-label={stack && resource ? resourceLabel(resource) + " ×" + stack.count : "空格 " + (index + 1)}
      onPointerDown={(event) => {
        if (!event.isPrimary || (event.button !== 0 && event.button !== 2)) return;
        event.preventDefault();
        const right = event.button === 2;
        const previous = lastPickup.current;
        lastPickup.current = undefined;
        if (event.shiftKey) {
          if (!right) quickMove.current = { pointer: event.pointerId, visited: new Set([area + ":" + index]) };
          applySlot(area, [index], "shift", right);
          return;
        }
        if (!right && previous?.area === area && previous.index === index && performance.now() - previous.time < 350) {
          applySlot(area, [index], "gather"); return;
        }
        if (getInventory().held && area !== "output") {
          drag.current = { area, indices: [index], pointer: event.pointerId, right };
        } else {
          if (!right && stack && !getInventory().held) lastPickup.current = { area, index, time: performance.now() };
          applySlot(area, [index], "click", right);
        }
      }}
      onPointerEnter={(event) => {
        const sweep = quickMove.current;
        const key = area + ":" + index;
        if (sweep?.pointer === event.pointerId && event.shiftKey && (event.buttons & 1) && !sweep.visited.has(key)) {
          sweep.visited.add(key);
          applySlot(area, [index], "shift");
          return;
        }
        const current = drag.current;
        if (current?.area === area && current.pointer === event.pointerId && !current.indices.includes(index))
          current.indices.push(index);
        if (stack && resource && !getInventory().held) setTip(inventoryTipLines(stack, resource));
      }}
      onPointerLeave={() => setTip(undefined)}
      onClick={(event) => { if (!event.detail) applySlot(area, [index], event.shiftKey ? "shift" : "click"); }}>
      {stack && resource && <><ResourceArt resource={resource} iconPixelSize={32} />
        <span className="inventory-count">{stack.count}</span></>}
    </button>;
  }

  function tradeTip(entry: (typeof vendingTrades)[number]): McTipLine[] {
    const seconds = Math.max(0, Math.ceil(((inventory.vendingWallet?.cooldowns[entry.group] ?? 0) - Date.now()) / 1000));
    const locked = entry.quests.filter((quest) => !unlocked.has(quest));
    const label = (stack: Stack) => stack.count + " × " + resourceLabel(stack.resource);
    return [
      ...entry.outputs.map((stack) => ({ text: label(stack), tone: "name" as const })),
      { text: "需要", tone: "hint" },
      ...Object.entries(entry.coins).flatMap(([key, count]) =>
        count === undefined ? [] : [{ text: count + " " + resourceLabel(vendingCurrencies[key]).replace(/\$1$/, "") }]),
      ...entry.inputs.map((stack) => ({ text: label(stack) })),
      ...entry.catalysts.map((stack) => ({ text: label(stack) + "（不消耗）" })),
      ...locked.map((quest) => ({ text: "未完成 · " + (questIndex?.[quest]?.title ?? "前置任务") })),
      ...(entry.cooldown ? [{ text: seconds ? "冷却剩余 " + seconds + " 秒" : "剩余交易次数 1 / 1" },
        { text: "每组交易冷却 " + entry.cooldown + " 秒" }] : []),
    ];
  }

  function withdraw(key: string) {
    if (guest) {
      guest({ type: "vending-withdraw", id, currency: key },
        (accepted) => setMessage(accepted ? "已取出硬币" : "无法取出硬币"));
      return;
    }
    const next = vendingWithdraw(getInventory(), key);
    if (!next) { setMessage("背包空间不足或没有硬币"); return; }
    setInventory(next);
    setMessage("已取出硬币");
  }

  function buy() {
    if (!trade) return;
    if (guest) {
      guest({ type: "vending-buy", id, trade: trade.id }, (accepted) => setMessage(accepted ? "货物已放入输出槽" : "交易未完成"));
      return;
    }
    const node = getNode(id);
    if (!node) return;
    const result = vendingPurchase(node.data.vendingSlots ?? EMPTY_VENDING_SLOTS, getInventory(), trade.id, completed);
    if (typeof result === "string") { setMessage(result); return; }
    updateNodeData(id, { vendingSlots: result.state });
    setInventory(result.inventory);
    setNow(Date.now());
    setMessage("货物已放入输出槽");
  }

  return createPortal(<dialog ref={ref} className="vending-dialog ui-zoom" aria-label="自动售货机"
    onPointerMove={(event) => setPointer({ x: event.clientX, y: event.clientY })}
    onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}
    onKeyDown={(event) => event.stopPropagation()} onCancel={(event) => { event.preventDefault(); close(); }}>
    <header>
      <strong>自动售货机</strong>
      <input type="search" aria-label="搜索商品" placeholder="搜索商品" value={query}
        onChange={(event) => { setQuery(event.target.value); setMessage(""); }} />
      <button type="button" onClick={close} aria-label="关闭自动售货机">×</button>
    </header>
    <div className="vending-layout">
      <nav aria-label="商品分类" className="vending-categories">
        {categories.map(([key, label]) => <button key={key} type="button" title={label} aria-label={label}
          aria-pressed={category === key} onClick={() => { setCategory(key); setMessage(""); }}>
          <img src={"/vending-icons/" + key + ".png"} alt="" />
        </button>)}
      </nav>
      <div className="vending-main">
        <section className="vending-goods" aria-label="商品">
          {goods.map((entry) => {
            const output = entry.outputs[0];
            const name = resourceLabel(output.resource);
            const locked = entry.quests.some((quest) => !unlocked.has(quest));
            return <button key={entry.id} type="button" className="vending-good"
              aria-pressed={trade?.id === entry.id} data-locked={locked || undefined} aria-label={name + (locked ? " · 未解锁" : "")}
              onPointerEnter={() => setTip(tradeTip(entry))} onPointerLeave={() => setTip(undefined)}
              onClick={() => { setSelected(entry.id); setMessage(""); }}>
              <span>{output.count.toLocaleString()}</span>
              <ResourceArt resource={output.resource} iconPixelSize={34} />
            </button>;
          })}
          {!goods.length && <p>没有匹配的商品。</p>}
        </section>
        <section className="vending-wallet" aria-label="钱包">
          <h3>钱包 <button type="button" onClick={deposit}>存入背包硬币</button></h3>
          {Object.entries(vendingCurrencies).map(([key, resource]) => <div className="vending-coin" key={key}
            title={resourceLabel(resource)}>
            <ResourceArt resource={resource} iconPixelSize={19} />
            <span>{resourceLabel(resource).replace(/\$1$/, "")}</span>
            <button type="button" className="vending-withdraw" disabled={!balance?.[key]}
              title="取出此种硬币" onClick={() => withdraw(key)}>{(balance?.[key] ?? 0).toLocaleString()}</button>
          </div>)}
        </section>
      <section className="vending-backpack" aria-label="背包">
        <h3>背包</h3>
        <div className="vending-inventory chest-grid">
          {inventory.slots.map((stack, index) => renderSlot("bag", stack, index))}
        </div>
      </section>
      </div>
      <section className="vending-trade" aria-label="交易详情">
        <h3>输入</h3>
        <div className="chest-grid vending-input-slots">{slots.input.map((stack, index) => renderSlot("input", stack, index))}</div>
        <h3>输出</h3>
        <div className="chest-grid vending-output-slots">{slots.output.map((stack, index) => renderSlot("output", stack, index))}</div>
        {trade && <>
          <button type="button" disabled={!!required.length || cooldown > 0} onClick={buy}>
            {required.length ? "未解锁" : cooldown ? "冷却 " + cooldown + " 秒" : "交易"}
          </button>
        </>}
        {message && <p role="status">{message}</p>}
      </section>
    </div>
    {tip && !inventory.held && <div className="mc-tip vending-pointer-tip"
      style={{ left: Math.max(4, Math.min(pointer.x / getUiScale() + 12, window.innerWidth / getUiScale() - 290)),
        top: Math.max(4, Math.min(pointer.y / getUiScale() + 12, window.innerHeight / getUiScale() - 160)) }}>
      <McTipLines lines={tip} />
    </div>}
    {inventory.held && <div className="vending-pointer-tip vending-held" aria-hidden
      style={{ left: pointer.x / getUiScale() + 8, top: pointer.y / getUiScale() + 8 }}>
      <ResourceArt resource={display(inventory.held.resource)} iconPixelSize={28} />
      <span className="inventory-count">{inventory.held.count}</span>
    </div>}
  </dialog>, document.body);
}

export function VendingCard({ id, data, selected }: NodeProps<MachineNode>) {
  const [open, setOpen] = useState(false);
  return <div className="cc-card base-empty-card vending-card" data-node-glance-root=""
    data-selected={selected ? "" : undefined} onDoubleClick={(event) => {
      if (!(event.target as HTMLElement).closest("button")) setOpen(true);
    }}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <div className="cc-name">{data.title}</div>
    </div>
    <div className="cc-pic" title="双击打开自动售货机">
      <img className="cc-art" src={VENDING_ART} alt="" draggable={false} />
    </div>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} aria-hidden
      style={{ backgroundImage: "url(" + VENDING_ART + ")" }} />
    {open && <VendingWindow id={id} slots={data.vendingSlots ?? EMPTY_VENDING_SLOTS} close={() => setOpen(false)} />}
  </div>;
}
