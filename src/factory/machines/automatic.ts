import { isSeedGenerator, seedGeneratorFluidCapacity, seedGeneratorRecipes, SEED_GENERATOR_FERTILIZER } from "../agriculture/breeding/seed-generator";
import { isSteamConsumer, isSteamBufferSlot, STEAM_RESOURCE, steamRuntime, steamStored, steamFuelKey, normalizeSteamBuffer } from "./steam-buffer";
import { materialHatchLimits, bindHatchRecipeLimits, hatchRecipeIssue } from "./construction/hatch-capacity";
import { MATERIAL_HATCH_PORT_PREFIX } from "./construction/shared-hatches";
import { isConfigurationCircuit, recipeVirtualCircuit, suppliesVirtualCircuit, virtualCircuitResource } from "./virtual-circuit";
import { autoOutputKind } from "./automatic-drawers";
import type { Stack, Inventory } from "../../inventory/model";
import { sameItem } from "../../inventory/model";
import { fluidInContainer, fluidTransferSide, transferFluidContainer } from "../../inventory/fluid-containers";
import type { IndexedResource } from "../../items/types";
import basicLayouts from "./basic-slot-layouts.json";
import { distillationOutputLevels, spatialRecipeFits } from "./construction/spatial";
import { constructionMaterialSlots, machineHatchPartCounts } from "./construction/construction";
import inputLayouts from "./automatic-slot-layouts.json";
import { steamMachine, STEAM_SMOKER_MAP, STEAM_WATER_PUMP_MAP } from "./steam-machines";
import { BLAST_FURNACE_MAP, isFurnace } from "./furnace/furnace-fuels";
import type { Recipe, ResourceAmount } from "../../recipes/types";
import type { MachineNode } from "./MachineCard";
import { createMachineRecipe, machineProfile, isSteamFuelSlot, machineOutputCapacity, machinePorts, machineSlotKey, recipeFitsMachine, type MachineRecipeState } from "./machine-recipes";

type Kind = "item" | "fluid";
type Data = MachineNode["data"];
type Slot = { kind: Kind; fixed?: true; capacity?: number; circuit?: true; overflow?: true; lock?: IndexedResource; stack?: Stack };
type Side = "inputs" | "outputs";
export type AutomaticMachine = { inputs: Slot[]; outputs: Record<string, Stack> };

export const AUTO_ITEM = "special:machine-auto-item";
export const AUTO_FLUID = "special:machine-auto-fluid";
export const AUTO_OUT = "machine-auto-out:";
const capacity = (kind: Kind) => kind === "item" ? 64 : 64_000;
const slotCapacity=(slot: Slot)=>slot.capacity ?? capacity(slot.kind);
const withAmount = (resource: IndexedResource): ResourceAmount => ({ ...resource, amount: 1 });
const same = (a: IndexedResource, b: IndexedResource) => a.kind === b.kind && a.id === b.id && a.nbt === b.nbt;
export const automaticInputKind = (key: string): Kind | undefined =>
  key === AUTO_ITEM ? "item" : key === AUTO_FLUID ? "fluid" : undefined;
export const automaticOutputKey = (resource: IndexedResource) => AUTO_OUT + JSON.stringify([resource.kind, resource.id, resource.nbt ?? ""]);
export const automaticInputKey = (kind: Kind) => kind === "item" ? AUTO_ITEM : AUTO_FLUID;
export function automaticDrawerResource(port: { key: string; resource: ResourceAmount; side?: "inputs" | "outputs" }) {
  if (port.key.startsWith("rc-valve:") && port.resource.id === "special:rc-tank-fluid")
    return { ...port.resource, id: "auto-drawer-" + (port.side === "inputs" ? "in-" : "out-") + "fluid" };
  if (port.key.startsWith(MATERIAL_HATCH_PORT_PREFIX))
    return { ...port.resource, id: "auto-drawer-" + (port.side === "inputs" ? "in-" : "out-") + port.resource.kind };
  const input = automaticInputKind(port.key);
  const output = autoOutputKind(port.key);
  if (input && port.resource.id !== port.key) return port.resource;
  return input || output ? { ...port.resource, id: input ? "auto-drawer-in-" + input : "auto-drawer-out-" + output } : port.resource;
}
export function automaticPort(state: AutomaticMachine, side: Side, key: string) {
  const kind = side === "inputs" ? automaticInputKind(key) : undefined;
  if (kind) {
    const slots = state.inputs.filter((slot) => !slot.overflow && slot.kind === kind);
    if (slots.length === 1 && slots[0].fixed && slots[0].lock) return withAmount(slots[0].lock);
    if (slots.length) return withAmount({ kind, id: key, recipeCount: 0, displayName: kind === "item" ? "物品进料" : "流体进料" });
  }
  const outputKind = side === "outputs" ? autoOutputKind(key) : undefined;
  if (outputKind) return withAmount({ kind: outputKind, id: key, recipeCount: 0, displayName: "自动出料" });
  if (side === "outputs" && Object.hasOwn(state.outputs, key)) return withAmount(state.outputs[key].resource);
}

