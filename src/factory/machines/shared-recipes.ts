import type { MachineNode } from "./MachineCard";
import { isMachineRecipeState, type MachineRecipeState } from "./machine-recipes";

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

export function patchMachineSection(data: MachineData, index: number, state: MachineRecipeState) {
  if (!index) return { ...data, machineRecipe: state };
  const shared = data.sharedRecipes!;
  return {
    ...data,
    sharedRecipes: { ...shared, extra: shared.extra.map((entry, i) => i === index - 1 ? state : entry) },
  };
}

// Each active section reserves physical copies for the entire tick. Existing
// work goes first; free copies are assigned in visual order, without borrowing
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
  for (const index of [...active, ...order.filter(index => !states[index].processing)]) {
    const state = states[index];
    const running = !!state.processing;
    const copies = running ? occupied(state) : free;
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
