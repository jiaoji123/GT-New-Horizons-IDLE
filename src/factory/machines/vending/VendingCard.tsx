import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { NodeProps } from "@xyflow/react";
import { getInventory, setInventory, useInventory } from "../../../inventory/store";
import type { Stack } from "../../../inventory/model";
import { useStackDisplay } from "../../../inventory/useStackDisplay";
import { ResourceArt } from "../../../items/ResourceArt";
import { resourceLabel } from "../../../items/types";
import { readBook } from "../../../quests/book-data";
import type { QuestIndex } from "../../../quests/types";
import { useQuestProgress } from "../../../quests/progress";
import { LanGuestActions } from "../../../lan/guest-actions";
import { openCardActions } from "../../board/BoardContextMenu";
import type { MachineNode } from "../MachineCard";
import { useMachinePicture } from "../useMachinePicture";
import { VENDING_ITEM, vendingCurrencies, vendingDeposit, vendingPurchase, vendingTrades, vendingWithdraw } from "./vending";
import "../../containers/chests/chest-card.css";
import "./vending.css";

const categories = [
  ["all", "全部"], ["components", "部件"], ["raw", "原料"], ["farming", "农业"],
  ["chemistry", "化学"], ["magic", "魔法"], ["bees", "养蜂"], ["misc", "杂项"],
] as const;

function TradeStack({ stack }: { stack: Stack }) {
  return <span className="vending-stack" title={resourceLabel(stack.resource) + " ×" + stack.count}>
    <ResourceArt resource={stack.resource} iconPixelSize={28} />
    <small>{stack.count.toLocaleString()}</small>
  </span>;
}

function VendingWindow({ id, close }: { id: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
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
  const display = useStackDisplay(inventory.slots);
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

  function deposit(index: number) {
    const next = vendingDeposit(getInventory(), index);
    if (!next) { setMessage("点击背包中的硬币可存入钱包"); return; }
    if (guest) guest({ type: "vending-deposit", id, slot: index },
      (accepted) => setMessage(accepted ? "已存入钱包" : "存入失败"));
    else { setInventory(next); setMessage("已存入钱包"); }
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
      guest({ type: "vending-buy", id, trade: trade.id }, (accepted) => setMessage(accepted ? "已放入背包" : "交易未完成"));
      return;
    }
    const result = vendingPurchase(getInventory(), trade.id, completed);
    if (typeof result === "string") { setMessage(result); return; }
    setInventory(result);
    setNow(Date.now());
    setMessage("已放入背包");
  }

  return createPortal(<dialog ref={ref} className="vending-dialog ui-zoom" aria-label="自动售货机"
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
              aria-pressed={trade?.id === entry.id} data-locked={locked || undefined} title={name + (locked ? " · 未解锁" : "")}
              onClick={() => { setSelected(entry.id); setMessage(""); }}>
              <span>{output.count.toLocaleString()}</span>
              <ResourceArt resource={output.resource} iconPixelSize={34} />
            </button>;
          })}
          {!goods.length && <p>没有匹配的商品。</p>}
        </section>
        <section className="vending-wallet" aria-label="钱包">
          <h3>钱包</h3>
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
          {inventory.slots.map((stack, index) => <button key={index} type="button" className="inventory-slot"
            title={stack ? resourceLabel(display(stack.resource)) : "空格"}
            onClick={() => { if (stack) deposit(index); }}>
            {stack && <><ResourceArt resource={display(stack.resource)} iconPixelSize={32} />
              <span className="inventory-count">{stack.count}</span></>}
          </button>)}
        </div>
      </section>
      </div>
      <section className="vending-trade" aria-label="交易详情">
        {trade && <>
          <h3>输入</h3>
          <div className="vending-stacks vending-input-slots">
            {Object.entries(trade.coins).map(([key, value]) => value !== undefined && vendingCurrencies[key] &&
              <TradeStack key={key} stack={{ resource: vendingCurrencies[key], count: value }} />)}
            {trade.inputs.map((stack, i) => <TradeStack key={"input"+i} stack={stack} />)}
            {Array.from({ length: Math.max(0, 8 - Object.keys(trade.coins).length - trade.inputs.length) }, (_, index) =>
              <span key={"empty" + index} className="vending-stack" aria-hidden />)}
          </div>
          {trade.catalysts.length > 0 && <><h4>需持有</h4><div className="vending-stacks">
            {trade.catalysts.map((stack, i) => <TradeStack key={i} stack={stack} />)}
          </div></>}
          <h3>输出</h3>
          <div className="vending-stacks vending-output-slots">{trade.outputs.map((stack, i) => <TradeStack key={i} stack={stack} />)}</div>
          {required.length > 0 && <ul>{required.map((quest) => <li key={quest}>{questIndex?.[quest]?.title ?? "前置任务未完成"}</li>)}</ul>}
          <button type="button" disabled={!!required.length || cooldown > 0} onClick={buy}>
            {required.length ? "未解锁" : cooldown ? "冷却 " + cooldown + " 秒" : "交易"}
          </button>
        </>}
        {message && <p role="status">{message}</p>}
      </section>
    </div>
  </dialog>, document.body);
}

export function VendingCard({ id, data, selected }: NodeProps<MachineNode>) {
  const [open, setOpen] = useState(false);
  const picture = useMachinePicture(VENDING_ITEM);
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
      {picture && <span className="cc-machine base-machine-art"><ResourceArt resource={picture} iconPixelSize={86} /></span>}
    </div>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} aria-hidden
      style={picture?.iconPath ? { backgroundImage: "url(" + JSON.stringify(picture.iconPath) + ")" } : undefined} />
    {open && <VendingWindow id={id} close={() => setOpen(false)} />}
  </div>;
}