export function supportsVirtualCircuit(itemId?: string, recipe?: Recipe) {
  return itemId?.startsWith("gregtech:") === true &&
    (!!machineProfile(itemId)?.recipeMaps.some((map) => (inputLayouts as Record<string, readonly number[]>)[map]?.[2] === 1) ||
      !!(recipe && recipeVirtualCircuit(itemId, recipe)));
}
const layouts: Record<string, readonly number[]> = {
  ...inputLayouts, [BLAST_FURNACE_MAP]: [1, 0, 0, 1, 0],
  [STEAM_SMOKER_MAP]: [1, 0, 0, 1, 0], [STEAM_WATER_PUMP_MAP]: [0, 1, 0, 0, 1],
};
const basic: Record<string, readonly number[]> = basicLayouts;

export function automaticLayout(data: Data) {
  const itemId = data.machineItemId ?? "";
  if (isSeedGenerator(itemId)) return [2, 1, 0, 1, 0];
  const meta = (itemId.match(/^gregtech:gt\.blockmachines@(\d+)$/)?.[1] ?? "");
  const single = basic[meta];
  const steam = steamMachine(itemId);
  const counts = [0, 0, 0, 0, 0];
  for (const map of machineProfile(itemId)?.recipeMaps ?? steam?.maps ?? []) {
    const layout = layouts[map] ?? [1, 1, 0, 1, 1];
    counts.forEach((count, i) => { counts[i] = Math.max(count, layout[i] ?? 0); });
  }
  if (single) return [single[0], single[1], counts[2], single[2], single[3]];
  if (steam && steam.pressure !== "multi" && steam.pressure !== "pump")
    return [meta === "118" || meta === "119" ? 2 : 1, 0, 0, 1, 0];
  const fitted = constructionMaterialSlots(itemId, data.installedStructure, machineHatchPartCounts(data),data.constructionQuantities);
  if (!fitted) return counts;
  return [Math.min(10000,fitted[0]), Math.min(10000,fitted[1]),
    counts[2] && fitted[0] ? 1 : 0, Math.min(20000,fitted[2]), Math.min(20000,fitted[3])];
}

function inputSlots(data: Data): Slot[] {
  const seedCapacity = seedGeneratorFluidCapacity(data.machineItemId);
  if (seedCapacity !== undefined) return [{ kind: "item" }, { kind: "item" },
    { kind: "fluid", fixed: true, lock: SEED_GENERATOR_FERTILIZER, capacity: seedCapacity * (data.aePatterns?.copies ?? 1) }];
  const [items, fluids] = automaticLayout(data);
  const itemCaps=materialHatchLimits(data,"itemInput"), fluidCaps=materialHatchLimits(data,"fluidInput");
  return [
    ...Array.from({ length: items || Number(supportsVirtualCircuit(data.machineItemId)) }, (_,i): Slot => ({ kind: "item", capacity: itemCaps?.[i] })),
    ...Array.from({ length: fluids }, (_,i): Slot => ({ kind: "fluid", capacity: fluidCaps?.[i] })) ,
  ];
}

