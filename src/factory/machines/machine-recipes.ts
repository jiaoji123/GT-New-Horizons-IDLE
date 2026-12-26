import { isSeedGenerator, SEED_GENERATOR_MAP } from "../agriculture/breeding/seed-generator";
import { chineseResourceName } from "../../localization/resource-names";
import { isLaunchPad } from "./rocket-launch";
import { NASA_WORKBENCH } from "../../recipes/nasa/model";
import { rcTankMaterial } from "./rc-tank/model";
import { isConfigurationCircuit, suppliesVirtualCircuit, validVirtualCircuit } from "./virtual-circuit";
import { CAULDRON_ITEM } from "../containers/cauldron/cauldron";
import { BLAST_FURNACE_ITEM, BLAST_FURNACE_MAP } from "./furnace/furnace-fuels";
import { isDryingRack } from "./drying-rack/drying-rack";
import { VENDING_ITEM } from "./vending/vending";
import { CASTING_BASIN_NAME, smelteryKind } from "../smeltery/model";
import { tinkersStationLabel, withTinkersPartTag } from "../../recipes/tinkers/assembly";
import { recordProduction } from "../overview/production-meter";
import type { IndexedResource } from "../../items/types";
import type { Recipe, ResourceAmount } from "../../recipes/types";
import { validElectricRound, type ElectricRound } from "../energy/overclock";
import { prepareSteamRecipe, STEAM_FUEL_ID, steamRecipeFits } from "./steam-machines";
import { fluidRecipeAmount } from "../../items/fluid-amount";
export const WORKBENCH_ITEM = "minecraft:crafting_table";
export const CRAFTING_STATION_ITEM = "tconstruct:craftingstation";
export const isCraftingStation = (itemId?: string) =>
  itemId === CRAFTING_STATION_ITEM || itemId === "fzgtnh:crafting_station";
export const isManualWorkbench = (itemId?: string) => itemId === WORKBENCH_ITEM || itemId === NASA_WORKBENCH || isCraftingStation(itemId) || !!tinkersStationLabel(itemId);
export const DEFAULT_MACHINE_ITEM = "minecraft:furnace";
export interface MachineProfile {
  itemId: string;
  label: string;
  recipeMaps: string[];
  structureArt?: string;
}
const profiles = new Map<string, MachineProfile>();
export function registerMachines(machines: MachineProfile[]) {
  for (const machine of machines) profiles.set(machine.itemId, machine);
}
// Machine identity comes from the local catalog, never from its editable card title.
export function machineProfile(
  itemId = DEFAULT_MACHINE_ITEM,
  catalog?: MachineProfile[],
): MachineProfile | undefined {
  const rc = rcTankMaterial(itemId);
  if (rc) return { itemId, label: rc.name, recipeMaps: [] };
  if (isCraftingStation(itemId)) return { itemId: CRAFTING_STATION_ITEM, label: "合成站", recipeMaps: [] };
  if (itemId === BLAST_FURNACE_ITEM) return { itemId, label: "高炉", recipeMaps: [BLAST_FURNACE_MAP] };
  if (isLaunchPad(itemId)) return { itemId, label: "火箭发射平台", recipeMaps: [] };
  if (itemId === NASA_WORKBENCH) return { itemId, label: "NASA 工作台", recipeMaps: [] };
  if (itemId === WORKBENCH_ITEM) return { itemId, label: "工作台", recipeMaps: [] };
  if (itemId === CAULDRON_ITEM) return { itemId, label: "炼药锅", recipeMaps: [] };
  if (isDryingRack(itemId)) return { itemId, label: "晾干架", recipeMaps: [] };
  if (itemId === VENDING_ITEM) return { itemId, label: "自动售货机", recipeMaps: [] };
  const smeltery = smelteryKind(itemId);
  if (smeltery) return { itemId, label: smeltery === "furnace" ? "冶炼炉控制器" : smeltery === "table" ? "浇铸台" : CASTING_BASIN_NAME, recipeMaps: [] };
  const tinkers = tinkersStationLabel(itemId);
  if (tinkers) return { itemId, label: tinkers, recipeMaps: [] };
  if (isSeedGenerator(itemId)) return { itemId, label: chineseResourceName({ id: itemId, kind: "item" }) ?? "种子生成器", recipeMaps: [SEED_GENERATOR_MAP] };
  if (catalog) return catalog.find((machine) => machine.itemId === itemId);
  return (
    profiles.get(itemId) ??
    (itemId === DEFAULT_MACHINE_ITEM
      ? { itemId, label: "熔炉", recipeMaps: ["Furnace"] }
      : undefined)
  );
}
export function recipeFitsMachine(recipe: Recipe, itemId = DEFAULT_MACHINE_ITEM) {
  return !!machineProfile(itemId)?.recipeMaps.includes(recipe.source?.recipeMap ?? recipe.machineType) &&
    steamRecipeFits(recipe, itemId);
}
export const machineSlotKey = (resource: ResourceAmount) =>
  JSON.stringify([resource.kind, resource.id, resource.consumed !== false, resource.chance ?? 1]);
