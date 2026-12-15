import type { IndexedResource } from "../../../items/types";
import { pumpDevice } from "./pumps";
import { validChunk, type Chunk } from "../../../exploration/world/world";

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
  field?: { worldId: string; center: Chunk; sources: FluidDeposit[]; detached?: true };
  activeFluid?: string;
  parked?: Record<string, { remaining: number; buffer: number }>;
  pumpProgress?: number;
}

export type FluidDeposit = { id: string; name: string; key: string; amount: number };
export const oilFluidId = (oil: OilState) => oil.activeFluid ?? OIL_ID;
export const oilFluidBuffer = (oil: OilState, id: string) =>
  id === oilFluidId(oil) ? oil.buffer : oil.parked?.[id]?.buffer ?? 0;
export const hasOilFluid = (oil: OilState, id: string) =>
  oil.field ? oil.field.sources.some((source) => source.id === id) : id === OIL_ID;

export function selectOilFluid(oil: OilState, id: string): OilState {
  const current = oilFluidId(oil);
  if (id === current || !hasOilFluid(oil, id)) return oil;
  const next = oil.parked?.[id];
  const parked = { ...oil.parked, [current]: { remaining: oil.remaining, buffer: oil.buffer } };
  delete parked[id];
  return { ...oil, activeFluid: id, parked, remaining: next?.remaining ?? 0, buffer: next?.buffer ?? 0, pumpProgress: 0 };
}

export function setOilFluidBuffer(oil: OilState, id: string, buffer: number): OilState {
  if (id === oilFluidId(oil)) return { ...oil, buffer };
  const previous = oil.parked?.[id];
  return previous ? { ...oil, parked: { ...oil.parked, [id]: { ...previous, buffer } } } : oil;
}

export const createOil = (): OilState => ({ remaining: OIL_RESERVE, buffer: 0 });

export const canCollect = (oil: OilState) =>
  oil.field ? oil.remaining >= OIL_PER_COLLECT && oil.buffer <= OIL_SLOT_CAPACITY - OIL_PER_COLLECT
    : oil.remaining > 0 && oil.buffer < OIL_SLOT_CAPACITY;

/** One manual draw: a fixed 1,000 L, limited by the field and the slot. */
export function collectOil(oil: OilState): { oil: OilState; amount: number } {
  const room = Math.min(OIL_PER_COLLECT, oil.remaining, OIL_SLOT_CAPACITY - oil.buffer);
  const amount = oil.field ? Math.floor(room / OIL_PER_COLLECT) * OIL_PER_COLLECT : room;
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
  if (oil.field) {
    const room = Math.floor(Math.min(oil.remaining, OIL_SLOT_CAPACITY - oil.buffer) / OIL_PER_COLLECT);
    if (!room) return oil;
    const progress = (oil.pumpProgress ?? 0) + device.speed * seconds;
    const cycles = Math.floor(progress / OIL_PER_COLLECT);
    const amount = Math.min(room, cycles) * OIL_PER_COLLECT;
    return { ...oil, pumpProgress: progress % OIL_PER_COLLECT, remaining: oil.remaining - amount, buffer: oil.buffer + amount };
  }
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
  if (oil.field) {
    const { worldId, center, sources } = oil.field;
    if (!worldId || typeof worldId !== "string" || !validChunk(center) || !Array.isArray(sources) ||
      (oil.field.detached !== undefined && oil.field.detached !== true) ||
      !sources.length || !sources.every((s) => s && typeof s.id === "string" && typeof s.name === "string" &&
        typeof s.key === "string" && Number.isSafeInteger(s.amount) && s.amount > 0) ||
      !hasOilFluid(oil, oilFluidId(oil))) return false;
  }
  if (oil.pumpProgress !== undefined && (!Number.isFinite(oil.pumpProgress) ||
    oil.pumpProgress < 0 || oil.pumpProgress >= OIL_PER_COLLECT)) return false;
  if (oil.parked && !Object.entries(oil.parked).every(([id, slot]) => hasOilFluid(oil, id) && slot &&
    Number.isFinite(slot.remaining) && slot.remaining >= 0 && slot.remaining <= OIL_RESERVE &&
    Number.isFinite(slot.buffer) && slot.buffer >= 0 && slot.buffer <= OIL_SLOT_CAPACITY)) return false;
  if (
    oil.pump !== undefined &&
    (!oil.pump ||
      !pumpDevice(oil.pump.resource) ||
      (oil.pump.enabled !== undefined && typeof oil.pump.enabled !== "boolean"))
  )
    return false;
  return true;
}
