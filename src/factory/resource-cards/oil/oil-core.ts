import type { IndexedResource } from "../../../items/types";
import { pumpDevice } from "./pumps";

/** The one fluid an oil field yields, the field's stock, the slot, and what one manual draw takes. */
export const OIL_ID = "oil";
export const OIL_RESERVE = 100_000_000;
export const OIL_SLOT_CAPACITY = 64_000;
export const OIL_PER_COLLECT = 1_000;

export interface OilState {
  /** L still in the field. */
  remaining: number;
  /** L waiting in the output slot. Fractions come from pumps running between two clock ticks. */
  buffer: number;
  pump?: { resource: IndexedResource; enabled?: boolean };
}

export const createOil = (): OilState => ({ remaining: OIL_RESERVE, buffer: 0 });

export const canCollect = (oil: OilState) =>
  oil.remaining > 0 && oil.buffer < OIL_SLOT_CAPACITY;

/** One manual draw: a fixed 1,000 L, limited by the field and the slot. */
export function collectOil(oil: OilState): { oil: OilState; amount: number } {
  const amount = Math.min(OIL_PER_COLLECT, oil.remaining, OIL_SLOT_CAPACITY - oil.buffer);
  if (!(amount > 0)) return { oil, amount: 0 };
  return {
    oil: { ...oil, remaining: oil.remaining - amount, buffer: oil.buffer + amount },
    amount,
  };
}

/** One clock step of the installed pump; an idle or closed pump leaves the field alone. */
export function advanceOil(oil: OilState, seconds: number): OilState {
  const device = pumpDevice(oil.pump?.resource);
  if (!device || !oil.pump || oil.pump.enabled === false) return oil;
  if (!Number.isFinite(seconds) || seconds <= 0) return oil;
  const amount = Math.min(device.speed * seconds, oil.remaining, OIL_SLOT_CAPACITY - oil.buffer);
  if (!(amount > 0)) return oil;
  return { ...oil, remaining: oil.remaining - amount, buffer: oil.buffer + amount };
}

/** Transport drains the slot; taking output must never pump in its place. */
export function takeOilOutput(oil: OilState, count: number) {
  if (!Number.isFinite(count) || count <= 0) return { oil, amount: 0 };
  const amount = Math.min(count, oil.buffer);
  if (!(amount > 0)) return { oil, amount: 0 };
  return { oil: { ...oil, buffer: oil.buffer - amount }, amount };
}

export function isOilState(value: unknown): value is OilState {
  if (!value || typeof value !== "object") return false;
  const oil = value as OilState;
  if (
    !Number.isFinite(oil.remaining) ||
    oil.remaining < 0 ||
    oil.remaining > OIL_RESERVE ||
    !Number.isFinite(oil.buffer) ||
    oil.buffer < 0 ||
    oil.buffer > OIL_SLOT_CAPACITY
  )
    return false;
  if (
    oil.pump !== undefined &&
    (!oil.pump ||
      !pumpDevice(oil.pump.resource) ||
      (oil.pump.enabled !== undefined && typeof oil.pump.enabled !== "boolean"))
  )
    return false;
  return true;
}
