import { plannerModel } from "../../power/source-settings";
/** The fluid the water tank makes, the slot it fills and how fast it fills it. */
export const WATER_ID = "water";
export const WATER_SLOT_CAPACITY = 400_000;
export const WATER_PER_SECOND = 1_000;

/** The add-menu choice that creates this card; it is not an in-game item. */
export const WATER_TANK_CHOICE = "factoryflow:water-tank";
export const WATER_TANK_ART = "/power-art/water-tank.png";
export const WATER_TANK_WALL_ITEM = "railcraft:machine.alpha@14";

export const WATER_SETTINGS = { sourceId: WATER_TANK_CHOICE, group: "其他", name: "集水器" };

const configuredRates = new WeakMap<Record<string, string>, number>();
export function waterRate(water: WaterState) {
  if (!water.settings) return WATER_PER_SECOND;
  const known = configuredRates.get(water.settings);
  if (known !== undefined) return known;
  const rate = plannerModel({ ...WATER_SETTINGS, settings: water.settings })?.model.outputs[0]?.perSecond ?? 0;
  configuredRates.set(water.settings, rate);
  return rate;
}

export interface WaterState {
  settings?: Record<string, string>;
  paused?: boolean;
  /** L in the output slot. Fractions come from the 100 ms clock not dividing the rate evenly. */
  buffer: number;
}

export const createWater = (): WaterState => ({ buffer: 0 });

export const isWaterFull = (water: WaterState) => water.buffer >= WATER_SLOT_CAPACITY;

/**
 * One clock step of production: a full slot stops it, and nothing is banked while it waits, so draining the slot
 * resumes at the normal rate instead of paying out the paused time.
 */
export function advanceWater(water: WaterState, seconds: number): WaterState {
  if (water.paused || !Number.isFinite(seconds) || seconds <= 0) return water;
  const amount = Math.min(waterRate(water) * seconds, WATER_SLOT_CAPACITY - water.buffer);
  if (!(amount > 0)) return water;
  return { ...water, buffer: water.buffer + amount };
}

export function isWaterState(value: unknown): value is WaterState {
  if (!value || typeof value !== "object") return false;
  const water = value as WaterState;
  return (
    Number.isFinite(water.buffer) && water.buffer >= 0 && water.buffer <= WATER_SLOT_CAPACITY &&
    (water.paused === undefined || typeof water.paused === "boolean") &&
    (water.settings === undefined || (!!water.settings && typeof water.settings === "object" &&
      !Array.isArray(water.settings) && Object.entries(water.settings).length <= 2 &&
      Object.entries(water.settings).every(([key, value]) => ["humidity", "sky"].includes(key) &&
        typeof value === "string" && value.length <= 64)))
  );
}
