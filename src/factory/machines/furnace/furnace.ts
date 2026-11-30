import type { Recipe } from "../../../recipes/types";
import type { Stack } from "../../../inventory/model";
import { transferMachineSlot } from "../machine-transfer";
import { BLAST_FURNACE_MAP, fuelSeconds } from "./furnace-fuels";
import {
  finishMachineRound,
  machineRoundCapacity,
  machineOutputBatchLimit,
  startMachineRound,
  machinePorts,
  machineSlotKey,
  type MachineRecipeState,
} from "../machine-recipes";
export interface FurnaceState {
  autoRecipe?: boolean;
  autoInput?: Stack;
  autoMissing?: boolean;
  fuelId?: string;
  fuel: Stack | null;
  burnRemaining: number;
  burnTotal: number;
}
export const emptyFurnace = (): FurnaceState => ({ fuel: null, burnRemaining: 0, burnTotal: 0 });
export function validFurnace(value: unknown): value is FurnaceState {
  if (!value || typeof value !== "object") return false;
  const v = value as FurnaceState;
  return (
    (v.fuelId === undefined || (typeof v.fuelId === "string" && fuelSeconds({ id: v.fuelId, kind: "item", recipeCount: 0 }) > 0)) &&
    (v.autoRecipe === undefined || typeof v.autoRecipe === "boolean") &&
    (v.autoInput === undefined || (v.autoRecipe === true && v.autoInput?.resource?.kind === "item" &&
      typeof v.autoInput.resource.id === "string" && Number.isInteger(v.autoInput.count) &&
      v.autoInput.count > 0 && v.autoInput.count <= 64)) &&
    (v.autoMissing === undefined || typeof v.autoMissing === "boolean") &&
    Number.isFinite(v.burnRemaining) &&
    v.burnRemaining >= 0 &&
    Number.isFinite(v.burnTotal) &&
    v.burnTotal >= v.burnRemaining &&
    (v.fuel === null ||
      (!!v.fuel &&
        fuelSeconds(v.fuel.resource) > 0 &&
        Number.isInteger(v.fuel.count) &&
        v.fuel.count > 0 &&
        v.fuel.count <= 64))
  );
}
export function selectFurnaceFuel(state: FurnaceState, id: string) {
  if (id && !fuelSeconds({ id, kind: "item", recipeCount: 0 })) return;
  if (id && state.fuel && state.fuel.resource.id.replace(/@0$/, "") !== id) return;
  return { ...state, fuelId: id || undefined };
}
export function transferFurnaceFuel(value: FurnaceState, held: Stack | null, right: boolean) {
  const slot = value.fuel;
  if (held) {
    if (
      !fuelSeconds(held.resource) ||
      (value.fuelId && value.fuelId !== held.resource.id.replace(/@0$/, "")) ||
      (slot && (slot.resource.id !== held.resource.id || slot.resource.kind !== held.resource.kind))
    )
      return null;
    const count = Math.min(right ? 1 : held.count, 64 - (slot?.count || 0));
    if (!count) return null;
    return {
      furnace: { ...value, fuel: { resource: held.resource, count: (slot?.count || 0) + count } },
      held: count < held.count ? { ...held, count: held.count - count } : null,
    };
  }
  if (!slot) return null;
  const count = right ? Math.ceil(slot.count / 2) : slot.count;
  return {
    furnace: { ...value, fuel: count < slot.count ? { ...slot, count: slot.count - count } : null },
    held: { ...slot, count },
  };
}
export function supportsFurnaceRecipe(recipe: Recipe) {
  return (
    ["Furnace", BLAST_FURNACE_MAP].includes(recipe.source?.recipeMap ?? recipe.machineType) &&
    recipe.durationTicks > 0 &&
    recipe.inputs.length > 0 &&
    recipe.outputs.length > 0 &&
    [...recipe.inputs, ...recipe.outputs].every(
      (item) =>
        item.kind === "item" &&
        Number.isInteger(item.amount) &&
        item.amount > 0 &&
        (item.chance ?? 1) === 1 &&
        ((item as { consumeChance?: number }).consumeChance ?? 1) === 1,
    )
  );
}
const hasInputs = (state: MachineRecipeState) =>
  machinePorts(state.recipe.inputs).every(
    (item) => (state.inputs[machineSlotKey(item)] || 0) >= item.amount,
  );
