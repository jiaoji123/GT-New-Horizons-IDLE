import { machineInputCapacity } from "./liquid-air-hatch";
import {
  finishMachineRound,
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
    (item) => (runtime.inputs[machineSlotKey(item)] ?? 0) >= item.amount,
  );

const hasOutputRoom = (runtime: MachineRecipeState) =>
  machinePorts(runtime.recipe.outputs).every(
    (item) =>
      (runtime.outputs[machineSlotKey(item)] ?? 0) +
        item.amount * (runtime.processing?.batches ?? 1) <=
      machineOutputCapacity(runtime, item),
  );

/**
 * What a machine with no power port and no furnace fuel is doing: a coke oven or a bricked blast furnace works
 * through the recipe's own duration, taking its inputs at the start of a batch and handing out its outputs at the end.
 */
export function timedStatus(runtime: MachineRecipeState | undefined, liquidAirHatch = false) {
  if (!runtime) return "选择配方";
  if (!supported(runtime)) return "配方暂不支持加工";
  const inputs = machinePorts(runtime.recipe.inputs),
    outputs = machinePorts(runtime.recipe.outputs);
  if (inputs.some((item) => item.amount > machineInputCapacity(item, liquidAirHatch))) return "单批材料超过缓存容量";
  if (outputs.some((item) => item.amount > machineOutputCapacity(runtime, item))) return "单批产出超过缓存容量";
  if (!hasOutputRoom(runtime)) return "输出缓存已满";
  if (!runtime.processing && !hasInputs(runtime)) return "等待材料";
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
): MachineRecipeState | undefined {
  if (!runtime || !Number.isFinite(seconds) || seconds <= 0) return runtime;
  if (timedStatus(runtime, liquidAirHatch) !== "正在加工") return runtime;
  let next = runtime,
    time = seconds;
  for (let step = 0; time > 1e-9 && step < 100; step++) {
    if (!hasOutputRoom(next) || (!next.processing && !hasInputs(next))) break;
    if (!next.processing) {
      const batches = machineRoundCapacity(next, copies);
      if (!batches) break;
      next = startMachineRound(next, batches, { durationTicks: next.recipe.durationTicks });
    }
    const duration = next.recipe.durationTicks / 20,
      progress = next.processing!.progressSeconds,
      work = Math.min(time, Math.max(0, duration - progress));
    if (work <= 1e-9) break;
    time -= work;
    if (progress + work >= duration - 1e-9) {
      next = finishMachineRound(next, random);
      if (singleRound) break;
    } else {
      next = { ...next, processing: { ...next.processing!, progressSeconds: progress + work } };
    }
  }
  return next;
}