const portsByRecipeSide = new WeakMap<ResourceAmount[], ResourceAmount[]>();
export function machinePorts(resources: ResourceAmount[]) {
  const cached = portsByRecipeSide.get(resources);
  if (cached) return cached;
  const ports = new Map<string, ResourceAmount>();
  for (const slot of resources) {
    const resource = withTinkersPartTag(slot);
    const key = machineSlotKey(resource),
      previous = ports.get(key);
    ports.set(
      key,
      previous ? { ...previous, amount: previous.amount + resource.amount } : resource,
    );
  }
  const result = [...ports.values()].map((slot) => {
    const amount = slot.kind === "fluid" ? fluidRecipeAmount(slot.amount) : slot.amount;
    return amount === slot.amount ? slot : { ...slot, amount };
  });
  portsByRecipeSide.set(resources, result);
  return result;
}
const portIndexes = new WeakMap<ResourceAmount[], ReadonlyMap<string, ResourceAmount>>();
export function machinePortByKey(resources: ResourceAmount[], key: string) {
  let index = portIndexes.get(resources);
  if (!index) {
    index = new Map(machinePorts(resources).map((resource) => [machineSlotKey(resource), resource]));
    portIndexes.set(resources, index);
  }
  return index.get(key);
}
export const GIANT_OUTPUT_CAPACITY = 100_000_000;
export function machineOutputCapacity(state: MachineRecipeState, resource: ResourceAmount) {
  if(resource.kind==="fluid" && state.giantOutputs?.includes(machineSlotKey(resource))) return GIANT_OUTPUT_CAPACITY;
  if (state.hatchLimits?.outputs[machineSlotKey(resource)] !== undefined) return state.hatchLimits.outputs[machineSlotKey(resource)];
  if (resource.kind !== "fluid") return 64;
  return state.giantOutputs?.includes(machineSlotKey(resource)) ? GIANT_OUTPUT_CAPACITY : 64_000;
}

export const validRecipePriority = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);

export const validRecipeCopyLimit = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export interface MachineRecipeState {
  priority?: number;
  /** Undefined is AUTO; zero prevents new rounds, not completion of existing rounds. */
  copyLimit?: number;
  hatchLimits?: { inputs: Record<string,number>; outputs: Record<string,number> };
  giantOutputs?: string[];
  virtualCircuit?: number;
  recipe: Recipe;
  inputs: Record<string, number>;
  outputs: Record<string, number>;
  inputItems?: Record<string, IndexedResource>;
  processing?: {
    progressSeconds: number;
    durationTicks?: number;
    eut?: number;
    batches?: number;
    reservedCopies?: number;
    round?: ElectricRound;
  };
}
export const isSteamFuelSlot = (recipe: Recipe, slot: ResourceAmount) =>
  !!recipe.metadata?.steamFuelPerTick && slot.kind === "fluid" && slot.id === STEAM_FUEL_ID;

