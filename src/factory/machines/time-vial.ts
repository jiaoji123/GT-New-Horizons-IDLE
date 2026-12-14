export type TimeVialLedger = {
  onlineMs: number;
  onlineSpentMs: number;
  giftDay: number;
  giftSpentMs: number;
  debugBalanceMs?: number;
};
export type TimeVialBoost = { rate: number; remainingMs: number };

const DAILY_MS = 2 * 60 * 60 * 1000;
const START_RATE = 4;
const MAX_RATE = 128;
const DURATION_MS = 30_000;
const CLICK_COST_MS = 60_000;
const RATES = [4, 8, 16, 32, 64, 128];

function localDay() {
  const now = new Date();
  return now.getFullYear() * 10_000 + (now.getMonth() + 1) * 100 + now.getDate();
}

export function timeVialLedger(saved?: TimeVialLedger): TimeVialLedger {
  const today = localDay();
  if (!saved) return { onlineMs: 0, onlineSpentMs: 0, giftDay: today, giftSpentMs: 0 };
  return saved.giftDay < today ? { ...saved, giftDay: today, giftSpentMs: 0 } : saved;
}

export function validTimeVialLedger(value: unknown): value is TimeVialLedger {
  if (!value || typeof value !== "object") return false;
  const ledger = value as TimeVialLedger;
  return [ledger.onlineMs, ledger.onlineSpentMs, ledger.giftDay, ledger.giftSpentMs, ledger.debugBalanceMs ?? 0]
    .every((n) => Number.isSafeInteger(n) && n >= 0) &&
    ledger.onlineSpentMs <= ledger.onlineMs && ledger.giftSpentMs <= DAILY_MS;
}

export function timeVialBalance(ledger: TimeVialLedger) {
  const dailyMs = DAILY_MS - ledger.giftSpentMs;
  return { dailyMs, availableMs: dailyMs + (ledger.onlineMs - ledger.onlineSpentMs) + (ledger.debugBalanceMs ?? 0) };
}

export function grantTimeVialMinutes(saved: TimeVialLedger | undefined, minutes: number) {
  if (!Number.isSafeInteger(minutes) || minutes <= 0) return;
  const ledger = timeVialLedger(saved);
  const amount = minutes * 60_000;
  if (!Number.isSafeInteger(timeVialBalance(ledger).availableMs + amount)) return;
  return { ...ledger, debugBalanceMs: (ledger.debugBalanceMs ?? 0) + amount };
}

export function validTimeVialBoost(value: unknown): value is TimeVialBoost {
  if (!value || typeof value !== "object") return false;
  const boost = value as TimeVialBoost;
  return RATES.includes(boost.rate) && Number.isSafeInteger(boost.remainingMs) &&
    boost.remainingMs > 0 && boost.remainingMs <= DURATION_MS;
}

export function applyTimeVial(saved: TimeVialLedger | undefined, previous?: TimeVialBoost):
  { error: string } | { ledger: TimeVialLedger; boost: TimeVialBoost; cost: number } {
  const ledger = timeVialLedger(saved);
  const { dailyMs, availableMs } = timeVialBalance(ledger);
  const cost = CLICK_COST_MS;
  if (cost > availableMs) return { error: `可用时间不足，需要 ${formatVialTime(cost)}` };
  const gift = Math.min(cost, dailyMs);
  const debug = Math.min(cost - gift, ledger.debugBalanceMs ?? 0);
  return {
    ledger: {
      ...ledger, giftSpentMs: ledger.giftSpentMs + gift,
      debugBalanceMs: debug ? ledger.debugBalanceMs! - debug : ledger.debugBalanceMs,
      onlineSpentMs: ledger.onlineSpentMs + cost - gift - debug,
    },
    boost: { rate: previous ? Math.min(previous.rate * 2, MAX_RATE) : START_RATE, remainingMs: DURATION_MS },
    cost,
  };
}

export function formatVialTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 3600)} 小时 ${Math.floor(seconds / 60) % 60} 分 ${seconds % 60} 秒`;
}

export function advanceWithTimeVial<T>(node: T, boost: TimeVialBoost | undefined,
  advance: (value: T, tick: number) => T, budgetMs = 1) {
  let current = advance(node, 0);
  if (!boost || current === node) return current;
  const deadline = performance.now() + budgetMs;
  for (let i = 1; i < boost.rate && performance.now() < deadline; i++) {
    const next = advance(current, i);
    if (next === current) break;
    current = next;
  }
  return current;
}
