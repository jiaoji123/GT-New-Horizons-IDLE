import type { Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import registry from "../../recipes/tinkers/smeltery-registry.json";

export const SMELTERY = "tconstruct:smeltery";
export const CASTING_TABLE = "tconstruct:searedblock";
export const CASTING_BASIN = "tconstruct:searedblock@2";
export const FAUCET = "tconstruct:searedblock@1";
export const DRAIN = "tconstruct:smeltery@1";
export const TANK = "tconstruct:lavatank";
export const BRICK = "tconstruct:smeltery@2";
export const FAUCET_RATE = 144;

export function smelteryKind(id?: string) {
  if (id === SMELTERY || id === "tconstruct:smelterynether") return "furnace";
  if (id === CASTING_TABLE || id === "tconstruct:searedblocknether") return "table";
  if (id === CASTING_BASIN || id === "tconstruct:searedblocknether@2") return "basin";
}

export interface SmelteryLayout { width: number; length: number; height: number; drains: number; tanks: number }
export const smelteryComponentLimit = (width: number, length: number) => 2 * (width + length);
const LEGACY_CASTING_BUFFER = 64_000;

export function smelteryLayout(choices?: Readonly<Record<string, string>>, legacy = false): SmelteryLayout {
  const value = (key: string, fallback: number, max: number) => {
    const n = Number(choices?.[key]);
    return Number.isInteger(n) ? Math.max(1, Math.min(max, n)) : fallback;
  };
  const width = value("width", 3, 5), length = value("length", 3, 5), height = value("height", 1, 16);
  const perimeter = smelteryComponentLimit(width, length);
  const componentLimit = legacy ? perimeter * height - 1 : Math.min(perimeter, perimeter * height - 1);
  const tanks = value("tanks", 1, componentLimit - 1);
  const drains = value("drains", 1, componentLimit - tanks);
  return { width, length, height, tanks, drains };
}
export const smelteryChoices = (layout: SmelteryLayout) =>
  Object.fromEntries(Object.entries(layout).map(([key, value]) => [key, String(value)]));
export const slotCount = (layout: SmelteryLayout) => layout.width * layout.length * layout.height;
export const brickCount = (layout: SmelteryLayout) => layout.width * layout.length +
  2 * (layout.width + layout.length) * layout.height - 1 - layout.drains - layout.tanks;
export const moltenCapacity = (layout: SmelteryLayout) => slotCount(layout) * 1440;

interface RegisteredStack { id: string; amount: number; meta?: number; nbt?: string }
export interface Fluid { id: string; amount: number; nbt?: string }
export interface Furnace {
  layout: SmelteryLayout;
  slots: (Stack | null)[];
  heat: number[];
  layers: Fluid[];
  fuel?: Fluid;
  fuelId?: string;
  burn: number;
  power: number;
  carry: number;
  drains: (string | null)[];
}
export interface Caster {
  cast?: Stack;
  fluid?: Fluid;
  cooling?: { ticks: number; totalTicks?: number; output: Stack };
  output?: Stack;
  product?: IndexedResource;
}

export function newSmeltery(layout = smelteryLayout()): Furnace {
  return { layout, slots: Array(slotCount(layout)).fill(null), heat: [], layers: [],
    burn: 0, power: 20, carry: 0, drains: Array(layout.drains).fill(null) };
}

const idOf = (row: RegisteredStack) => row.id.toLowerCase() + (row.meta ? "@" + row.meta : "");
export const fluidResource = (id: string, nbt?: string): IndexedResource => ({
  id, kind: "fluid", recipeCount: 0, ...(nbt ? { nbt } : {}),
});
const melting = new Map(registry.melting.map((row) => [idOf(row.input), row]));
export const fuels = new Map(registry.fuels.map((row) => [row.id.toLowerCase(), row]));
export const meltingRecipe = (id: string) => melting.get(id) ?? melting.get(id.split("@")[0] + "@32767");
export const fluidEqual = (a: Pick<Fluid, "id" | "nbt">, b: Pick<Fluid, "id" | "nbt">) => a.id === b.id && (a.nbt ?? "") === (b.nbt ?? "");
const normalized = (stack: RegisteredStack): Fluid => ({ ...stack, id: stack.id.toLowerCase() });
const total = (layers: readonly Fluid[]) => layers.reduce((sum, layer) => sum + layer.amount, 0);

// Layers are stored bottom first. Smelting preserves the position of an existing fluid.
function addFluid(layers: Fluid[], fluid: Fluid, bottom = false) {
  const index = layers.findIndex((layer) => fluidEqual(layer, fluid));
  const existing = layers[index];
  const combined = existing ? { ...existing, amount: existing.amount + fluid.amount } : fluid;
  if (bottom) {
    if (existing) layers.splice(index, 1);
    layers.unshift(combined);
  } else if (existing) layers[index] = combined;
  else layers.push(combined);
}

function alloy(layers: Fluid[], capacity: number) {
  const products: Fluid[] = [];
  for (const recipe of registry.alloys) {
    const inputs = recipe.inputs.map(normalized);
    const consumed = new Map<number, number>();
    for (const input of inputs) {
      const index = layers.findIndex((layer) => fluidEqual(layer, input));
      if (index < 0) break;
      consumed.set(index, (consumed.get(index) ?? 0) + input.amount);
    }
    if (inputs.some((input) => !layers.some((layer) => fluidEqual(layer, input)))) continue;
    const batches = Math.min(...Array.from(consumed, ([i, amount]) => Math.floor(layers[i].amount / amount)));
    if (!batches) continue;
    const gain = recipe.output.amount - inputs.reduce((sum, item) => sum + item.amount, 0);
    const count = gain > 0 ? Math.min(batches, Math.floor((capacity - total(layers) - total(products)) / gain)) : batches;
    if (!count) continue;
    for (const [i, amount] of consumed) layers[i] = { ...layers[i], amount: layers[i].amount - amount * count };
    for (let i = layers.length - 1; i >= 0; i--) if (!layers[i].amount) layers.splice(i, 1);
    products.push({ ...normalized(recipe.output), amount: recipe.output.amount * count });
  }
  for (const product of products) addFluid(layers, product, true);
}

export function advanceSmeltery(state: Furnace, seconds: number): Furnace {
  if (!state.burn && !state.slots.some(Boolean)) return state;
  if (!state.burn && !state.fuel?.amount) return state;
  const elapsed = state.carry + Math.max(0, seconds) * 20;
  const steps = Math.floor((elapsed + 1e-8) / 4);
  if (!steps) return { ...state, carry: elapsed };
  const slots = state.slots.slice(), heat = state.heat.slice(), layers = state.layers.slice();
  let { fuel, burn, power } = state;
  const capacity = moltenCapacity(state.layout);
  for (let step = 0; step < steps; step++) {
    burn = Math.max(0, burn - 4);
    const fuelRule = fuel && fuels.get(fuel.id);
    if (!burn && fuel && fuelRule && slots.some((slot) => slot && meltingRecipe(slot.resource.id))) {
      const amount = Math.min(15, fuel.amount);
      if (amount) {
        burn = fuelRule.duration * Math.round(15 / amount);
        power = fuelRule.power;
        fuel = amount < fuel.amount ? { ...fuel, amount: fuel.amount - amount } : undefined;
      }
    }
    if (!burn) break;
    slots.forEach((slot, index) => {
      const recipe = slot && meltingRecipe(slot.resource.id);
      if (!slot || !recipe || recipe.temperature <= 20) return;
      const temperature = recipe.temperature * 10;
      const current = heat[index] ?? 200;
      const next = current < power * 10 && current < temperature
        ? current + Math.floor(power / 100) : current;
      heat[index] = next;
      if (current < temperature || total(layers) + recipe.output.amount > capacity) return;
      addFluid(layers, normalized(recipe.output));
      slots[index] = null;
      heat[index] = 200;
      alloy(layers, capacity);
    });
  }
  return { ...state, slots, heat, layers, fuel, burn, power, carry: Math.max(0, elapsed - steps * 4) };
}

const casting = {
  table: registry.tableCasting,
  basin: registry.basinCasting,
};
export type CastingKind = keyof typeof casting;
const castingItems = {
  table: new Set(casting.table.flatMap((row) => "cast" in row && row.cast ? [idOf(row.cast)] : [])),
  basin: new Set(casting.basin.flatMap((row) => "cast" in row && row.cast ? [idOf(row.cast)] : [])),
};
export const acceptsCastingItem = (kind: CastingKind, id: string) =>
  castingItems[kind].has(id) || castingItems[kind].has(id.split("@")[0] + "@32767");
const fitsCast = (recipe: { cast?: RegisteredStack; ignoreNBT: boolean }, stack?: Stack) =>
  recipe.cast ? !!stack && stack.count >= recipe.cast.amount &&
    (idOf(recipe.cast) === stack.resource.id ||
      (recipe.cast.meta === 32767 && recipe.cast.id.toLowerCase() === stack.resource.id.split("@")[0])) &&
    (recipe.cast.meta === 32767 || recipe.ignoreNBT || (recipe.cast.nbt ?? "") === (stack.resource.nbt ?? "")) : !stack;

type CastingFluid = Pick<Fluid, "id" | "nbt">;

function castingRecipe(kind: CastingKind, cast: Stack | undefined, fluid: CastingFluid) {
  return casting[kind].find((row) =>
    row.fluid.id.toLowerCase() === fluid.id &&
    (("nbt" in row.fluid ? row.fluid.nbt : undefined) ?? "") === (fluid.nbt ?? "") &&
    fitsCast(row, cast));
}

export function castingFluidCapacity(kind: CastingKind, state: Caster | undefined, fluid: CastingFluid) {
  return castingRecipe(kind, state?.cast, fluid)?.fluid.amount ?? 0;
}

export function castingFluidInputRoom(kind: CastingKind, state: Caster | undefined, fluid: CastingFluid) {
  if (state?.cooling || state?.output || (state?.fluid && !fluidEqual(state.fluid, fluid))) return 0;
  return Math.max(0, castingFluidCapacity(kind, state, fluid) - (state?.fluid?.amount ?? 0));
}

export function advanceCasting(kind: CastingKind, state: Caster, seconds: number): Caster {
  if (state.output) return state;
  if (state.cooling) {
    const ticks = state.cooling.ticks - seconds * 20;
    return ticks > 0 ? { ...state, cooling: { ...state.cooling, ticks,
      totalTicks: state.cooling.totalTicks ?? state.cooling.ticks } } :
      { ...state, cooling: undefined, output: state.cooling.output, product: state.cooling.output.resource };
  }
  if (!state.fluid) return state;
  const recipe = castingRecipe(kind, state.cast, state.fluid);
  if (!recipe || state.fluid.amount < recipe.fluid.amount) return state;
  const output: Stack = { resource: {
    kind: "item", id: idOf(recipe.output), recipeCount: 0, ...("nbt" in recipe.output ? { nbt: recipe.output.nbt } : {}),
  }, count: recipe.output.amount };
  const amount = state.fluid.amount - recipe.fluid.amount;
  const casts = (state.cast?.count ?? 0) - (recipe.consumeCast ? recipe.cast?.amount ?? 0 : 0);
  return { fluid: amount ? { ...state.fluid, amount } : undefined,
    cast: state.cast && casts ? { ...state.cast, count: casts } : undefined,
    cooling: { ticks: recipe.coolTicks, totalTicks: recipe.coolTicks, output }, product: state.product };
}

function validFluid(value: Fluid | undefined) {
  return !!value && typeof value.id === "string" && value.id.length > 0 &&
    Number.isSafeInteger(value.amount) && value.amount > 0 &&
    (value.nbt === undefined || typeof value.nbt === "string");
}

function validItem(value: Stack | undefined) {
  return !!value && value.resource?.kind === "item" && typeof value.resource.id === "string" &&
    value.resource.id.length > 0 && (value.resource.nbt === undefined || typeof value.resource.nbt === "string") &&
    Number.isInteger(value.count) && value.count > 0 && value.count <= 64;
}

export function validSmelteryState(state: Furnace) {
  if (!state?.layout || typeof state.layout !== "object") return false;
  const layout = smelteryLayout(smelteryChoices(state.layout), true);
  return Object.entries(layout).every(([key, value]) => state.layout[key as keyof SmelteryLayout] === value) &&
    Array.isArray(state.slots) && state.slots.length === slotCount(layout) &&
    state.slots.every((stack) => stack === null || (validItem(stack) && stack.count === 1)) &&
    Array.isArray(state.heat) && state.heat.length <= state.slots.length &&
    state.heat.every((heat) => heat == null || (Number.isFinite(heat) && heat >= 200)) &&
    Array.isArray(state.layers) && state.layers.every(validFluid) && total(state.layers) <= moltenCapacity(layout) &&
    Array.isArray(state.drains) && state.drains.length === layout.drains &&
    state.drains.every((id) => id === null || (typeof id === "string" && id.length > 0)) &&
    (state.fuelId === undefined || fuels.has(state.fuelId)) &&
    (state.fuel === undefined || (validFluid(state.fuel) && fuels.has(state.fuel.id) && state.fuel.amount <= 4000 * layout.tanks)) &&
    [state.burn, state.power, state.carry].every((value) => Number.isFinite(value) && value >= 0);
}

export function validCastingState(state: Caster) {
  return !!state && typeof state === "object" && !Array.isArray(state) &&
    (state.cast === undefined || validItem(state.cast)) &&
    (state.output === undefined || validItem(state.output)) &&
    (state.product === undefined || validItem({ resource: state.product, count: 1 })) &&
    (state.fluid === undefined || (validFluid(state.fluid) && state.fluid.amount <= LEGACY_CASTING_BUFFER)) &&
    (state.cooling === undefined || (!!state.cooling && Number.isFinite(state.cooling.ticks) &&
      state.cooling.ticks >= 0 &&
      (state.cooling.totalTicks === undefined || (Number.isFinite(state.cooling.totalTicks) &&
        state.cooling.totalTicks >= state.cooling.ticks)) &&
      validItem(state.cooling.output)));
}