export function machineInputAmount(state: MachineRecipeState, resource: ResourceAmount) {
  return suppliesVirtualCircuit(state.virtualCircuit, resource) ? Infinity : state.inputs[machineSlotKey(resource)] ?? 0;
}

export function machineRoundCapacity(state: MachineRecipeState, limit: number) {
  let batches = limit;
  for (const item of machinePorts(state.recipe.inputs)) {
    if (isSteamFuelSlot(state.recipe, item)) continue;
    if (item.consumed === false && isConfigurationCircuit(item)) {
      if (machineInputAmount(state, item) < item.amount) return 0;
      continue;
    }
    batches = Math.min(
      batches,
      Math.floor(machineInputAmount(state, item) / item.amount),
    );
  }
  return machineOutputBatchLimit(state, batches);
}

export function machineOutputBatchLimit(state: MachineRecipeState, limit: number) {
  let batches = limit;
  for (const item of machinePorts(state.recipe.outputs)) {
    const room = machineOutputCapacity(state, item) - (state.outputs[machineSlotKey(item)] ?? 0);
    batches = Math.min(batches, Math.floor(room / item.amount));
  }
  return Math.max(0, batches);
}
export function startMachineRound(
  state: MachineRecipeState,
  batches: number,
  timing?: { durationTicks: number; eut?: number; round?: ElectricRound },
) {
  const inputs = { ...state.inputs };
  for (const item of machinePorts(state.recipe.inputs))
    if (item.consumed !== false && !isSteamFuelSlot(state.recipe, item)) {
      inputs[machineSlotKey(item)] -= item.amount * batches;
      const actual = state.inputItems?.[machineSlotKey(item)] ?? item;
      recordProduction("input", actual.kind, actual.id, item.amount * batches);
    }
  return { ...state, inputs, processing: { progressSeconds: 0, batches, ...timing } };
}
export function finishMachineRound(
  state: MachineRecipeState,
  random = Math.random,
  cleanness = 10000,
): MachineRecipeState {
  const outputs = { ...state.outputs };
  for (const item of machinePorts(state.recipe.outputs)) {
    const batches = state.processing?.batches ?? 1;
    const chance = (item.chance ?? 1) * (item.kind === "item" ? cleanness / 10000 : 1);
    let made = batches;
    if (chance < 1) {
      made = 0;
      for (let i = 0; i < batches; i++) if (random() < chance) made++;
    }
    outputs[machineSlotKey(item)] = (outputs[machineSlotKey(item)] ?? 0) + made * item.amount;
    recordProduction("output", item.kind, item.id, made * item.amount);
  }
  return { ...state, outputs, processing: undefined };
}
export function createMachineRecipe(recipe: Recipe, itemId?: string): MachineRecipeState {
  recipe = prepareSteamRecipe(recipe, itemId);
  return {
    recipe: structuredClone(recipe),
    inputs: Object.fromEntries(machinePorts(recipe.inputs).map((r) => [machineSlotKey(r), 0])),
    outputs: Object.fromEntries(machinePorts(recipe.outputs).map((r) => [machineSlotKey(r), 0])),
  };
}
export function adaptSavedSteamRecipe(state: MachineRecipeState, itemId?: string): MachineRecipeState {
  if (!state?.recipe || !Array.isArray(state.recipe.inputs) || !Array.isArray(state.recipe.outputs)) return state;
  const recipe = prepareSteamRecipe(state.recipe, itemId);
  if (recipe === state.recipe) return state;
  const fuel = recipe.inputs.find((slot) => isSteamFuelSlot(recipe, slot))!;
  return {
    ...state,
    recipe,
    inputs: { ...state.inputs, [machineSlotKey(fuel)]: 0 },
    processing: state.processing && { ...state.processing, progressSeconds: 0, durationTicks: recipe.durationTicks },
  };
}