export function resizeAutomatic(data: Data): Data {
  data = normalizeSteamBuffer(data);
  const state = data.automatic;
  if (!state || (data.machineRecipe?.processing && !isSteamConsumer(data.machineItemId)) ||
      !(machineProfile(data.machineItemId)?.recipeMaps.length || steamMachine(data.machineItemId)?.maps.length)) return data;
  const expected = inputSlots(data);
  const current = state.inputs.filter((slot) => !slot.overflow);
  const sameType = (a: Slot, b: Slot) => a.kind === b.kind && !!a.circuit === !!b.circuit;
  if (expected.length === current.length && expected.every((slot, index) => sameType(slot, current[index]) && slot.capacity === current[index].capacity && slot.fixed === current[index].fixed) &&
      state.inputs.every((slot) => !slot.overflow || slot.stack)) return data;
  const previous = state.inputs.map(({ circuit: _circuit, ...slot }) => slot);
  const inputs = expected.map((slot) => {
    const index = previous.findIndex((old) => sameType(slot, old));
    if (index < 0) return slot;
    const [{ overflow: _overflow, ...kept }] = previous.splice(index, 1);
    if (slot.fixed && kept.stack && !accepts(slot, kept.stack.resource)) { previous.push(kept); return slot; }
    return { ...kept, capacity:slot.capacity, ...(slot.fixed ? { fixed: true as const, lock: slot.lock } : {}) };
  });
  return { ...data, automatic: {
    ...state, inputs: [...inputs, ...previous.filter((slot) => slot.stack).map((slot): Slot => ({ ...slot, overflow: true }))],
  } };
}

export function changeAutomaticMode(data: Data, enabled: boolean) {
  if (!enabled && isSeedGenerator(data.machineItemId)) return;
  if (!data.machineItemId || isFurnace(data.machineItemId) || !machineProfile(data.machineItemId)?.recipeMaps.length ||
      data.nonRecipe || data.debugPower || data.powerDevice || data.awaitingDevice ||
      data.pendingConstruction || data.aePatterns?.installed) return;
  if (enabled === !!data.automatic) return;
  return { ...data, automatic: enabled ? { inputs: inputSlots(data), outputs: {} } : undefined,
    machineRecipe: undefined, sharedRecipes: undefined };
}

export function toggleAutomaticLock(state: AutomaticMachine, index: number, held: Stack | null) {
  if (!Number.isInteger(index)) return;
  const slot = state.inputs[index];
  const material = slot?.stack?.resource ?? held?.resource;
  const resource = slot?.kind === "fluid" && material?.kind === "item" ? fluidInContainer(material) : material;
  if (!slot || slot.fixed || (!slot.lock && (!resource || !accepts(slot, resource)))) return;
  return { ...state, inputs: state.inputs.map((current, i) => i === index
    ? { ...current, lock: slot.lock ? undefined : resource } : current) };
}

export function validAutomaticMachine(state: AutomaticMachine) {
  const validResource = (r: IndexedResource | undefined) => !!r && typeof r.id === "string" &&
    (r.kind === "item" || r.kind === "fluid");
  const validStack = (stack: Stack, kind: Kind, empty = false) => validResource(stack?.resource) &&
    stack.resource.kind === kind && Number.isFinite(stack.count) && stack.count <= Number.MAX_SAFE_INTEGER &&
    (kind === "fluid" || Number.isInteger(stack.count)) && (empty ? stack.count >= 0 : stack.count > 0);
  return !!state && Array.isArray(state.inputs) && state.inputs.length <= 20000 &&
    state.inputs.every((slot) => !!slot && (slot.kind === "item" || slot.kind === "fluid") &&
      (slot.capacity === undefined || (Number.isSafeInteger(slot.capacity) && slot.capacity >= 0)) &&
      (slot.fixed === undefined || (slot.fixed === true && !!slot.lock)) &&
      (slot.circuit === undefined || (slot.circuit === true && slot.kind === "item")) &&
      (slot.overflow === undefined || slot.overflow === true) &&
      (!slot.lock || (validResource(slot.lock) && accepts(slot, slot.lock))) &&
      (!slot.stack || (validStack(slot.stack, slot.kind) && accepts(slot, slot.stack.resource)))) &&
    !!state.outputs && typeof state.outputs === "object" && !Array.isArray(state.outputs) &&
    Object.entries(state.outputs).every(([key, stack]) => validStack(stack, stack?.resource?.kind as Kind, true) &&
      key === automaticOutputKey(stack.resource));
}

