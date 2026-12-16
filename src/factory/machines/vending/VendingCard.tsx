import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ButtonHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory, useInventory } from "../../../inventory/store";
import type { Stack } from "../../../inventory/model";
import { useStackDisplay } from "../../../inventory/useStackDisplay";
import { McTipLines, type McTipLine } from "../../../items/nei/McTip";
import { inventoryTipLines } from "../../../inventory/stack-tip";
import { getUiScale } from "../../../original/ui-scale";
import { getSpriteFitScale } from "../../../items/nei/sprite-fit";
import { ResourceArt } from "../../../items/ResourceArt";
import { BackpackItemArt } from "../../../inventory/BackpackItemArt";
import { resourceLabel } from "../../../items/types";
import { readBook } from "../../../quests/book-data";
import type { QuestIndex } from "../../../quests/types";
import { useQuestProgress } from "../../../quests/progress";
import { LanGuestActions } from "../../../lan/guest-actions";
import { useDebugMode } from "../../board/debug-mode";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import type { MachineNode } from "../MachineCard";
import { EMPTY_VENDING_SLOTS, VENDING_ART, vendingCurrencies, vendingDeposit, vendingEjectItems, vendingPurchase, vendingSlotAction, vendingTrades, vendingWithdraw, type VendingArea, type VendingSlots } from "./vending";
import "../../containers/chests/chest-card.css";
import "./vending.css";

const categories = [
  ["all", "全部"], ["components", "部件"], ["raw", "原料"], ["farming", "农业"],
  ["chemistry", "化学"], ["magic", "魔法"], ["bees", "养蜂"], ["misc", "杂项"],
] as const;

type SlotMode = "click" | "shift" | "drag" | "gather" | "collect-output";

const preferencesKey = "fzgtnh.vending.preferences";
function readPreferences(): { favourites: string[]; sort: "smart" | "alphabet"; hideCoins: boolean } {
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? "{}");
    return {
      favourites: Array.isArray(saved.favourites) ? saved.favourites.filter((id: unknown) => typeof id === "string") : [],
      sort: saved.sort === "alphabet" ? "alphabet" : "smart",
      hideCoins: saved.hideCoins === true,
    };
  } catch {
    return { favourites: [], sort: "smart", hideCoins: false };
  }
}
const outputLayers = 12;
const walletSuffixes = ["", "K", "M", "B", "T", "Q"];

function formatWalletBalance(balance: number) {
  let tier = 0;
  while (balance >= 1000 && tier < walletSuffixes.length - 1) {
    balance /= 1000;
    tier += 1;
  }
  return Math.trunc(balance) + walletSuffixes[tier];
}
const currencyOrder = ["adventure", "cook", "forestry", "technician", "bees", "darkWizard", "smith", "witch",
  "blood", "farmer", "space", "chemist", "flower", "survivor"];
const firstItem = (trade: (typeof vendingTrades)[number]) => trade.outputs[0].resource;
const meta = (id: string) => Number(id.split("@")[1] ?? 0);

