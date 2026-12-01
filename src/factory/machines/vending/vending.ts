import { clickSlot, distribute, gather, sameItem, type Inventory, type Stack } from "../../../inventory/model";
import type { IndexedResource } from "../../../items/types";
import { putInto, transferChestSlot } from "../../containers/chests/chest-transfer";
import registry from "./trades.json";

export const VENDING_ITEM = "gregtech:gt.blockmachines@2741";
export const VENDING_CASING = "vendingmachine:casing";
export const VENDING_ART = "/power-art/Vending_Machine.png";
export type VendingSlots = { input: (Stack | null)[]; output: (Stack | null)[] };
export type VendingArea = "bag" | keyof VendingSlots;
export const EMPTY_VENDING_SLOTS: VendingSlots = { input: Array(8).fill(null), output: Array(8).fill(null) };
export function validVendingSlots(value: unknown): value is VendingSlots {
  const state = value as VendingSlots | undefined;
  return !!state && state.input?.length === 8 && [state.input, state.output].every((slots) =>
    Array.isArray(slots) && slots.every((slot) => slot === null ||
      (slot?.resource?.kind === "item" && typeof slot.resource.id === "string" &&
        Number.isInteger(slot.count) && slot.count > 0 && slot.count <= 64)));
}

export function vendingSlotAction(state: VendingSlots, bag: Inventory, area: VendingArea, indices: number[],
  mode: "click" | "shift" | "drag" | "gather" | "collect-output", right: boolean) {
  if (area !== "bag" && area !== "input" && area !== "output") return;
  if (mode === "collect-output") {
    if (area !== "output") return;
    let slots = bag.slots;
    const output = state.output.map((stack) => {
      if (!stack) return null;
      const result = putInto(slots, stack);
      slots = result.slots;
      return result.rest;
    });
    if (slots === bag.slots) return;
    return { state: { ...state, output }, inventory: { ...bag, slots } };
  }
  const slots = area === "bag" ? bag.slots : state[area];
  if (!Array.isArray(indices) || !indices.length || indices.length > slots.length ||
      new Set(indices).size !== indices.length ||
      indices.some((index) => !Number.isInteger(index) || index < 0 || index >= slots.length)) return;
  if (mode === "shift") {
    const result = transferChestSlot(area === "output" ? state.output : state.input,
      bag, area === "bag" ? "bag" : "chest", indices[0], right, true);
    return { state: { ...state, [area === "output" ? "output" : "input"]: result.slots }, inventory: result.inventory };
  }

  const working = area === "bag" ? bag : { ...bag, slots };
  let next: Inventory;
  if (mode === "gather") next = gather(working);
  else if (mode === "drag" && area !== "output") next = distribute(working, indices, right);
  else if (mode === "click") {
    if (area === "output" && bag.held) {
      const slot = slots[indices[0]];
      if (!slot || !sameItem(slot, bag.held) || bag.held.count >= 64) return;
      const count = Math.min(right ? Math.ceil(slot.count / 2) : slot.count, 64 - bag.held.count);
      const remainder = slots.slice();
      remainder[indices[0]] = count === slot.count ? null : { ...slot, count: slot.count - count };
      next = { ...working, slots: remainder, held: { ...bag.held, count: bag.held.count + count } };
    } else next = clickSlot(working, indices[0], right);
  } else return;
  return area === "bag" ? { state, inventory: next }
    : { state: { ...state, [area]: next.slots }, inventory: { ...bag, held: next.held } };
}
export const vendingCurrencies: Readonly<Record<string, IndexedResource>> = registry.currencies;
export type Wallet = { balance: Record<string, number>; cooldowns: Record<string, number> };
type Ingredient = Stack & { alternates?: string[] };
type Trade = { id: string; group: string; category: string; quests: string[]; cooldown: number;
  coins: Partial<Record<string, number>>; inputs: Ingredient[]; catalysts: Ingredient[]; outputs: Stack[] };
export const vendingTrades: readonly Trade[] = registry.trades;
const byId = new Map(vendingTrades.map((trade) => [trade.id, trade]));
const groups = new Set(vendingTrades.map((trade) => trade.group));
const EMPTY_WALLET: Wallet = { balance: {}, cooldowns: {} };

export function validVendingWallet(value: unknown): value is Wallet {
  if (!value || typeof value !== "object") return false;
  const { balance, cooldowns } = value as Wallet;
  return !!balance && !!cooldowns && !Array.isArray(balance) && !Array.isArray(cooldowns) &&
    typeof balance === "object" && typeof cooldowns === "object" &&
    Object.entries(balance).every(([id, n]) => Object.hasOwn(vendingCurrencies, id) && Number.isSafeInteger(n) && n >= 0) &&
    Object.entries(cooldowns).every(([id, n]) => groups.has(id) && Number.isSafeInteger(n) && n >= 0);
}

const coinItems = new Map(Object.entries(vendingCurrencies).flatMap(([key, resource]) =>
  ["", "i", "ii", "iii", "iv"].map((suffix, i) => [resource.id + suffix, { key, value: 10 ** i }] as const)));