function accepts(slot: Slot, resource: IndexedResource) {
  return slot.kind === resource.kind && (!slot.circuit || isConfigurationCircuit(resource)) && (!slot.lock || same(slot.lock, resource)) &&
    (!slot.stack || same(slot.stack.resource, resource));
}
function intakeOrder(state: AutomaticMachine, resource: IndexedResource, unique = false) {
  const ordered = state.inputs.flatMap((slot, index) => !slot.overflow && accepts(slot, resource) ? [{ slot, index }] : [])
    .sort((a, b) => Number(!!b.slot.lock) - Number(!!a.slot.lock) || Number(!!b.slot.stack) - Number(!!a.slot.stack));
  if (!unique || resource.kind !== "item") return ordered;
  const existing = state.inputs.findIndex((slot) => slot.stack && same(slot.stack.resource, resource));
  return existing >= 0 ? ordered.filter(({ index }) => index === existing) : ordered.slice(0, 1);
}
export function automaticRoom(state: AutomaticMachine, resource: IndexedResource, unique = false) {
  return Math.min(Number.MAX_SAFE_INTEGER,intakeOrder(state, resource, unique).reduce((room, { slot }) => room + Math.max(0,slotCapacity(slot) - (slot.stack?.count ?? 0)), 0));
}
export function depositAutomatic(state: AutomaticMachine, resource: IndexedResource, count: number, unique = false): AutomaticMachine {
  const inputs = [...state.inputs];
  for (const { slot, index } of intakeOrder(state, resource, unique)) {
    const moved = Math.min(count, Math.max(0,slotCapacity(slot) - (slot.stack?.count ?? 0)));
    if (moved > 0) inputs[index] = { ...slot, stack: { resource, count: (slot.stack?.count ?? 0) + moved } };
    count -= moved;
    if (count <= 0) break;
  }
  return { ...state, inputs };
}
export function takeAutomaticOutput(state: AutomaticMachine, key: string, amount: number): AutomaticMachine {
  const slot = state.outputs[key];
  return { ...state, outputs: { ...state.outputs, [key]: { ...slot, count: slot.count - amount } } };
}

export function transferAutomaticSlot(state: AutomaticMachine, side: Side, key: string, bag: Inventory, right: boolean, unique = false, outputLimit?: number) {
  const index = Number(key);
  const input = side === "inputs" && Number.isInteger(index) ? state.inputs[index] : undefined;
  const stack = side === "inputs" ? input?.stack : Object.hasOwn(state.outputs, key) ? state.outputs[key] : undefined;
  const kind = input?.kind ?? stack?.resource.kind;
  if (!kind || (side === "inputs" && !input)) return;
  const replace = (next?: Stack): AutomaticMachine => input
    ? { ...state, inputs: state.inputs.map((slot, i) => i === index ? { ...slot, stack: next } : slot) }
    : takeAutomaticOutput(state, key, (stack?.count ?? 0) - (next?.count ?? 0));
  const held = bag.held;
  if (kind === "fluid") {
    if (!held) return;
    const resource = stack?.resource ?? input?.lock ?? fluidInContainer(held.resource);
    if (!resource || (input && !accepts(input, resource))) return;
    const direction = fluidTransferSide(side, stack?.count ?? 0, right);
    if (input?.overflow && direction === "inputs") return;
    const present=stack?.count??0;
    const available=side==="outputs" ? Math.min(present, outputLimit??Infinity) : present;
    const result = transferFluidContainer(bag, direction, resource, available, input ? slotCapacity(input) : available);
    if (!result) return;
    const remaining=side==="outputs" ? present-available+result.volume : result.volume;
    return { state: replace(remaining > 0 ? { resource, count: remaining } : undefined), inventory: result.inventory };
  }
  if (input && held && !input.overflow) {
    if (unique && !stack && state.inputs.some((slot) => slot.stack && same(slot.stack.resource, held.resource))) return;
    if (held.chargeEU || held.wear || !accepts(input, held.resource) || (stack && !sameItem(stack, held))) return;
    const moved = Math.min(right ? 1 : held.count, slotCapacity(input) - (stack?.count ?? 0));
    if (moved <= 0) return;
    return { state: replace({ resource: held.resource, count: (stack?.count ?? 0) + moved }),
      inventory: { ...bag, held: moved === held.count ? null : { ...held, count: held.count - moved } } };
  }
  if (right || !stack?.count || (held && !sameItem(stack, held))) return;
  const moved = Math.min(stack.count, side==="outputs"?outputLimit??Infinity:Infinity, 64 - (held?.count ?? 0));
  if (moved <= 0) return;
  return { state: replace(moved === stack.count ? undefined : { ...stack, count: stack.count - moved }),
    inventory: { ...bag, held: { ...stack, count: (held?.count ?? 0) + moved } } };
}

