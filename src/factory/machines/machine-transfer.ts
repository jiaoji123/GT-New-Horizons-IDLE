import { machineInputCapacity } from "./liquid-air-hatch";
import { sharedSlot } from "./shared-recipes";
import type { MachineNode } from "./MachineCard";
import type { Stack } from "../../inventory/model";
import { batteryCharge } from "../energy/battery-data";
import type { IndexedResource } from "../../items/types";
import { machinePorts, machineSlotKey, type MachineRecipeState } from "./machine-recipes";
const same = (a: IndexedResource, b: IndexedResource) => a.kind === b.kind && a.id === b.id;
function accepts(slot: IndexedResource, item: IndexedResource, depth = 0): boolean {
  return (
    same(slot, item) ||
    (depth < 2 && !!slot.alternatives?.some((face) => accepts(face, item, depth + 1)))
  );
}
// A transfer conserves items between the hand and one physical buffer. Outputs are take-only.
export function transferMachineSlot(
  state: MachineRecipeState,
  side: "inputs" | "outputs",
  key: string,
  held: Stack | null,
  right: boolean,
) {
  const slot = machinePorts(state.recipe[side]).find(
    (resource) => machineSlotKey(resource) === key,
  );
  if (!slot || slot.kind !== "item") return null;
  const count = state[side][key] ?? 0;
  const actual = side === "inputs" ? (state.inputItems?.[key] ?? slot) : slot;
  if (side === "inputs" && held) {
    if (batteryCharge(held) > 0) return null;
    if (!accepts(slot, held.resource) || (count > 0 && !same(actual, held.resource))) return null;
    const moved = Math.min(right ? 1 : held.count, Math.max(0, machineInputCapacity(slot,false,state) - count));
    if (!moved) return null;
    return {
      state: {
        ...state,
        inputs: { ...state.inputs, [key]: count + moved },
        inputItems: { ...state.inputItems, [key]: held.resource },
      },
      held: moved < held.count ? { ...held, count: held.count - moved } : null,
    };
  }
  if (right || !count || (held && !same(actual, held.resource))) return null;
  const moved = Math.min(count, 64 - (held?.count ?? 0));
  if (!moved || !Number.isInteger(moved)) return null;
  return {
    state: { ...state, [side]: { ...state[side], [key]: count - moved } },
    held: { resource: actual, count: (held?.count ?? 0) + moved } as Stack,
  };
}

export function repeatsMachineInput(data: MachineNode["data"], targetKey: string, resource: IndexedResource) {
  if (!data.uniqueItemInputs || data.automatic || resource.kind !== "item") return false;
  return [data.machineRecipe, ...(data.sharedRecipes?.extra ?? [])].some((state, section) =>
    state && machinePorts(state.recipe.inputs).some((slot) => {
      const key = machineSlotKey(slot);
      const actual = state.inputItems?.[key] ?? slot;
      return sharedSlot(section, key) !== targetKey && state.inputs[key] > 0 &&
        same(actual, resource) && actual.nbt === resource.nbt;
    }));
}

type CacheSide = "inputs" | "outputs";
const hasCache = (state: MachineRecipeState | undefined, side: CacheSide) =>
  !!state && Object.values(state[side]).some((amount) => amount > 0);

function hasMachineSideCache(data: MachineNode["data"], side: CacheSide) {
  return data.aePatterns?.mode !== "ae" && !data.nonRecipe &&
    (hasCache(data.machineRecipe, side) || !!data.sharedRecipes?.extra.some((state) => hasCache(state, side)) ||
      (side === "inputs" && !!(data.furnace?.autoInput || data.furnace?.fuel || data.steamBuffer)));
}

export function clearMachineSideCache(data: MachineNode["data"], side: CacheSide): MachineNode["data"] | undefined {
  if (data.automatic) return { ...data, ...(side === "inputs" && data.steamBuffer !== undefined ? { steamBuffer: 0 } : {}), automatic: side === "inputs"
    ? { ...data.automatic, inputs: data.automatic.inputs.map(({ stack: _stack, ...slot }) => slot) }
    : { ...data.automatic, outputs: Object.fromEntries(Object.entries(data.automatic.outputs).map(([key, slot]) => [key, { ...slot, count: 0 }])) } };
  if (!hasMachineSideCache(data, side)) return;
  const clear = (state: MachineRecipeState): MachineRecipeState => hasCache(state, side) ? {
    ...state,
    [side]: Object.fromEntries(Object.keys(state[side]).map((key) => [key, 0])),
    ...(side === "inputs" ? { inputItems: undefined } : {}),
  } : state;
  return {
    ...data,
    ...(side === "inputs" && data.steamBuffer !== undefined ? { steamBuffer: 0 } : {}),
    machineRecipe: data.machineRecipe && clear(data.machineRecipe),
    sharedRecipes: data.sharedRecipes && { ...data.sharedRecipes, extra: data.sharedRecipes.extra.map(clear) },
    furnace: side === "inputs" && data.furnace
      ? { ...data.furnace, autoInput: undefined, autoMissing: undefined, fuel: null } : data.furnace,
  };
}
