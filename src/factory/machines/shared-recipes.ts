import type { MachineNode } from "./MachineCard";
import { isMachineRecipeState, type MachineRecipeState } from "./machine-recipes";

type MachineData = MachineNode["data"];
export type SharedRecipes = { extra: MachineRecipeState[]; next: number; order?: number[] };

export function validSharedRecipes(shared: SharedRecipes): boolean {
  return !!shared && Array.isArray(shared.extra) && shared.extra.length > 0 &&
    shared.extra.length <= 63 && shared.extra.every(isMachineRecipeState) &&
    shared.extra.filter((state) => state.processing).length <= 1 &&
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

export function advanceSharedRecipe<T extends { runtime: MachineRecipeState | undefined }>(
  data: MachineData,
  run: (runtime: MachineRecipeState | undefined, index: number) => T,
): { result: T; data: MachineData } {
  if (!data.sharedRecipes || !data.machineRecipe) {
    const result = run(data.machineRecipe, 0);
    return { result, data: result.runtime === data.machineRecipe ? data : { ...data, machineRecipe: result.runtime } };
  }
  const states = [data.machineRecipe, ...data.sharedRecipes.extra];
  const running = states.findIndex((state) => !!state.processing);
  const order = sharedRecipeOrder(data.sharedRecipes);
  const first = order.indexOf(running < 0 ? data.sharedRecipes.next : running);
  for (let i = 0; i < (running < 0 ? states.length : 1); i++) {
    const position = (first + i) % order.length;
    const index = order[position];
    const state = states[index];
    const result = run(state, index);
    if (!result.runtime || result.runtime === state) continue;
    const updated = patchMachineSection(data, index, result.runtime);
    return {
      result,
      data: { ...updated, sharedRecipes: { ...updated.sharedRecipes!, next: result.runtime.processing ? index : order[(position + 1) % order.length] } },
    };
  }
  return { result: run(undefined, 0), data };
}
