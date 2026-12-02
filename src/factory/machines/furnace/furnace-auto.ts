import { sameItem, type Stack } from "../../../inventory/model";
import { batteryCharge } from "../../energy/battery-data";
import type { Recipe, RecipeAnswer, ResourceAmount } from "../../../recipes/types";
import { createMachineRecipe, machineSlotKey, type MachineRecipeState } from "../machine-recipes";
import { transferMachineSlot } from "../machine-transfer";
import { FURNACE_INPUT_DRAWER, FURNACE_OUTPUT_DRAWER, furnaceRecipeMap, isFurnace } from "./furnace-fuels";
import { advanceFurnace, supportsFurnaceRecipe, type FurnaceState } from "./furnace";

export const FURNACE_OUTPUT = "special:furnace-output";
export const furnaceOutputPort: ResourceAmount = {
  id: FURNACE_OUTPUT, kind: "item", amount: 1, recipeCount: 0, displayName: "烧制产物",
};

export function legacyAutomaticInput(state: MachineRecipeState | undefined): Stack | undefined {
  const input = state?.recipe.inputs[0];
  if (!state || !input || input.kind !== "item") return;
  const key = machineSlotKey(input);
  const count = state.inputs[key];
  if (count > 0) return { resource: state.inputItems?.[key] ?? input, count };
}

function mergeLegacyInput(state: MachineRecipeState | undefined, furnace: FurnaceState) {
  const legacy = legacyAutomaticInput(state);
  const queued = furnace.autoInput;
  if (!state || !legacy || (queued && (!sameItem(legacy, queued) || legacy.count + queued.count > 64)))
    return { state, furnace };
  return {
    state: { ...state, inputs: { ...state.inputs, [machineSlotKey(state.recipe.inputs[0])]: 0 } },
    furnace: { ...furnace, autoInput: { ...legacy, count: legacy.count + (queued?.count ?? 0) }, autoMissing: undefined },
  };
}

export function transferFurnaceInput(state: MachineRecipeState | undefined, furnace: FurnaceState, held: Stack | null, right: boolean) {
  if (!furnace.autoRecipe) return;
  ({ state, furnace } = mergeLegacyInput(state, furnace));
  if (state && legacyAutomaticInput(state)) {
    if (held) return;
    const result = transferMachineSlot(state, "inputs", machineSlotKey(state.recipe.inputs[0]), null, right);
    return result && { ...result, furnace };
  }
  const result = transferAutomaticInput(furnace, held, right);
  return result && { ...result, state };
}

export const AUTO_FURNACE_INPUT = "special:furnace-auto-input";
export const automaticFurnacePort: ResourceAmount = {
  id: AUTO_FURNACE_INPUT, kind: "item", amount: 1, recipeCount: 0, displayName: "自动烧制进料",
};

export function furnaceDrawerResource(port: { key: string; resource: ResourceAmount },
  data?: { machineItemId?: string; furnace?: FurnaceState }) {
  if (!data || !isFurnace(data.machineItemId)) return port.resource;
  if (port.key === AUTO_FURNACE_INPUT) {
    const queued = data.furnace?.autoInput?.resource;
    return queued ? { ...queued, amount: 1 } : { ...port.resource, id: FURNACE_INPUT_DRAWER };
  }
  if (port.resource.id === FURNACE_OUTPUT)
    return { ...port.resource, id: FURNACE_OUTPUT_DRAWER };
  return port.resource;
}

type RecipeLookup = (id: string) => Recipe | null | undefined;
export function createFurnaceRecipeLookup(request = fetch, itemId?: string): RecipeLookup {
  const map = furnaceRecipeMap(itemId);
  const entries = new Map<string, { recipe: Recipe | null | undefined; retryAt: number }>();
  let pending = 0;
  return (id) => {
    const cached = entries.get(id);
    if (cached && (cached.recipe !== undefined || performance.now() < cached.retryAt)) return cached.recipe;
    if (pending >= 4) return;
    const entry = { recipe: undefined as Recipe | null | undefined, retryAt: Infinity };
    entries.delete(id);
    entries.set(id, entry);
    if (entries.size > 512) entries.delete(entries.keys().next().value!);
    pending++;
    const query = new URLSearchParams({ map, limit: "60",
      clauses: JSON.stringify([{ id, kind: "item", role: "takes" }]) });
    void request(`/api/recipes?${query}`).then(async (response) => {
      if (!response.ok) throw new Error("无法读取熔炉配方");
      const { recipes } = await response.json() as RecipeAnswer;
      const held = { resource: { id, kind: "item" as const, recipeCount: 0 }, count: 1 };
      entry.recipe = recipes.find((recipe) => (recipe.source?.recipeMap ?? recipe.machineType) === map && recipe.inputs.length === 1 && recipe.inputs[0].amount <= 64 &&
        recipe.inputs[0].consumed !== false && supportsFurnaceRecipe(recipe) &&
        transferMachineSlot(createMachineRecipe(recipe), "inputs", machineSlotKey(recipe.inputs[0]), held, true)) ?? null;
    }).catch(() => { entry.retryAt = performance.now() + 5000; }).finally(() => { pending--; });
  };
}
export type FurnaceRecipeLookup = ReturnType<typeof createFurnaceRecipeLookup>;

