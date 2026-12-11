import { machineInputAmount } from "./machine-recipes";
import { recordProduction } from "../overview/production-meter";
import { isSteamBufferSlot } from "./steam-buffer";
import { STEAM_FUEL_ID } from "./steam-machines";
import { machineInputCapacity } from "./liquid-air-hatch";
import {
  finishMachineRound,
  isSteamFuelSlot,
  machineRoundCapacity,
  startMachineRound,
  machineOutputCapacity,
  machinePorts,
  machineSlotKey,
  type MachineRecipeState,
} from "./machine-recipes";

function supported(runtime: MachineRecipeState) {
  const recipe = runtime.recipe;
  return (
    recipe.durationTicks > 0 &&
    recipe.outputs.length > 0 &&
    [...recipe.inputs, ...recipe.outputs].every(
      (item) =>
        (item.kind === "item" || item.kind === "fluid") &&
        item.amount > 0 &&
        Number.isFinite(item.amount) &&
        (item.kind !== "item" || Number.isInteger(item.amount)) &&
        Number.isFinite(item.chance ?? 1) &&
        (item.chance ?? 1) >= 0 &&
        (item.chance ?? 1) <= 1 &&
        (item.consumeChance ?? 1) === 1,
    )
  );
}

const hasInputs = (runtime: MachineRecipeState) =>
  machinePorts(runtime.recipe.inputs).every(
    (item) => isSteamFuelSlot(runtime.recipe, item) || machineInputAmount(runtime, item) >= item.amount,
  );

const hasOutputRoom = (runtime: MachineRecipeState) =>
  machinePorts(runtime.recipe.outputs).every(
    (item) =>
      (runtime.outputs[machineSlotKey(item)] ?? 0) +
        item.amount * (runtime.processing?.batches ?? 1) <=
      machineOutputCapacity(runtime, item),
  );

function steamSupply(runtime: MachineRecipeState) {
  const fuel = runtime.recipe.inputs.find((slot) => isSteamFuelSlot(runtime.recipe, slot));
  if (!fuel) return undefined;
  const key = machineSlotKey(fuel);
  const amount = Math.round(fuel.amount) * (runtime.processing?.batches ?? 1);
  const rate = amount / runtime.recipe.durationTicks;
  if (!Number.isFinite(rate) || rate <= 0) return undefined;
  // Charge against cumulative progress so splitting one round across updates cannot round it repeatedly.
  const progress = runtime.processing?.progressSeconds ?? 0;
  const spent = Math.min(amount, Math.ceil(progress * rate * 20 - 1e-9));
  const available = Math.floor(runtime.inputs[key] ?? 0);
  return { key, rate, amount, spent, available, workLimit: (spent + available) / (rate * 20) - progress };
}

/**
 * What a machine with no power port and no furnace fuel is doing: a coke oven or a bricked blast furnace works
 * through the recipe's own duration, taking its inputs at the start of a batch and handing out its outputs at the end.
 */
export function timedStatus(runtime: MachineRecipeState | undefined, liquidAirHatch = false) {
  if (!runtime) return "选择配方";
  if (!supported(runtime)) return "配方暂不支持加工";
  const inputs = machinePorts(runtime.recipe.inputs),
    outputs = machinePorts(runtime.recipe.outputs);
  if (inputs.some((item) => !isSteamFuelSlot(runtime.recipe, item) && item.amount > machineInputCapacity(item, liquidAirHatch, runtime))) return "单批材料超过缓存容量";
  if (outputs.some((item) => item.amount > machineOutputCapacity(runtime, item))) return "单批产出超过缓存容量";
  const finished = !!runtime.processing &&
    runtime.processing.progressSeconds + 1e-9 >= runtime.recipe.durationTicks / 20;
  if ((!runtime.processing || finished) && !hasOutputRoom(runtime)) return "输出缓存已满";
  if (finished) return "正在加工";
  if (!runtime.processing && !hasInputs(runtime)) return inputs.some((item) => isSteamBufferSlot(runtime.recipe, item) && machineInputAmount(runtime, item) < item.amount) ? "等待蒸汽" : "等待材料";
  const steam = steamSupply(runtime);
  if (steam && (runtime.processing ? steam.workLimit <= 1e-9 : steam.available < Math.ceil(steam.rate))) return "等待蒸汽";
  return "正在加工";
}

/**
 * Advance a fuel-less, power-less machine by `seconds`. One batch reserves its inputs, then the progress runs down
 * the recipe's duration; chance outputs are rolled once when that batch completes.
 */
export function advanceTimed(
  runtime: MachineRecipeState | undefined,
  seconds: number,
  random: () => number = Math.random,
  copies = 1,
  singleRound = false,
  liquidAirHatch = false,
  destinationFits?: (runtime: MachineRecipeState) => boolean,
): MachineRecipeState | undefined {
  const canFinish = (batch: MachineRecipeState) => hasOutputRoom(batch) && (destinationFits?.(batch) ?? true);
  if (!runtime || !Number.isFinite(seconds) || seconds <= 0) return runtime;
  const startStatus = timedStatus(runtime, liquidAirHatch);
  if (startStatus !== "正在加工" && !(runtime.processing && startStatus === "输出缓存已满")) return runtime;
  let next = runtime,
    time = seconds;
  for (let step = 0; time > 1e-9 && step < 100; step++) {
    if (next.processing && next.processing.progressSeconds + 1e-9 >= next.recipe.durationTicks / 20) {
      if (!canFinish(next)) break;
      next = finishMachineRound(next, random);
      if (singleRound) break;
      continue;
    }
    if (!next.processing) {
      if (!hasOutputRoom(next) || !hasInputs(next)) break;
      const steam = steamSupply(next);
      const limit = steam ? Math.min(copies * Number(next.recipe.metadata?.steamParallel ?? 1), Math.floor(steam.available / steam.rate)) : copies;
      const batches = machineRoundCapacity(next, limit);
      if (!batches) break;
      next = startMachineRound(next, batches, { durationTicks: next.recipe.durationTicks });
    }
    const steam = steamSupply(next);
    const duration = next.recipe.durationTicks / 20,
      progress = next.processing!.progressSeconds,
      work = Math.min(time, Math.max(0, duration - progress), steam ? steam.workLimit : Infinity);
    if (work <= 1e-9) break;
    time -= work;
    if (steam) {
      const paid = progress + work >= duration - 1e-9 ? steam.amount : Math.ceil((progress + work) * steam.rate * 20 - 1e-9);
      const used = Math.min(steam.available, Math.max(0, paid - steam.spent));
      next = { ...next, inputs: { ...next.inputs, [steam.key]: (next.inputs[steam.key] ?? 0) - used } };
      recordProduction("input", "fluid", STEAM_FUEL_ID, used);
    }
    if (progress + work >= duration - 1e-9 && canFinish(next)) {
      next = finishMachineRound(next, random);
      if (singleRound) break;
    } else {
      next = { ...next, processing: { ...next.processing!, progressSeconds: Math.min(progress + work, duration) } };
    }
  }
  return next;
}