function matchesIngredient(ingredient: IndexedResource, resource: IndexedResource): boolean {
  if (ingredient.kind !== resource.kind) return false;
  const wildcard = ingredient.wildcardMetadata || ingredient.id.endsWith("@32767");
  return ((wildcard ? ingredient.id.split("@")[0] === resource.id.split("@")[0] : ingredient.id === resource.id) &&
    (ingredient.nbt === undefined || ingredient.nbt === resource.nbt)) ||
    !!ingredient.alternatives?.some((face) => matchesIngredient(face, resource));
}

type Allocation = { key: string; source: number; amount: number };
function allocate(state: AutomaticMachine, runtime: MachineRecipeState, ongoing: boolean, batches: number) {
  const inputs = machinePorts(runtime.recipe.inputs).filter((slot) =>
    !suppliesVirtualCircuit(runtime.virtualCircuit, slot) && !isSteamBufferSlot(runtime.recipe, slot) && !ongoing);
  const groups = inputs.map((ingredient) => ({ ingredient,
    options: state.inputs.flatMap((slot, i) => !slot.overflow && slot.stack && matchesIngredient(ingredient, slot.stack.resource) ? [i] : []),
  })).sort((a, b) => a.options.length - b.options.length);
  const left = state.inputs.map((slot) => slot.stack?.count ?? 0);
  const allocations: Allocation[] = [];
  let attempts = 0;
  function assign(index: number): boolean {
    if (index === groups.length) return true;
    if (++attempts > 2048) return false;
    const { ingredient, options } = groups[index];
    const key = machineSlotKey(ingredient);
    const reusableCircuit = ingredient.consumed === false && isConfigurationCircuit(ingredient);
    const amount = ingredient.amount * (reusableCircuit ? 1 : batches);
    for (const option of options) {
      const resource = state.inputs[option].stack!.resource;
      const sources = options.filter((i) => same(resource, state.inputs[i].stack!.resource));
      const available = sources.reduce((sum, i) => sum + left[i], 0);
      if (available < amount) continue;
      const start = allocations.length;
      let need = amount;
      for (const source of sources) {
        const moved = Math.min(need, left[source]);
        if (moved > 0) allocations.push({ key, source, amount: moved });
        left[source] -= moved;
        need -= moved;
      }
      if (assign(index + 1)) return true;
      for (const entry of allocations.splice(start)) left[entry.source] += entry.amount;
    }
    return ongoing && assign(index + 1);
  }
  return assign(0) ? allocations : undefined;
}