function VendingWindow({ id, slots, close }: { id: string; slots: VendingSlots; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const goldFilter = useId();
  const { getNode, updateNodeData } = useReactFlow<MachineNode>();
  const drag = useRef<{ area: VendingArea; indices: number[]; pointer: number; right: boolean } | undefined>(undefined);
  const quickMove = useRef<{ pointer: number; visited: Set<string> } | undefined>(undefined);
  const lastOutputPickup = useRef<{ index: number; time: number; x: number; y: number }>();
  const lastPickup = useRef<{ area: VendingArea; index: number; time: number } | undefined>(undefined);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [tip, setTip] = useState<McTipLine[]>();
  const [outputMenu, setOutputMenu] = useState<{ x: number; y: number }>();
  const [hoveredTrade, setHoveredTrade] = useState<(typeof vendingTrades)[number]>();
  const guest = useContext(LanGuestActions);
  const debugPurchase = useDebugMode() && !guest;
  const { inventory } = useInventory();
  const { completed } = useQuestProgress();
  const unlocked = useMemo(() => new Set(completed), [completed]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [preferences, setPreferences] = useState(readPreferences);
  const { favourites, sort, hideCoins } = preferences;
  const [questIndex, setQuestIndex] = useState<QuestIndex["quests"]>();
  const [message, setMessage] = useState("");
  const previousOutput = useRef(slots.output);
  const [dropSequence, setDropSequence] = useState<Record<number, { sequence: number; delay: number }>>({});
  useLayoutEffect(() => {
    const previous = previousOutput.current;
    previousOutput.current = slots.output;
    const arrivals = slots.output.flatMap((stack, index) =>
      stack && stack.count > (previous[index]?.count ?? 0) ? [index] : []);
    if (arrivals.length) setDropSequence((current) => {
      const next = { ...current };
      let delay = 0;
      for (const [position, index] of arrivals.entries()) {
        const queued = arrivals.length - position;
        // GTNH uses ten ticks, divided by the natural logarithm of the queue size for longer queues.
        delay += Math.max(1, Math.floor(10 / Math.max(1, Math.log(queued)))) * 50;
        next[index] = { sequence: (next[index]?.sequence ?? 0) + 1, delay };
      }
      return next;
    });
  }, [slots.output]);
  const [now, setNow] = useState(Date.now);
  const search = query.trim().toLowerCase();
  const balance = inventory.vendingWallet?.balance;
  const tab = category === "favourites" && !favourites.length ? "all" : category;
  const { goods, unavailable } = useMemo(() => {
    const saved = new Set(favourites);
    const rows = vendingTrades.filter((trade) =>
      (tab === "all" || (tab === "favourites" ? saved.has(trade.id) : trade.category === tab)) &&
      (!search || trade.outputs.some(({ resource }) =>
        [resourceLabel(resource), resource.id, resource.displayName].some((text) => text?.toLowerCase().includes(search)))));
    const unavailable = new Map<string, string>();
    const ranks = new Map(rows.map((trade) => {
      const result = vendingPurchase(slots, inventory, trade.id, completed, now, debugPurchase);
      if (typeof result === "string") unavailable.set(trade.id, result);
      const locked = !debugPurchase && trade.quests.some((quest) => !unlocked.has(quest));
      const tradeable = typeof result !== "string";
      return [trade.id, locked ? 5 : tradeable ? (!debugPurchase && trade.cooldown ? 2 : 1) : (!debugPurchase && trade.cooldown ? 3 : 4)] as const;
    }));
    rows.sort((a, b) => {
      const favourite = Number(saved.has(b.id)) - Number(saved.has(a.id));
      if (favourite) return favourite;
      const first = firstItem(a), second = firstItem(b);
      if (sort === "alphabet") {
        const left = resourceLabel(first), right = resourceLabel(second);
        return left < right ? -1 : left > right ? 1 : 0;
      }
      const cooldowns = debugPurchase ? undefined : inventory.vendingWallet?.cooldowns;
      return ranks.get(a.id)! - ranks.get(b.id)! ||
        Math.max(0, (cooldowns?.[b.group] ?? 0) - now) - Math.max(0, (cooldowns?.[a.group] ?? 0) - now) ||
        first.id.split("@")[0].localeCompare(second.id.split("@")[0], "en") || meta(first.id) - meta(second.id);
    });
    return { goods: rows, unavailable };
  }, [tab, search, favourites, sort, unlocked, completed, slots, inventory, now, debugPurchase]);
  useEffect(() => {
    try { localStorage.setItem(preferencesKey, JSON.stringify(preferences)); } catch { /* Keep preferences for this window. */ }
  }, [preferences]);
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
    const cancel = () => { drag.current = undefined; lastPickup.current = undefined; lastOutputPickup.current = undefined; quickMove.current = undefined; };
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
    if (guest) { guest({ type: "vending-deposit", id, slot: -1 }); return; }
    const next = vendingDeposit(getInventory(), -1);
    if (next) setInventory(next);
  }

  function renderSlot(area: VendingArea, stack: Stack | null, index: number) {
    const resource = stack && display(stack.resource);
    return <button key={index} type="button" className="inventory-slot"
      aria-label={stack && resource ? resourceLabel(resource) + " ×" + stack.count : "空格 " + (index + 1)}
      onPointerDown={(event) => {
        if (!event.isPrimary || (event.button !== 0 && event.button !== 2)) return;
        event.preventDefault();
        lastOutputPickup.current = undefined;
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
      {stack && resource && <><BackpackItemArt resource={resource} iconPixelSize={32} />
        <span className="inventory-count">{stack.count}</span></>}
    </button>;
  }

  function cooldownSeconds(group: string) {
    if (debugPurchase) return 0;
    return Math.max(0, Math.ceil(((inventory.vendingWallet?.cooldowns[group] ?? 0) - now) / 1000));
  }

  function tradeTip(entry: (typeof vendingTrades)[number]): McTipLine[] {
    const seconds = cooldownSeconds(entry.group);
    const locked = debugPurchase ? [] : entry.quests.filter((quest) => !unlocked.has(quest));
    const label = (stack: Stack) => stack.count + " × " + resourceLabel(stack.resource);
    const reason = unavailable.get(entry.id);
    return [
      ...entry.outputs.map((stack) => ({ text: label(stack), tone: "name" as const })),
      ...(debugPurchase ? [{ text: "DEBUG 免费购买", tone: "hint" as const }] : [
      { text: "需要", tone: "hint" as const },
      ...Object.entries(entry.coins).flatMap(([key, count]) =>
        count === undefined ? [] : [{
          text: resourceLabel(vendingCurrencies[key]).replace(/\$1$/, ""),
          inlineIcon: { src: "/vending-icons/coin-" + key + ".png", prefix: count.toLocaleString() },
        }]),
      ...entry.inputs.map((stack) => ({ text: label(stack) })),
      ...entry.catalysts.map((stack) => ({ text: label(stack) + "（不消耗）" })),
      ]),
      ...locked.map((quest) => ({ text: "未完成 · " + (questIndex?.[quest]?.title ?? "前置任务") })),
      ...(reason && !locked.length ? [{ text: reason, tone: "hint" as const }] : []),
      { text: "按住 Shift 键点击购买", tone: "hint" },
      { text: "Ctrl+点击以收藏/取消收藏", tone: "hint" },
      ...(!debugPurchase && entry.cooldown ? [{ text: seconds ? "冷却剩余 " + seconds + " 秒" : "剩余交易次数 1 / 1" },
        { text: "每组交易冷却 " + entry.cooldown + " 秒" }] : []),
    ];
  }

  function eject(action: "coins" | "items", currency?: string) {
    setTip(undefined);
    if (guest) {
      guest(action === "coins" ? { type: "vending-withdraw", id, currency } : { type: "vending-eject-items", id });
      return;
    }
    const node = getNode(id);
    if (!node) return;
    const current = node.data.vendingSlots ?? EMPTY_VENDING_SLOTS;
    const result = action === "coins" ? vendingWithdraw(current, getInventory(), currency)
      : vendingEjectItems(current, getInventory());
    if (!result) return;
    updateNodeData(id, { vendingSlots: result.state });
    if (action === "coins") setInventory(result.inventory);
  }

  const buttonTip = (label: string) => ({
    "aria-label": label,
    onPointerEnter: () => setTip([{ text: label, tone: "name" }]),
    onPointerLeave: () => setTip(undefined),
  } satisfies ButtonHTMLAttributes<HTMLButtonElement>);

  function buy(trade: (typeof vendingTrades)[number]) {
    if (guest) {
      guest({ type: "vending-buy", id, trade: trade.id }, (accepted) => {
        setMessage(accepted ? "" : "交易未完成");
      });
      return;
    }
    const node = getNode(id);
    if (!node) return;
    const result = vendingPurchase(node.data.vendingSlots ?? EMPTY_VENDING_SLOTS, getInventory(), trade.id, completed, Date.now(), debugPurchase);
    if (typeof result === "string") { setMessage(result); return; }
    updateNodeData(id, { vendingSlots: result.state });
    setInventory(result.inventory);
    setNow(Date.now());
    setMessage("");
  }

  function clearOutput() {
    setOutputMenu(undefined);
    if (!debugPurchase) return;
    const current = getNode(id)?.data.vendingSlots;
    if (current?.output.some(Boolean)) updateNodeData(id, { vendingSlots: { ...current, output: [] } });
  }

  const visibleTip = outputMenu ? undefined : hoveredTrade && goods.includes(hoveredTrade) ? tradeTip(hoveredTrade) : tip;
  return createPortal(<dialog ref={ref} className="vending-dialog ui-zoom" aria-label="自动售货机"
    onPointerMove={(event) => setPointer({ x: event.clientX, y: event.clientY })}
    onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}
    onPointerDownCapture={(event) => {
      if (outputMenu && !(event.target as Element).closest(".vending-output-menu")) setOutputMenu(undefined);
    }}
    onKeyDown={(event) => event.stopPropagation()}
    onCancel={(event) => {
      event.preventDefault();
      if (outputMenu) setOutputMenu(undefined);
      else close();
    }}>
    <svg className="vending-icon-filters" width="0" height="0" aria-hidden="true">
      <filter id={goldFilter} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 1 -2 0 0" />
        <feComponentTransfer result="gold"><feFuncA type="discrete" tableValues="0 0 1 1" /></feComponentTransfer>
        <feComposite in="SourceGraphic" in2="gold" operator="in" />
      </filter>
    </svg>
    <header>
      <strong>自动售货机</strong>
      <button type="button" onClick={close} aria-label="关闭自动售货机">×</button>
    </header>
    <div className="vending-layout" data-hide-coins={hideCoins || undefined}>
      <nav aria-label="商品分类" className="vending-categories">
        {(favourites.length ? [["favourites", "收藏"], ...categories] : categories).map(([key, label]) => <button key={key} type="button" aria-label={label}
          onPointerEnter={() => setTip([{ text: label, tone: "name" }])}
          onPointerLeave={() => setTip(undefined)}
          data-favourite-tab={key === "favourites" || undefined} aria-pressed={tab === key} onClick={() => { setCategory(key); setMessage(""); }}>
          <img src={"/vending-icons/" + key + ".png"} alt="" onLoad={(event) => {
            const image = event.currentTarget;
            const fit = getSpriteFitScale(image);
            if (fit && fit > 1) image.style.scale = String(1 / (0.25 + 0.75 / fit));
          }} />
        </button>)}
      </nav>
      <input className="vending-search" type="search" aria-label="搜索商品" placeholder="搜索商品" value={query}
        onChange={(event) => { setQuery(event.target.value); setMessage(""); }} />
        <section className="vending-goods" aria-label="商品">
          {goods.map((entry) => {
            const output = entry.outputs[0];
            const name = resourceLabel(output.resource);
            const reason = unavailable.get(entry.id);
            const seconds = cooldownSeconds(entry.group);
            const countdown = seconds >= 60 ? Math.ceil(seconds / 60) + "分" : seconds + "秒";
            return <button key={entry.id} type="button" className="vending-good"
              aria-pressed={favourites.includes(entry.id)} data-unavailable={!!reason || undefined} data-cooling={seconds > 0 || undefined}
              aria-label={name + (seconds ? " · 冷却剩余 " + countdown : " · " + (reason ?? "可购买"))}
              onPointerEnter={() => setHoveredTrade(entry)} onPointerLeave={() => setHoveredTrade(undefined)}
              onClick={(event) => {
                if (event.ctrlKey) setPreferences({ ...preferences, favourites: favourites.includes(entry.id)
                  ? favourites.filter((id) => id !== entry.id) : [...favourites, entry.id] });
                else if (event.shiftKey) buy(entry);
              }}>
              {favourites.includes(entry.id) && <img className="vending-favourite" src="/vending-icons/favourite_indicator.png" alt="" />}
              <span>{output.count.toLocaleString()}</span>
              {seconds > 0 && <span className="vending-good-cooldown" aria-hidden="true">{countdown}</span>}
              <span className="vending-good-art">
                <ResourceArt resource={output.resource} iconPixelSize={46} fillSprite showBeforeFit />
              </span>
            </button>;
          })}
          {!goods.length && <p>没有匹配的商品。</p>}
        </section>
        {!hideCoins && <section className="vending-wallet" aria-label="钱包">
          {currencyOrder.map((key) => <div className="vending-coin" key={key}>
            <button type="button" className="vending-coin-button"
              aria-label={"取出" + resourceLabel(vendingCurrencies[key])}
              onPointerEnter={() => setTip([
                { text: (balance?.[key] ?? 0).toLocaleString() + " " + resourceLabel(vendingCurrencies[key]).replace(/\$1$/, ""), tone: "name" },
                { text: "按住 Shift 键点击，将该币种弹到出货口", tone: "hint" },
              ])}
              onPointerLeave={() => setTip(undefined)}
              onClick={(event) => { if (event.shiftKey && balance?.[key]) { eject("coins", key); } }}>
              <img className="vending-coin-icon" src={"/vending-icons/coin-" + key + ".png"} alt="" />
            </button>
            <span className="vending-balance">{formatWalletBalance(balance?.[key] ?? 0)}</span>
          </div>)}
          <div className="vending-wallet-actions">
            <button type="button" className="vending-icon-button" onClick={deposit} {...buttonTip("存入背包钱币")}>
              <img src="/vending-icons/wallet_personal.png" alt="存入背包钱币" />
            </button>
            <button type="button" className="vending-icon-button" aria-disabled="true" {...buttonTip("团队钱包待接入")}>
              <img src="/vending-icons/wallet_team.png" alt="团队钱包" />
            </button>
          </div>
        </section>}
      <section className="vending-backpack" aria-label="背包">
        <h3>背包</h3>
        <div className="vending-inventory chest-grid">
          {inventory.slots.map((stack, index) => renderSlot("bag", stack, index))}
        </div>
      </section>
      <section className="vending-trade" aria-label="交易详情">
        <div className="vending-toolbar" role="group" aria-label="商品显示设置">
          <button type="button" className="vending-icon-button"
            {...buttonTip(sort === "smart" ? "智能排序 · 点击切换字母顺序" : "字母顺序 · 点击切换智能排序")}
            onClick={() => setPreferences({ ...preferences, sort: sort === "smart" ? "alphabet" : "smart" })}>
            <img src={"/vending-icons/sort_" + sort + ".png"} alt="排序规则" />
          </button>
          <button type="button" className="vending-icon-button" aria-pressed={hideCoins}
            {...buttonTip(hideCoins ? "显示货币区" : "隐藏货币区")}
            onClick={() => setPreferences({ ...preferences, hideCoins: !hideCoins })}>
            <img src={"/vending-icons/" + (hideCoins ? "hide_coins" : "show_coins") + ".png"} alt={hideCoins ? "显示货币区" : "隐藏货币区"} />
            {!hideCoins && <img className="vending-gold-eye" src="/vending-icons/show_coins.png" alt=""
              style={{ filter: `url("#${goldFilter}")` }} />}
          </button>
        </div>
        <h3>输入</h3>
        <div className="chest-grid vending-input-slots">{slots.input.map((stack, index) => renderSlot("input", stack, index))}</div>
        <div className="vending-io-controls">
          <button type="button" className="vending-icon-button" {...buttonTip("弹出所有钱包内的硬币")} onClick={() => eject("coins")}>
            <img src="/vending-icons/coin_return.png" alt="退币" />
          </button>
          <button type="button" className="vending-icon-button" {...buttonTip("弹出物品")} onClick={() => eject("items")}>
            <img src="/vending-icons/slot_empty.png" alt="清空输入" />
          </button>
        </div>
        <div className="cc-pic vending-dispenser" role="group" aria-label="出货口"
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            const item = (event.target as Element).closest<HTMLElement>("[data-vending-output-index]");
            const index = item ? Number(item.dataset.vendingOutputIndex) : undefined;
            const previous = lastOutputPickup.current;
            lastOutputPickup.current = undefined;
            if (event.shiftKey) {
              event.preventDefault();
              quickMove.current = { pointer: event.pointerId, visited: new Set(index === undefined ? [] : ["output:" + index]) };
              if (index !== undefined) applySlot("output", [index], "shift");
              return;
            }
            const time = performance.now();
            if (previous && time - previous.time < 350 &&
                Math.hypot(event.clientX - previous.x, event.clientY - previous.y) <= 8) {
              event.preventDefault();
              applySlot("output", [previous.index], "gather");
              return;
            }
            if (index === undefined) return;
            event.preventDefault();
            if (!getInventory().held) {
              lastOutputPickup.current = { index, time, x: event.clientX, y: event.clientY };
            }
            applySlot("output", [index], "click");
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setTip(undefined);
            setHoveredTrade(undefined);
            const scale = getUiScale();
            setOutputMenu({
              x: Math.max(4, Math.min(event.clientX / scale, window.innerWidth / scale - 144)),
              y: Math.max(4, Math.min(event.clientY / scale, window.innerHeight / scale - 74)),
            });
          }}>
          {slots.output.map((stack, index) => {
            if (!stack) return null;
            const resource = display(stack.resource);
            const label = resourceLabel(resource) + " ×" + stack.count;
            const layer = Math.floor(index / 4) % outputLayers;
            const left = 16 + (index % 4) * 20 + (layer % 2) * 8;
            return <button key={index + ":" + (dropSequence[index]?.sequence ?? 0)} type="button"
              className={dropSequence[index] ? "vending-output-item vending-output-drop" : "vending-output-item"}
              aria-label={label}
              data-vending-output-index={index}
              style={{ left: left + "%", animationDelay: dropSequence[index] ? dropSequence[index].delay + "ms" : undefined, bottom: `calc((100% - var(--vending-output-item-size)) * ${layer / (outputLayers - 1)})` }}
              onPointerEnter={(event) => {
                const sweep = quickMove.current;
                const key = "output:" + index;
                if (sweep?.pointer === event.pointerId && event.shiftKey && (event.buttons & 1) && !sweep.visited.has(key)) {
                  sweep.visited.add(key);
                  applySlot("output", [index], "shift");
                  return;
                }
                setTip(inventoryTipLines(stack, resource));
              }}
              onPointerLeave={() => setTip(undefined)}
              onClick={(event) => {
                if (!event.detail) applySlot("output", [index], event.shiftKey ? "shift" : "click");
              }}>
              <span className="vending-output-art">
                <ResourceArt resource={resource} iconPixelSize={34} showBeforeFit />
                <span className="vending-output-count">{stack.count}</span>
              </span>
            </button>;
          })}
        </div>
        {message && <p className="vending-status" role="status">{message}</p>}
      </section>
    </div>
    {outputMenu && <div className="vending-output-menu" role="group" aria-label="出货口操作"
      style={{ left: outputMenu.x, top: outputMenu.y }}>
      <button type="button" disabled={!slots.output.some(Boolean)} onClick={() => {
        setOutputMenu(undefined);
        applySlot("output", [], "collect-output");
      }}>一键取出</button>
      {debugPurchase && <button type="button" disabled={!slots.output.some(Boolean)}
        onClick={clearOutput}>清空出货口</button>}
    </div>}
    {!!visibleTip?.length && !inventory.held && <div className="mc-tip vending-pointer-tip"
      style={{ left: Math.max(4, Math.min(pointer.x / getUiScale() + 12, window.innerWidth / getUiScale() - 290)),
        top: Math.max(4, Math.min(pointer.y / getUiScale() + 12, window.innerHeight / getUiScale() - 160)) }}>
      <McTipLines lines={visibleTip} />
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
      <CardTitle id={id}>{data.title}</CardTitle>
    </div>
    <div className="cc-pic" title="双击打开自动售货机">
      <img className="cc-art" src={VENDING_ART} alt="" draggable={false} />
    </div>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} data-count="×1" aria-hidden
      style={{ backgroundImage: "url(" + VENDING_ART + ")" }} />
    {open && <VendingWindow id={id} slots={data.vendingSlots ?? EMPTY_VENDING_SLOTS} close={() => setOpen(false)} />}
  </div>;
}