const hasOutputRoom = (state: MachineRecipeState) => {
  const batches = state.processing?.batches ?? 1;
  return machineOutputBatchLimit(state, batches) === batches;
};
export function furnaceStatus(state: MachineRecipeState | undefined, furnace: FurnaceState) {
  if (!state) return furnace.autoRecipe
    ? furnace.autoMissing ? "无法烧制" : furnace.autoInput ? "识别烧制配方" : "等待自动进料"
    : "选择配方";
  if (!supportsFurnaceRecipe(state.recipe)) return "配方暂不支持加工";
  if (!hasOutputRoom(state)) return "输出缓存已满";
  if (!state.processing && !hasInputs(state)) {
    if (furnace.autoMissing) return "无法烧制";
    const input = state.recipe.inputs[0];
    const queued = furnace.autoRecipe && furnace.autoInput;
    if (!queued || queued.count < input.amount ||
      !transferMachineSlot(state, "inputs", machineSlotKey(input), queued, false))
      return queued ? "等待自动配方切换" : "等待材料";
  }
  if (furnace.burnRemaining <= 0 && !furnace.fuel) return "等待燃料";
  return "正在加工";
}
// Reserve ingredients once per batch; processing protects that batch from recipe replacement.
export function advanceFurnace(
  state: MachineRecipeState | undefined,
  furnace: FurnaceState,
  seconds: number,
  copies = 1,
  itemId?: string,
) {
  if (!Number.isFinite(seconds) || seconds <= 0) return { state, furnace };
  let runtime = state,
    heat = furnace,
    time = Math.min(1, seconds);
  const idle = () => {
    if (heat.burnRemaining > 0)
      heat = { ...heat, burnRemaining: Math.max(0, heat.burnRemaining - time) };
  };
  if (!runtime || !supportsFurnaceRecipe(runtime.recipe)) {
    idle();
    return { state: runtime, furnace: heat };
  }
  const duration = runtime.recipe.durationTicks / 20;
  for (let step = 0; time > 1e-9 && step < 100; step++) {
    const batches = runtime.processing
      ? hasOutputRoom(runtime) ? runtime.processing.batches ?? 1 : 0
      : machineRoundCapacity(runtime, copies);
    if (!batches) {
      idle();
      break;
    }
    if (heat.burnRemaining <= 1e-9) {
      const fuel = heat.fuel,
        burn = fuelSeconds(fuel?.resource, itemId);
      if (!fuel || !burn) {
        if (heat.burnRemaining) heat = { ...heat, burnRemaining: 0 };
        break;
      }
      heat = {
        ...heat,
        fuel: fuel.count > 1 ? { ...fuel, count: fuel.count - 1 } : null,
        burnRemaining: burn,
        burnTotal: burn,
      };
    }
    if (!runtime.processing) runtime = startMachineRound(runtime, batches);
    const progress = runtime.processing!.progressSeconds,
      work = Math.min(time, heat.burnRemaining / batches, Math.max(0, duration - progress));
    heat = { ...heat, burnRemaining: Math.max(0, heat.burnRemaining - work * batches) };
    time -= work;
    if (progress + work >= duration - 1e-9) {
      runtime = finishMachineRound(runtime);
    } else {
      runtime = {
        ...runtime,
        processing: { ...runtime.processing!, progressSeconds: progress + work },
      };
      if (work <= 0) break;
    }
  }
  return { state: runtime, furnace: heat };
}