export function createAutomaticLookup(request: typeof fetch) {
  const cache = new Map<string, { recipes?: Recipe[]; retryAt: number }>();
  let pending = 0;
  return (itemId: string, state: AutomaticMachine, circuit?: number) => {
    if (isSeedGenerator(itemId)) return seedGeneratorRecipes(state.inputs.flatMap((slot) => slot.stack && !slot.overflow ? [slot.stack] : []));
    const materials = state.inputs.flatMap((slot) => slot.stack && !slot.overflow ? [slot.stack.resource] : []);
    if (steamMachine(itemId)?.pressure === "pump") materials.push(STEAM_RESOURCE);
    if (!materials.length) return [];
    if (circuit) materials.push(virtualCircuitResource(circuit));
    const resources = [...new Map(materials.map((resource) => [resource.kind + ":" + resource.id, resource])).values()];
    const key = JSON.stringify([itemId, resources.map(({ kind, id }) => kind + ":" + id).sort()]);
    const found = cache.get(key);
    if (found && (found.recipes || Date.now() < found.retryAt)) return found.recipes;
    if (pending >= 3) return;
    const entry: { recipes?: Recipe[]; retryAt: number } = { retryAt: Infinity };
    cache.set(key, entry);
    if (cache.size > 192) cache.delete(cache.keys().next().value!);
    pending++;
    const params = new URLSearchParams({ machineItemId: itemId, takesOp: "any", automatic: "1",
      clauses: JSON.stringify(resources.map(({ kind, id }) => ({ kind, id, role: "takes" }))) });
    void (async () => {
      const response = await request("/api/recipes?" + params);
      if (!response.ok) throw new Error("无法读取自动配方");
      const result = await response.json() as { recipes: Recipe[]; overflow?: boolean };
      entry.recipes = result.overflow ? [] : result.recipes;
    })().catch(() => { entry.retryAt = Date.now() + 5000; }).finally(() => { pending--; });
  };
}

function automaticOutputRequirements(runtime: MachineRecipeState, data?: Data) {
  const requirements = new Map<string, { amount: number; capacity: number }>();
  for (const slot of machinePorts(runtime.recipe.outputs)) {
    const key = automaticOutputKey(slot);
    const amount = (requirements.get(key)?.amount ?? 0) + slot.amount;
    requirements.set(key, { amount, capacity: machineOutputCapacity(runtime, slot) });
  }
  if(data?.automatic) for(const kind of ["item","fluid"] as const){
    const physical=materialHatchLimits(data,kind==="item"?"itemOutput":"fluidOutput");
    if(!physical || kind==="fluid" && distillationOutputLevels(data,runtime.recipe.outputs)) continue;
    const available=[...physical];
    const requested=[...requirements.keys()].filter(key=>key.startsWith(AUTO_OUT) && JSON.parse(key.slice(AUTO_OUT.length))[0]===kind);
    const occupied=Object.entries(data.automatic.outputs).filter(([,slot])=>slot.resource.kind===kind && slot.count>0);
    const assigned=new Map<string,number>();
    // Allocate existing inventory before reserving empty slots for the recipe.
    for(const [key,stack] of occupied){
      let cap=0;
      while(cap<stack.count && available.length) cap+=available.shift()!;
      assigned.set(key,cap);
    }
    for(const key of requested) if(!assigned.has(key)) assigned.set(key,available.shift()??0);
    let i=0;
    for(const cap of available) {
      if(!requested.length) break;
      const key=requested[i++%requested.length];
      assigned.set(key,Math.min(Number.MAX_SAFE_INTEGER,(assigned.get(key)??0)+cap));
    }
    for(const key of requested) requirements.get(key)!.capacity=assigned.get(key)??0;
  }
  return requirements;
}

export function automaticAwaitingOutput(data: Data) {
  const runtime = data.machineRecipe;
  if (!data.automatic || !runtime?.processing) return false;
  const { processing } = runtime;
  const duration = (processing.round?.durationTicks ?? processing.durationTicks ?? runtime.recipe.durationTicks) / 20;
  if (processing.progressSeconds + 1e-8 < duration) return false;
  return [...automaticOutputRequirements(runtime,data)].some(([key, output]) =>
    (data.automatic!.outputs[key]?.count ?? 0) + output.amount * (processing.batches ?? 1) > output.capacity);
}

// Candidate recipes are immutable lookup results. Reuse their prepared recipe and
// port indexes, but allocate a fresh set of runtime buffers for every candidate.
const automaticTemplates = new WeakMap<Recipe, Map<string, MachineRecipeState>>();
function automaticCandidate(recipe: Recipe, itemId: string, circuit?: number): MachineRecipeState {
  let variants = automaticTemplates.get(recipe);
  if (!variants) automaticTemplates.set(recipe, variants = new Map());
  let template = variants.get(itemId);
  if (!template) {
    template = createMachineRecipe(recipe, itemId);
    variants.set(itemId, template);
  }
  return { ...template, inputs: { ...template.inputs }, outputs: { ...template.outputs }, virtualCircuit: circuit };
}

