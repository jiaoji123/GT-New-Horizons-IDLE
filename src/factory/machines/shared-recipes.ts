import type { MachineNode } from "./MachineCard";
import { isMachineRecipeState, validRecipePriority, validRecipeCopyLimit, type MachineRecipeState } from "./machine-recipes";

type MachineData = MachineNode["data"];
export type SharedRecipes = { extra: MachineRecipeState[]; next: number; order?: number[] };

export function validSharedRecipes(shared: SharedRecipes): boolean {
  return !!shared && Array.isArray(shared.extra) && shared.extra.length > 0 &&
    shared.extra.length <= 63 && shared.extra.every(isMachineRecipeState) &&
    Number.isInteger(shared.next) && shared.next >= 0 && shared.next <= shared.extra.length &&
    (shared.order === undefined || (Array.isArray(shared.order) &&
      shared.order.length === shared.extra.length + 1 &&
      new Set(shared.order).size === shared.order.length &&
      shared.order.every((section) => Number.isInteger(section) && section >= 0 && section <= shared.extra.length)));
}

export function sharedRecipeOrder(shared: SharedRecipes): readonly number[] {
  return shared.order ?? Array.from({ length: shared.extra.length + 1 }, (_, index) => index);
}

// Section IDs stay fixed so moving a recipe never changes its wire endpoints.
export function moveSharedRecipe(shared: SharedRecipes, section: number, direction: number) {
  if (direction !== -1 && direction !== 1) return;
  const order = [...sharedRecipeOrder(shared)];
  const from = order.indexOf(section);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= order.length) return;
  [order[from], order[to]] = [order[to], order[from]];
  return { ...shared, order };
}

export function sharedSlot(section: number, key: string) {
  return section ? `section:${section}:${key}` : key;
}

export function machineSection(data: MachineData, key: string) {
  const match = /^section:(\d+):(.+)$/.exec(key);
  const index = match ? Number(match[1]) : 0;
  return {
    index,
    key: match?.[2] ?? key,
    state: index ? data.sharedRecipes?.extra[index - 1] : data.machineRecipe,
  };
}

export function remapRecipeHatchContents(data: MachineData, remap: (index: number) => number | undefined) {
  if (!data.hatchContents) return;
  return Object.fromEntries(Object.entries(data.hatchContents).flatMap(([entry, positions]) => {
    let parsed: unknown;
    try { parsed = JSON.parse(entry); } catch { return [[entry, positions] as const]; }
    if (!Array.isArray(parsed)) return [[entry, positions] as const];
    const [side, handle, ...identity] = parsed;
    if (typeof handle !== "string") return [[entry, positions] as const];
    const { index, key } = machineSection(data, handle);
    const next = remap(index);
    return next === undefined ? [] : [[JSON.stringify([side, sharedSlot(next, key), ...identity]), positions] as const];
  }));
}

export function patchMachineSection(data: MachineData, index: number, state: MachineRecipeState) {
  if (!index) return { ...data, machineRecipe: state };
  const shared = data.sharedRecipes!;
  return {
    ...data,
    sharedRecipes: { ...shared, extra: shared.extra.map((entry, i) => i === index - 1 ? state : entry) },
  };
}

export function setSharedRecipePriority(data: MachineData, section: number, priority: number, expectedRecipe?: string) {
  if (!data.sharedRecipes || data.automatic || !Number.isInteger(section) || section < 0 || !validRecipePriority(priority)) return;
  const state = section ? data.sharedRecipes.extra[section - 1] : data.machineRecipe;
  if (!state || (expectedRecipe !== undefined && state.recipe.id !== expectedRecipe)) return;
  if ((state.priority ?? 0) === priority) return data;
  return patchMachineSection(data, section, { ...state, priority: priority || undefined });
}

export function setSharedRecipeCopyLimit(data: MachineData, section: number, limit: number | null, expectedRecipe?: string) {
  if (!data.sharedRecipes || data.automatic || !Number.isInteger(section) || section < 0 ||
      (limit !== null && (!validRecipeCopyLimit(limit) || limit > Math.max(1, data.aePatterns?.copies ?? 1)))) return;
  const state = section ? data.sharedRecipes.extra[section - 1] : data.machineRecipe;
  if (!state || (expectedRecipe !== undefined && state.recipe.id !== expectedRecipe)) return;
  const copyLimit = limit === null ? undefined : limit;
  if (state.copyLimit === copyLimit) return data;
  return patchMachineSection(data, section, { ...state, copyLimit });
}

// Each active section reserves physical copies for the entire tick. Existing
// work goes first; free copies are assigned by priority, then visual order, without borrowing
// time from a completed section during the same tick.
export function advanceSharedRecipe<T extends { runtime: MachineRecipeState | undefined }>(
  data: MachineData,
  run: (runtime: MachineRecipeState | undefined, index: number, copies: number, previous?: T) => T,
  usedCopies: (state: MachineRecipeState) => number = state => state.processing?.batches ?? 1,
): { result: T; data: MachineData } {
  const total = Math.max(1, data.aePatterns?.copies ?? 1);
  if (!data.sharedRecipes || !data.machineRecipe) {
    const result = run(data.machineRecipe, 0, total);
    return { result, data: result.runtime === data.machineRecipe ? data : { ...data, machineRecipe: result.runtime } };
  }
  const states = [data.machineRecipe, ...data.sharedRecipes.extra];
  const order = sharedRecipeOrder(data.sharedRecipes);
  let result: T | undefined, updated = data;
  const active = order.filter(index => !!states[index].processing);
  const occupied = (state: MachineRecipeState) => Math.min(total, Math.max(1, state.processing?.reservedCopies ?? usedCopies(state)));
  let free = Math.max(0, total - active.reduce((sum, index) => sum + occupied(states[index]), 0));
  // Stable sort preserves the visible top-to-bottom order for equal priorities.
  // The run callback checks actual materials, output space, power and other
  // requirements; an ineligible priority section does not reserve free copies.
  const idle = order.filter(index => !states[index].processing)
    .sort((a, b) => (states[b].priority ?? 0) - (states[a].priority ?? 0));
  for (const index of [...active, ...idle]) {
    const state = states[index];
    const running = !!state.processing;
    const copies = running ? occupied(state) : Math.min(free, state.copyLimit ?? free);
    if (!copies) continue;
    const next = run(state, index, copies, result);
    result = next;
    if (!next.runtime || next.runtime === state) continue;
    const reserved = next.runtime.processing ? Math.min(copies, occupied(next.runtime)) : copies;
    const runtime = next.runtime.processing && next.runtime.processing.reservedCopies !== reserved
      ? { ...next.runtime, processing: { ...next.runtime.processing, reservedCopies: reserved } } : next.runtime;
    updated = patchMachineSection(updated, index, runtime);
    if (!running) free = Math.max(0, free - reserved);
  }
  return { result: result ?? run(undefined, 0, total), data: updated };
}
