import { useSyncExternalStore } from "react";
import type { IndexedResource } from "../../items/types";
import { loadHistory, remember } from "../../items/history";
import type { BrowserQuery, BrowseMode, Clause, Recipe } from "../types";
import type { MachineProfile } from "../../factory/machines/machine-recipes";
export type MachineTarget = MachineProfile & {
  nodeId: string;
  recipeEdit?: import("../../factory/machines/edit-machine-recipes").RecipeEdit;
  maxTier?: string;
  pendingWire?: {
    nodeId: string;
    handleId: string;
    recipe: string;
    side: "input" | "output";
  };
};
const empty: BrowserQuery = {
  clauses: [],
  takesOp: "all",
  makesOp: "all",
  query: "",
  maxTier: "all",
  page: 0,
};
let state = {
  open: false,
  workbench: false,
  craftingStation: undefined as string | undefined,
  machineTarget: undefined as MachineTarget | undefined,
  patternTarget: undefined as ((recipe: Recipe) => string | undefined) | undefined,
  query: empty,
  back: [] as BrowserQuery[],
  forward: [] as BrowserQuery[],
};
let ordinaryMaxTier = "all";
let ordinaryExactTier: boolean | undefined;
const listeners = new Set<() => void>();
function publish() {
  for (const listener of listeners) listener();
}
export function useRecipeBrowser() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}
export const isRecipeBrowserOpen = () => state.open;

export function openBookmarkedRecipe(recipeId: string, map: string, resource: IndexedResource) {
  state = { ...state, query: { ...empty, maxTier: state.machineTarget?.maxTier ?? "all", exactTier: state.machineTarget?.maxTier ? state.query.exactTier : undefined, recipeId, map, clauses: [{ ...resource, role: "makes" }],
    preferWorkbench: state.query.preferWorkbench },
    back: [...state.back, state.query].slice(-60), forward: [] };
  publish();
}
export function isRecipeResourceGroup(resource: IndexedResource) {
  return resource.wildcardMetadata || resource.id.endsWith("@32767") ||
    resource.id.startsWith("choice:") || resource.id.startsWith("oredict:");
}

export function openRecipeBrowser(
  resource: IndexedResource,
  mode: BrowseMode,
  keepMachine = false,
) {
  resource = { ...resource, recipeCount: resource.recipeCount ?? 0 };
  const group = isRecipeResourceGroup(resource);
  const craftingStation = keepMachine ? state.craftingStation : undefined;
  const preferWorkbench = keepMachine && state.query.preferWorkbench;
  const role = mode === "recipes" ? "makes" : "takes";
  // Ingredient groups need the full browser so their materials can come from any machine.
  keepMachine = keepMachine && !group;
  remember(loadHistory(), resource);
  window.dispatchEvent(new Event("fzgtnh-resource-history"));
  const next: BrowserQuery = {
    ...empty,
    maxTier: !keepMachine && state.machineTarget?.maxTier ? ordinaryMaxTier : state.query.maxTier,
    exactTier: !keepMachine && state.machineTarget?.maxTier ? ordinaryExactTier : state.query.exactTier,
    preferWorkbench,
    clauses: [{ ...resource, role }],
  };
  state = {
    open: true,
    workbench: keepMachine && state.workbench && !preferWorkbench,
    craftingStation,
    machineTarget: keepMachine ? state.machineTarget : undefined,
    patternTarget: keepMachine ? state.patternTarget : undefined,
    query: next,
    back:
      state.open && (keepMachine || (!state.machineTarget && !state.patternTarget))
        ? [...state.back, state.query].slice(-60)
        : [],
    forward: [],
  };
  publish();
}
export function browseWithinRecipeBrowser(resource: IndexedResource, mode: BrowseMode) {
  openRecipeBrowser(resource, mode, true);
}
export function browseFromResourceIndex(resource: IndexedResource, mode: BrowseMode) {
  openRecipeBrowser(resource, mode, state.open && state.craftingStation !== undefined);
}
export function openMachineRecipeBrowser(target: MachineTarget, clause?: Clause) {
  if (!state.machineTarget) { ordinaryMaxTier = state.query.maxTier; ordinaryExactTier = state.query.exactTier; }
  state = {
    open: true,
    workbench: false,
    craftingStation: undefined,
    machineTarget: target,
    patternTarget: undefined,
    query: { ...empty, maxTier: target.maxTier ?? "all", map: target.recipeMaps[0], clauses: clause ? [clause] : [] },
    back: [],
    forward: [],
  };
  publish();
}
export function openPatternRecipeBrowser(
  select: (recipe: Recipe) => string | undefined,
  machine?: MachineTarget,
) {
  state = {
    open: true,
    workbench: !machine,
    craftingStation: undefined,
    machineTarget: machine,
    patternTarget: select,
    query: { ...empty, maxTier: machine?.maxTier ?? "all", map: machine?.recipeMaps[0] ?? "Shaped Crafting" },
    back: [],
    forward: [],
  };
  publish();
}
export function openWorkbenchRecipeBrowser(craftingStation?: string) {
  state = { open: true, workbench: true, craftingStation, machineTarget: undefined, patternTarget: undefined,
    query: { ...empty, map: "Shaped Crafting", preferWorkbench: true }, back: [], forward: [] };
  publish();
}
export function patchBrowserQuery(patch: Partial<BrowserQuery>) {
  const query = { ...state.query, recipeId: undefined, page: 0, ...patch, ...(state.machineTarget?.maxTier ? { maxTier: state.machineTarget.maxTier } : {}) };
  if (query.maxTier === "all") query.exactTier = undefined;
  state = { ...state, query };
  publish();
}
export function browseAllInRecipeMap(map: string) {
  if (state.query.map === map && !state.query.clauses.length && !state.query.query && state.query.maxTier === "all") return;
  state = {
    ...state,
    query: { ...empty, map, maxTier: state.machineTarget?.maxTier ?? (state.query.exactTier ? state.query.maxTier : "all"), exactTier: state.query.exactTier, preferWorkbench: state.query.preferWorkbench },
    back: [...state.back, state.query].slice(-60),
    forward: [],
  };
  publish();
}
export function closeRecipeBrowser() {
  state = { ...state, query: state.machineTarget?.maxTier ? { ...state.query, maxTier: ordinaryMaxTier, exactTier: ordinaryExactTier } : state.query, open: false, workbench: false, craftingStation: undefined, machineTarget: undefined, patternTarget: undefined };
  publish();
}
export function navigateBrowser(direction: "back" | "forward") {
  const source = state[direction];
  if (!source.length) return;
  const query = { ...source[source.length - 1], ...(state.machineTarget?.maxTier ? { maxTier: state.machineTarget.maxTier, exactTier: state.query.exactTier } : {}) };
  state =
    direction === "back"
      ? { ...state, query, back: source.slice(0, -1), forward: [...state.forward, state.query] }
      : { ...state, query, forward: source.slice(0, -1), back: [...state.back, state.query] };
  publish();
}