export function transferAutomaticInput(furnace: FurnaceState, held: Stack | null, right: boolean) {
  if (!furnace.autoRecipe) return;
  const slot = furnace.autoInput;
  if (held) {
    if (held.resource.kind !== "item" || (slot && !sameItem(slot, held))) return;
    const count = Math.min(right ? 1 : held.count, 64 - (slot?.count ?? 0));
    if (!count) return;
    return { furnace: { ...furnace, autoMissing: slot ? furnace.autoMissing : undefined,
      autoInput: { ...held, count: (slot?.count ?? 0) + count } },
      held: held.count > count ? { ...held, count: held.count - count } : null };
  }
  if (!slot) return;
  const count = right ? Math.ceil(slot.count / 2) : slot.count;
  return { furnace: { ...furnace, autoMissing: undefined,
    autoInput: slot.count > count ? { ...slot, count: slot.count - count } : undefined },
    held: { ...slot, count } };
}

function prepareAutomaticRecipe(state: MachineRecipeState | undefined, furnace: FurnaceState, lookup: RecipeLookup) {
  const held = furnace.autoInput;
  if (!furnace.autoRecipe || !held) return { state, furnace };
  const recipe = batteryCharge(held) > 0 ? null : lookup(held.resource.id);
  if (!recipe) return { state, furnace: recipe === null && !furnace.autoMissing ? { ...furnace, autoMissing: true } : furnace };
  let selected = state;
  if (state?.recipe.id !== recipe.id) {
    // The old round owns its ingredients until it finishes. Existing products can
    // carry over when the new recipe has a slot for each buffered product.
    if (state?.processing || Object.values(state?.inputs ?? {}).some((count) => count > 0))
      return { state, furnace };
    selected = createMachineRecipe(recipe);
    for (const [key, count] of Object.entries(state?.outputs ?? {})) {
      if (count <= 0) continue;
      if (!Object.hasOwn(selected.outputs, key)) return { state, furnace };
      selected.outputs[key] = count;
    }
  }
  if (!selected) return { state, furnace };
  const result = transferMachineSlot(selected, "inputs", machineSlotKey(recipe.inputs[0]), held, false);
  if (!result) return { state, furnace };
  return { state: result.state, furnace: { ...furnace, autoInput: result.held ?? undefined, autoMissing: undefined } };
}

export function advanceAutomaticFurnace(state: MachineRecipeState | undefined, furnace: FurnaceState, lookup: RecipeLookup,
  seconds: number, copies?: number, itemId?: string) {
  if (!furnace.autoRecipe) return advanceFurnace(state, furnace, seconds, copies, itemId);
  const merged = mergeLegacyInput(state, furnace);
  // Old saves can contain two different stacks. Finish or withdraw the old recipe's stock first.
  if (legacyAutomaticInput(merged.state)) return advanceFurnace(merged.state, merged.furnace, seconds, copies, itemId);
  const prepared = prepareAutomaticRecipe(merged.state, merged.furnace, lookup);
  const next = advanceFurnace(prepared.state, prepared.furnace, seconds, copies, itemId);
  const intake = merged.furnace.autoInput;
  // Lend the visible slot to the round engine for this step. Only unconsumed items go back.
  if (!intake || !next.state || prepared.furnace.autoInput === intake) return next;
  const key = machineSlotKey(next.state.recipe.inputs[0]);
  const count = (next.state.inputs[key] ?? 0) + (next.furnace.autoInput?.count ?? 0);
  const autoInput = count === intake.count ? intake : count > 0 ? { ...intake, count } : undefined;
  const clean = merged.state && next.state.recipe === merged.state.recipe &&
    next.state.processing === merged.state.processing && next.state.outputs === merged.state.outputs
    ? merged.state
    : { ...next.state, inputs: { ...next.state.inputs, [key]: 0 } };
  return { state: clean, furnace: next.furnace.burnRemaining === merged.furnace.burnRemaining &&
    next.furnace.burnTotal === merged.furnace.burnTotal && next.furnace.fuel === merged.furnace.fuel &&
    autoInput === intake && next.furnace.autoMissing === merged.furnace.autoMissing
    ? merged.furnace : { ...next.furnace, autoInput } };
}