export function vendingDeposit(bag: Inventory, index: number): Inventory | undefined {
  if (index === -1) {
    let next = bag;
    for (let slot = 0; slot < bag.slots.length; slot++) next = vendingDeposit(next, slot) ?? next;
    return next !== bag ? next : undefined;
  }
  if (!Number.isInteger(index) || index < 0 || index >= bag.slots.length) return;
  const stack = bag.slots[index];
  const coin = stack && !stack.resource.nbt && coinItems.get(stack.resource.id.toLowerCase());
  if (!stack || !coin) return;
  const wallet = bag.vendingWallet ?? EMPTY_WALLET;
  const value = (wallet.balance[coin.key] ?? 0) + coin.value * stack.count;
  if (!Number.isSafeInteger(value)) return;
  const slots = bag.slots.slice();
  slots[index] = null;
  return { ...bag, slots, vendingWallet: { ...wallet, balance: { ...wallet.balance, [coin.key]: value } } };
}

function appendVendingOutput(current: VendingSlots["output"], items: readonly Stack[]) {
  const outputSlots = current.slice();
  let empty = outputSlots.indexOf(null);
  for (const output of items) {
    for (let remaining = output.count; remaining > 0; remaining -= 64) {
      const stack = { ...output, count: Math.min(remaining, 64) };
      if (empty < 0) {
        outputSlots.push(stack);
      } else {
        outputSlots[empty] = stack;
        empty = outputSlots.indexOf(null, empty + 1);
      }
    }
  }
  return outputSlots;
}

export function vendingEjectItems(state: VendingSlots, bag: Inventory) {
  const items = state.input.filter((stack): stack is Stack => stack !== null);
  if (!items.length) return;
  return {
    state: { input: Array<Stack | null>(state.input.length).fill(null), output: appendVendingOutput(state.output, items) },
    inventory: bag,
  };
}

export function vendingWithdraw(state: VendingSlots, bag: Inventory, key?: string) {
  const wallet = bag.vendingWallet;
  if (!wallet || (key !== undefined && !Object.hasOwn(vendingCurrencies, key))) return;
  const balance = { ...wallet.balance };
  const items: Stack[] = [];
  for (const currency of key === undefined ? Object.keys(vendingCurrencies) : [key]) {
    const coin = vendingCurrencies[currency];
    let remaining = balance[currency] ?? 0;
    if (!Number.isSafeInteger(remaining) || remaining <= 0) continue;
    for (const [suffix, value] of [["iv", 10000], ["iii", 1000], ["ii", 100], ["i", 10], ["", 1]] as const) {
      const count = Math.floor(remaining / value);
      if (!count) continue;
      const resource = suffix ? { kind: coin.kind, id: coin.id + suffix, recipeCount: 0 } : coin;
      items.push({ resource, count });
      remaining -= count * value;
    }
    balance[currency] = remaining;
  }
  if (!items.length) return;
  return {
    state: { ...state, output: appendVendingOutput(state.output, items) },
    inventory: { ...bag, vendingWallet: { ...wallet, balance } },
  };
}

export function vendingPurchase(state: VendingSlots, bag: Inventory, id: string, completed: readonly string[], now = Date.now(), debug = false) {
  const trade = byId.get(id);
  if (!trade) return "交易不存在";
  if (!debug && !trade.quests.every((quest) => completed.includes(quest))) return "请先完成前置任务";
  const wallet = bag.vendingWallet ?? EMPTY_WALLET;
  if (!debug && (wallet.cooldowns[trade.group] ?? 0) > now) return "交易冷却中";
  const balance = { ...wallet.balance };
  for (const [key, value] of Object.entries(debug ? {} : trade.coins)) {
    if (value === undefined) continue;
    if ((balance[key] ?? 0) < value) return "钱包余额不足";
    balance[key] -= value;
  }

  const slots = debug ? state.input : state.input.slice();
  const reserved = new Map<number, number>();
  for (const [requirements, consume] of (debug ? [] : [[trade.catalysts, false], [trade.inputs, true]] as const)) {
    for (const need of requirements) {
      let remaining = need.count;
      for (let i = 0; i < slots.length && remaining > 0; i++) {
        const item = slots[i];
        if (!item || item.resource.kind !== "item") continue;
        const key = item.resource.id.toLowerCase();
        const wanted = need.resource.id;
        const variant = (id: string) => id.endsWith("@32767")
          ? key.split("@")[0] === id.slice(0, -6) : key === id;
        if ((!variant(wanted) && !need.alternates?.some(variant)) ||
            (need.resource.nbt && need.resource.nbt !== item.resource.nbt)) continue;
        const amount = Math.min(remaining, item.count - (reserved.get(i) ?? 0));
        if (!amount) continue;
        if (consume) slots[i] = item.count === amount ? null : { ...item, count: item.count - amount };
        else reserved.set(i, (reserved.get(i) ?? 0) + amount);
        remaining -= amount;
      }
      if (remaining) return "输入槽材料不足";
    }
  }
  const outputSlots = appendVendingOutput(state.output, trade.outputs);
  const cooldowns = !debug && trade.cooldown ? { ...wallet.cooldowns, [trade.group]: now + trade.cooldown * 1000 } : wallet.cooldowns;
  return { state: { input: slots, output: outputSlots }, inventory: debug ? bag : { ...bag, vendingWallet: { balance, cooldowns } } };
}