export function stageAutomatic(data: Data, lookup: ReturnType<typeof createAutomaticLookup>,
  eligible: (runtime: MachineRecipeState) => boolean, parallel: (runtime: MachineRecipeState) => number) {
  const state = data.automatic;
  const itemId = data.machineItemId;
  const active = data.machineRecipe?.processing ? data.machineRecipe : undefined;
  if (!state || !itemId || data.aePatterns?.mode === "ae" || data.powerShutdown ||
      (data.nonRecipePaused && !(active && itemId.startsWith("gregtech:")))) return;
  const recipes = active ? [active.recipe] : lookup(itemId, state, data.virtualCircuit);
  if (!recipes?.length) return;
  type Candidate = { runtime: MachineRecipeState; allocations: Allocation[]; firstSlot: number;
    circuit: boolean; specificity: number };
  const candidates: Candidate[] = [];
  for (const recipe of recipes) {
    if (recipe.metadata?.automaticIncomplete || !active && !spatialRecipeFits(data, recipe)) continue;
    if (!active && (!recipeFitsMachine(recipe, itemId) || hatchRecipeIssue(data,recipe) || !recipe.inputs.some((slot) => slot.consumed !== false))) continue;
    const runtime = bindHatchRecipeLimits(data,active ?? automaticCandidate(recipe, itemId, data.virtualCircuit));
    const first = allocate(state, runtime, !!active, 1);
    if (!first) continue;
    const candidate = steamRuntime(loadAllocations(state, runtime, first), steamStored(data));
    if (!active && !eligible(candidate)) continue;
    const inputs = machinePorts(runtime.recipe.inputs);
    const consumed = inputs.filter((slot) => slot.consumed !== false && !isSteamFuelSlot(runtime.recipe, slot));
    const keys = new Set(consumed.map(machineSlotKey));
    let firstSlot = Infinity;
    for (const entry of first) if (keys.has(entry.key)) firstSlot = Math.min(firstSlot, entry.source);
    candidates.push({ runtime, allocations: first, firstSlot,
      circuit: inputs.some((slot) => suppliesVirtualCircuit(runtime.virtualCircuit, slot)),
      specificity: consumed.length });
  }
  if (!candidates.length) return;
  // Independent input stacks may both match valid recipes. Prefer the earliest
  // consumed input slot; for the same slot prefer the configured circuit and
  // the more specific multi-input recipe. Stable sort preserves catalog order.
  candidates.sort((a, b) => (a.firstSlot === b.firstSlot ? 0 : a.firstSlot - b.firstSlot) ||
    Number(b.circuit) - Number(a.circuit) || b.specificity - a.specificity);
  const [, , , itemSlots, fluidSlots] = active ? [0, 0, 0, 0, 0] : automaticLayout(data);
  for (const chosen of candidates) {
    const { runtime } = chosen;
    // Keep the existing protection against prematurely consuming material for
    // a genuinely larger incomplete recipe, but do not block unrelated stacks.
    if (!active && recipes.some((recipe) =>
      recipe.id !== runtime.recipe.id && spatialRecipeFits(data,recipe) && !hatchRecipeIssue(data,recipe) && extendsIngredients(runtime.recipe, recipe) &&
      (recipe.metadata?.automaticIncomplete || !allocate(state, automaticCandidate(recipe, itemId, data.virtualCircuit), false, 1)))) continue;
    if (!active) {
      const outputs = [...Object.values(state.outputs).filter((slot) => slot.count > 0).map((slot) => slot.resource),
        ...machinePorts(runtime.recipe.outputs)];
      const occupied = (kind: Kind) => new Set(outputs.filter((slot) => slot.kind === kind).map(automaticOutputKey)).size;
      if (occupied("item") > itemSlots || occupied("fluid") > fluidSlots) continue;
    }
    const worstCaseOutputs = automaticOutputRequirements(runtime,data);
    let room = active?.processing?.batches ?? Math.max(1, Math.floor(parallel(runtime)));
    for (const [key, { amount, capacity: limit }] of worstCaseOutputs)
      room = Math.min(room, Math.floor((limit - (state.outputs[key]?.count ?? 0)) / amount));
    if (!active && room < 1) continue;
    let allocations = chosen.allocations;
    if (!active) {
      let low = 2;
      while (low <= room) {
        const count = Math.floor((low + room) / 2);
        const next = allocate(state, runtime, false, count);
        if (next) {
          allocations = next;
          low = count + 1;
        } else room = count - 1;
      }
    }
    const canFinish = (batch: MachineRecipeState) =>
      [...worstCaseOutputs].every(([key, output]) =>
        (state.outputs[key]?.count ?? 0) + output.amount * (batch.processing?.batches ?? 1) <= output.capacity);
    return { state, allocations, canFinish, data: { ...data, machineRecipe: steamRuntime(loadAllocations(state, runtime, allocations), steamStored(data)) } };
  }
}