export function hasMachineBuffers(state: MachineRecipeState | undefined) {
  return (
    !!state &&
    (!!state.processing ||
      [...Object.values(state.inputs), ...Object.values(state.outputs)].some((count) => count > 0))
  );
}
export function isMachineRecipeState(value: unknown): value is MachineRecipeState {
  if (!value || typeof value !== "object") return false;
  const state = value as MachineRecipeState;
  if (state.priority !== undefined && !validRecipePriority(state.priority)) return false;
  if (state.copyLimit !== undefined && !validRecipeCopyLimit(state.copyLimit)) return false;
  if (state.hatchLimits !== undefined && (!state.hatchLimits || !["inputs","outputs"].every(side => {
    const limits=state.hatchLimits![side as "inputs"|"outputs"];
    return !!limits && typeof limits==="object" && !Array.isArray(limits) && Object.values(limits).every(n=>Number.isSafeInteger(n)&&n>=0);
  }))) return false;
  if (state.virtualCircuit !== undefined && !validVirtualCircuit(state.virtualCircuit)) return false;
  const recipe = state.recipe;
  if (
    state.processing !== undefined &&
    (!state.processing ||
      !Number.isFinite(state.processing.progressSeconds) ||
      state.processing.progressSeconds < 0 ||
      (state.processing.round !== undefined &&
        (!validElectricRound(state.processing.round) || state.processing.eut === undefined)) ||
      (state.processing.reservedCopies !== undefined && (!Number.isSafeInteger(state.processing.reservedCopies) || state.processing.reservedCopies < 1)) ||
      (state.processing.batches !== undefined &&
        (!Number.isInteger(state.processing.batches) ||
          state.processing.batches < 1 ||
          state.processing.batches > Number.MAX_SAFE_INTEGER)) ||
      (state.processing.durationTicks !== undefined &&
        (!Number.isFinite(state.processing.durationTicks) || state.processing.durationTicks < 1)) ||
      (state.processing.eut !== undefined &&
        (state.processing.durationTicks === undefined ||
          !Number.isFinite(state.processing.eut) ||
          state.processing.eut <= 0)) ||
      state.processing.progressSeconds >
        (state.processing.round?.durationTicks ??
          state.processing.durationTicks ??
          recipe?.durationTicks ??
          0) /
          20)
  )
    return false;
  if (
    !recipe ||
    typeof recipe.id !== "string" ||
    typeof recipe.machineType !== "string" ||
    !Number.isFinite(recipe.durationTicks) ||
    recipe.durationTicks < 0 ||
    !Number.isFinite(recipe.eut)
  )
    return false;
  const resourceValid = (r: ResourceAmount) =>
    !!r &&
    typeof r.id === "string" &&
    typeof r.kind === "string" &&
    Number.isFinite(r.amount) &&
    r.amount >= 0;
  if (
    !Array.isArray(recipe.inputs) ||
    !Array.isArray(recipe.outputs) ||
    !recipe.inputs.every(resourceValid) ||
    !recipe.outputs.every(resourceValid)
  )
    return false;
  if (state.giantOutputs !== undefined) {
    const fluidKeys = new Set(machinePorts(recipe.outputs).filter((item) => item.kind === "fluid").map(machineSlotKey));
    if (!Array.isArray(state.giantOutputs) || new Set(state.giantOutputs).size !== state.giantOutputs.length ||
      !state.giantOutputs.every((key) => fluidKeys.has(key))) return false;
  }
  if (
    state.inputItems !== undefined &&
    (!state.inputItems ||
      typeof state.inputItems !== "object" ||
      Array.isArray(state.inputItems) ||
      !Object.entries(state.inputItems).every(
        ([key, item]) =>
          Object.hasOwn(state.inputs ?? {}, key) &&
          item?.kind === "item" &&
          typeof item.id === "string",
      ))
  )
    return false;
  return (["inputs", "outputs"] as const).every((side) => {
    const counts = state[side];
    if (!counts || typeof counts !== "object" || Array.isArray(counts)) return false;
    const keys = machinePorts(recipe[side]).map(machineSlotKey);
    return (
      Object.keys(counts).every((key) => keys.includes(key)) &&
      keys.every((key) => Number.isFinite(counts[key]) && counts[key] >= 0)
    );
  });
}
