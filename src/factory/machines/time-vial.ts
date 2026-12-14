export type TimeVialLedger = {
  onlineMs: number;
  onlineSpentMs: number;
  giftDay: number;
  giftSpentMs: number;
};
export type TimeVialBoost = { rate: number; remainingMs: number };

const DAILY_MS = 2 * 60 * 60 * 1000;
const START_RATE = 4;
const MAX_RATE = 128;
const DURATION_MS = 30_000;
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
  return [ledger.onlineMs, ledger.onlineSpentMs, ledger.giftDay, ledger.giftSpentMs]
    .every((n) => Number.isSafeInteger(n) && n >= 0) &&
    ledger.onlineSpentMs <= ledger.onlineMs && ledger.giftSpentMs <= DAILY_MS;
}

export function timeVialBalance(ledger: TimeVialLedger) {
  const dailyMs = DAILY_MS - ledger.giftSpentMs;
  return { dailyMs, availableMs: dailyMs + ledger.onlineMs - ledger.onlineSpentMs };
}

export function validTimeVialBoost(value: unknown): value is TimeVialBoost {
  if (!value || typeof value !== "object") return false;
  const boost = value as TimeVialBoost;
  return RATES.includes(boost.rate) && Number.isSafeInteger(boost.remainingMs) &&
    boost.remainingMs > 0 && boost.remainingMs <= DURATION_MS;
}

export function applyTimeVial(saved: TimeVialLedger | undefined, previous?: TimeVialBoost):
  { error: string } | { ledger: TimeVialLedger; boost: TimeVialBoost; cost: number } {
  if (previous && previous.rate >= MAX_RATE) return { error: "已达到时间之瓶的最高倍率" };
  const ledger = timeVialLedger(saved);
  const { dailyMs, availableMs } = timeVialBalance(ledger);
  const remainingMs = previous?.remainingMs ?? DURATION_MS;
  const cost = Math.ceil(remainingMs / 50) * 50 * (previous?.rate ?? START_RATE);
  if (cost > availableMs) return { error: `可用时间不足，需要 ${formatVialTime(cost)}` };
  const gift = Math.min(cost, dailyMs);
  return {
    ledger: { ...ledger, giftSpentMs: ledger.giftSpentMs + gift, onlineSpentMs: ledger.onlineSpentMs + cost - gift },
    boost: { rate: previous ? previous.rate * 2 : START_RATE, remainingMs },
    cost,
  };
}

export function formatVialTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 3600)} 小时 ${Math.floor(seconds / 60) % 60} 分 ${seconds % 60} 秒`;
}

export function advanceWithTimeVial<T>(node: T, boost: TimeVialBoost | undefined, advance: (value: T) => T) {
  let current = advance(node);
  if (!boost || current === node) return current;
  const deadline = performance.now() + 1;
  for (let i = 0; i < boost.rate && performance.now() < deadline; i++) {
    const next = advance(current);
    if (next === current) break;
    current = next;
  }
  return current;
}