function extendsIngredients(base: Recipe, other: Recipe) {
  const inputs = machinePorts(base.inputs).filter((slot) => !isSteamBufferSlot(base, slot));
  const extended = machinePorts(other.inputs).filter((slot) => !isSteamBufferSlot(other, slot));
  return extended.length >= inputs.length &&
    inputs.every((slot) => extended.some((entry) => machineSlotKey(entry) === machineSlotKey(slot) && entry.amount >= slot.amount)) &&
    (extended.length > inputs.length || extended.some((entry) =>
      inputs.some((slot) => machineSlotKey(entry) === machineSlotKey(slot) && entry.amount > slot.amount)));
}

function loadAllocations(state: AutomaticMachine, runtime: MachineRecipeState, allocations: Allocation[]) {
  const inputs = { ...runtime.inputs };
  const inputItems = { ...runtime.inputItems };
  for (const { key, source, amount } of allocations) {
    inputs[key] += amount;
    const item = state.inputs[source].stack!.resource;
    if (item.kind === "item") inputItems[key] = item;
  }
  return { ...runtime, inputs, inputItems };
}

export function settleAutomatic(data: Data, staged: NonNullable<ReturnType<typeof stageAutomatic>>): Data {
  const current = data.machineRecipe!;
  const consumed = Object.fromEntries(Object.entries(staged.data.machineRecipe.inputs)
    .map(([key, count]) => [key, Math.max(0, count - (current.inputs[key] ?? 0))]));
  let automatic = staged.state;
  if (Object.values(consumed).some((amount) => amount > 1e-9)) {
    const inputs = [...automatic.inputs];
    for (const { key, source, amount } of staged.allocations) {
      const debit = Math.min(amount, consumed[key] ?? 0);
      if (!debit) continue;
      consumed[key] -= debit;
      const slot = inputs[source];
      const count = slot.stack!.count - debit;
      inputs[source] = { ...slot, stack: count > 1e-9 ? { ...slot.stack!, count } : undefined };
    }
    automatic = { ...automatic, inputs };
  }
  for (const output of machinePorts(current.recipe.outputs)) {
    const count = current.outputs[machineSlotKey(output)];
    if (!count) continue;
    const key = automaticOutputKey(output);
    automatic = { ...automatic, outputs: { ...automatic.outputs, [key]: {
      resource: output, count: (automatic.outputs[key]?.count ?? 0) + count,
    } } };
  }
  const machineRecipe = current.processing ? { ...current, inputItems: undefined,
    inputs: Object.fromEntries(Object.keys(current.inputs).map((key) => [key, 0])),
    outputs: Object.fromEntries(Object.keys(current.outputs).map((key) => [key, 0])),
  } : undefined;
  const fuelKey = steamFuelKey(current);
  const steamBuffer = fuelKey ? Math.max(0, current.inputs[fuelKey] ?? 0) : data.steamBuffer;
  return { ...data, automatic, machineRecipe, ...(fuelKey ? { steamBuffer } : {}) };
}
