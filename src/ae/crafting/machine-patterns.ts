import { hatchRecipeIssue, hatchRecipeIssueText } from "../../factory/machines/construction/hatch-capacity";
import { spatialRecipeFits } from "../../factory/machines/construction/spatial";
import { originalMachineRun } from "../../factory/energy/machine-rules";
import {
  DEFAULT_MACHINE_ITEM,
  hasMachineBuffers,
  recipeFitsMachine,
} from "../../factory/machines/machine-recipes";
import type { BoardNode } from "../../factory/board/node-types";
import type { MachineNode } from "../../factory/machines/MachineCard";
import type { Recipe } from "../../recipes/types";
import { isWorkbench } from "../../recipes/crafting/craft";
import {
  electricMachineDefinition,
  electricRecipeStats,
  VOLTAGES,
  energyAmps,
} from "../../factory/energy/model";
import { powerDeviceKind } from "../../factory/energy/power-devices";
import { isFurnace, fuelSeconds } from "../../factory/machines/furnace/furnace-fuels";
import { emptyFurnace } from "../../factory/machines/furnace/furnace";
import { PATTERNS_PER_INTERFACE } from "./assembler";
import { blastHeatAvailable, blastHeatRequired, blastHeatShortage } from "../../factory/energy/blast-heat";
import {
  calculateElectricRound,
  electricBatchLimit,
  electricRoundVoltageFits,
  recipeVoltageLimit,
  type ElectricRound,
} from "../../factory/energy/overclock";
import { machineParallelLimit } from "../../factory/energy/machine-behavior";
import { productionEnergy } from "../../factory/energy/production-power";
import type { AssemblyStep } from "./assembler";

export const MAX_MACHINE_COPIES = 64;
export interface MachinePatterns {
  copies: number;
  installed: boolean;
  mode: "fixed" | "ae";
  slots: (Recipe | null)[];
}
export interface MachineWork {
  recipeId: string;
  seconds: number;
  eut: number;
  fuel: boolean;
  requiredHeat?: number;
}
export const emptyMachinePatterns = (): MachinePatterns => ({
  copies: 1,
  installed: false,
  mode: "fixed",
  slots: Array(PATTERNS_PER_INTERFACE).fill(null),
});
export const isPatternMachine = (node: MachineNode) =>
  !node.data.rcTank && !node.data.nonRecipe && !node.data.debugPower && !powerDeviceKind(node.data.machineItemId);

export function machineWork(
  recipe: Recipe,
  itemId = DEFAULT_MACHINE_ITEM,
): MachineWork | undefined {
  if (
    !recipe ||
    typeof recipe.id !== "string" ||
    isWorkbench(recipe) ||
    !Array.isArray(recipe.inputs) ||
    recipe.inputs.length > 32 ||
    !Array.isArray(recipe.outputs) ||
    !recipe.outputs.length ||
    recipe.outputs.length > 10 ||
    ![...recipe.inputs, ...recipe.outputs].every(
      (item) =>
        item?.kind === "item" &&
        typeof item.id === "string" &&
        Number.isSafeInteger(item.amount) &&
        item.amount > 0 &&
        item.amount <= 1_000_000 &&
        (item.chance ?? 1) === 1 &&
        (item.consumeChance ?? 1) === 1 &&
        (item.alternatives === undefined ||
          (Array.isArray(item.alternatives) &&
            item.alternatives.every(
              (option) => option?.kind === "item" && typeof option.id === "string",
            ))),
    )
  )
    return;
  const definition = electricMachineDefinition(itemId);
  const map = recipe.source?.recipeMap ?? recipe.machineType;
  if (definition && !definition.recipeMaps.includes(map)) return;
  const { eut, durationTicks } = electricRecipeStats({ recipe, inputs: {}, outputs: {} }, itemId);
  if (
    !Number.isFinite(eut) ||
    !Number.isFinite(durationTicks) ||
    durationTicks < 1 ||
    (definition ? eut <= 0 : eut !== 0)
  )
    return;
  return {
    recipeId: recipe.id,
    seconds: durationTicks / 20,
    eut,
    fuel: isFurnace(itemId),
    requiredHeat: blastHeatRequired(recipe, itemId),
  };
}

export function machineHeatShortage(node: MachineNode, work: MachineWork) {
  const energy = productionEnergy(node.data);
  return blastHeatShortage(
    work.requiredHeat,
    blastHeatAvailable(node.data.machineItemId, node.data.blastCoilId, energy.tier),
  );
}

export function validMachinePatterns(node: MachineNode) {
  const settings = node.data.aePatterns;
  if (settings === undefined) return true;
  return (
    !!settings &&
    (isPatternMachine(node) ||
      ((!!node.data.nonRecipe || node.data.powerDevice?.kind === "generator") &&
        settings.mode === "fixed" && settings.installed === false &&
        Array.isArray(settings.slots) && settings.slots.every((recipe) => recipe === null))) &&
    Number.isInteger(settings.copies) &&
    settings.copies >= 1 &&
    settings.copies <= MAX_MACHINE_COPIES &&
    typeof settings.installed === "boolean" &&
    (settings.mode === "fixed" ||
      (settings.mode === "ae" &&
        settings.installed &&
        !hasMachineBuffers(node.data.machineRecipe))) &&
    Array.isArray(settings.slots) &&
    settings.slots.length === PATTERNS_PER_INTERFACE &&
    settings.slots.every(
      (recipe) =>
        recipe === null || (settings.installed && !!machineWork(recipe, node.data.machineItemId)),
    )
  );
}

export function acceptsMachinePattern(node: MachineNode, recipe: Recipe) {
  return (
    recipeFitsMachine(recipe, node.data.machineItemId) &&
    !!machineWork(recipe, node.data.machineItemId)
  );
}

export function replaceMachinePattern(node: BoardNode | undefined, index: number, recipe: Recipe | null) {
  if (node?.type !== "machine" || !node.data.aePatterns?.installed)
    return "这台机器的 ME 接口已不存在";
  if (node.data.pendingConstruction) return "请先完成机器搭建";
  const settings = node.data.aePatterns;
  if (index < 0 || index >= settings.slots.length) return "样板格已不存在";
  const issue = recipe && hatchRecipeIssue(node.data,recipe);
  if (issue) return hatchRecipeIssueText(issue);
  if (recipe && !acceptsMachinePattern(node, recipe))
    return "当前样板支持本机可执行的确定性物品配方";
  const slots = settings.slots.slice();
  slots[index] = recipe;
  return { ...settings, slots };
}

export function machineBatchLimit(node: MachineNode, work: MachineWork, seconds: number) {
  if (node.data.nonRecipePaused || node.data.powerShutdown || machineHeatShortage(node, work)) return 0;
  const currentRecipe = node.data.aePatterns?.slots.find(r => r?.id === work.recipeId) ?? node.data.machineRecipe?.recipe;
  if (currentRecipe && hatchRecipeIssue(node.data,currentRecipe)) return 0;
  const copies = node.data.aePatterns?.copies ?? 1;
  if (work.eut > 0) {
    const energy = productionEnergy(node.data);
    const voltage = VOLTAGES[energy.tier];
    const recipe = node.data.aePatterns?.slots.find(r => r?.id === work.recipeId) ?? node.data.machineRecipe?.recipe;
    if (recipe) {
      const original = originalMachineRun(recipe, energy, node.data.machineItemId, node.data.blastCoilId);
      if (original) return original.report.state === "ok" ? machineParallelLimit(node.data.machineItemId, energy.tier, copies, recipe, energy, node.data.blastCoilId) : 0;
    }
    if (voltage < work.eut) return 0;
    return Math.min(
      copies,
      Math.floor((voltage * energyAmps(energy)) / work.eut),
      Math.floor((energy.stored + 1e-8) / (work.eut * 20 * Math.min(seconds, work.seconds))),
    );
  }
  if (work.fuel) {
    const heat = node.data.furnace ?? emptyFurnace();
    const available =
      heat.burnRemaining + (heat.fuel?.count ?? 0) * fuelSeconds(heat.fuel?.resource);
    return Math.min(copies, Math.floor((available + 1e-8) / Math.min(seconds, work.seconds)));
  }
  return copies;
}

export function advanceMachineWork(
  node: MachineNode,
  work: MachineWork,
  batches: number,
  seconds: number,
  round?: ElectricRound,
) {
  if (machineHeatShortage(node, work)) return { node, seconds: 0 };
  if (work.eut > 0) {
    const energy = productionEnergy(node.data);
    const eut = round?.eut ?? work.eut * batches;
    const costPerSecond = 20 * eut;
    const voltage = VOLTAGES[energy.tier];
    const recipe = node.data.aePatterns?.slots.find(r => r?.id === work.recipeId) ?? node.data.machineRecipe?.recipe;
    if (recipe && !spatialRecipeFits(node.data, recipe)) return { node, seconds: 0 };
    const original = recipe ? originalMachineRun(recipe, energy, node.data.machineItemId, node.data.blastCoilId) : undefined;
    if (original && original.report.state !== "ok") return { node, seconds: 0 };
    if (
      (!original && recipeVoltageLimit(energy, node.data.machineItemId) < work.eut) ||
      voltage * energyAmps(energy) < eut ||
      (!original && round && !electricRoundVoltageFits(work.eut, energy.tier, round, node.data.machineItemId,
        recipeVoltageLimit(energy, node.data.machineItemId)))
    )
      return { node, seconds: 0 };
    const elapsed = Math.min(seconds, energy.stored / costPerSecond);
    if (!elapsed) return { node, seconds: 0 };
    return {
      node: {
        ...node,
        data: {
          ...node.data,
          energy: { ...energy, stored: Math.max(0, energy.stored - elapsed * costPerSecond) },
        },
      },
      seconds: elapsed,
    };
  }
  if (work.fuel) {
    const heat = node.data.furnace ?? emptyFurnace();
    const burn = fuelSeconds(heat.fuel?.resource);
    const needed = Math.min(
      heat.fuel?.count ?? 0,
      burn > 0 ? Math.ceil(Math.max(0, seconds * batches - heat.burnRemaining - 1e-9) / burn) : 0,
    );
    const total = heat.burnRemaining + needed * burn;
    const elapsed = Math.min(seconds, total / batches);
    if (!elapsed) return { node, seconds: 0 };
    const fuel =
      heat.fuel && heat.fuel.count > needed
        ? { ...heat.fuel, count: heat.fuel.count - needed }
        : null;
    return {
      node: {
        ...node,
        data: {
          ...node.data,
          furnace: {
            fuel,
            burnRemaining: Math.max(0, total - elapsed * batches),
            burnTotal: Math.max(heat.burnTotal, total),
          },
        },
      },
      seconds: elapsed,
    };
  }
  return { node, seconds };
}

export function advanceElectricAssembly(
  initial: MachineNode,
  step: AssemblyStep,
  ready: number,
  seconds: number,
) {
  if (initial.data.powerShutdown || (initial.data.nonRecipePaused &&
      !(initial.data.machineItemId?.startsWith("gregtech:") && step.feed?.running))) return { node: initial, step };
  const work = step.machine;
  const feed = step.feed;
  if (!work || !feed || machineHeatShortage(initial, work)) return { node: initial, step };
  let node = initial,
    remaining = step.remaining,
    elapsed = step.elapsed;
  let running = feed.running,
    round = feed.round;
  let availableBatches = ready;
  for (let i = 0; i < 21 && seconds > 1e-9 && remaining; i++) {
    const energy = productionEnergy(node.data);
    if (!running) {
      if (node.data.nonRecipePaused) break;
      const recipe = node.data.aePatterns?.slots.find(recipe => recipe?.id === work.recipeId) ?? node.data.machineRecipe?.recipe;
      const original = recipe ? originalMachineRun(recipe, energy, node.data.machineItemId, node.data.blastCoilId) : undefined;
      if (original && original.report.state !== "ok") break;
      const availableHeat = blastHeatAvailable(
        node.data.machineItemId,
        node.data.blastCoilId,
        energy.tier,
      );
      const batches = Math.min(
        availableBatches,
        remaining,
        step.serial
          ? 1
          : machineParallelLimit(
              node.data.machineItemId,
              energy.tier,
              node.data.aePatterns?.copies ?? 1,
              recipe, energy, node.data.blastCoilId,
            ),
        electricBatchLimit(
          work.eut,
          energy,
          node.data.machineItemId,
          work.requiredHeat,
          availableHeat,
          recipe, node.data.blastCoilId,
        ),
      );
      if (!batches) break;
      const calculated = calculateElectricRound(
        { eut: work.eut, durationTicks: Math.round(work.seconds * 20), recipe: recipe ?? undefined },
        energy,
        batches,
        node.data.machineItemId,
        work.requiredHeat,
        availableHeat,
        node.data.blastCoilId,
        node.data.aePatterns?.copies ?? 1,
      );
      if (energy.stored + 1e-8 < calculated.eut) break;
      running = batches;
      round = calculated;
    }
    const duration = round ? round.durationTicks / 20 : work.seconds;
    const availableEnergy = productionEnergy(node.data);
    const tickWork = Math.min(seconds, 1 / 20, Math.max(0, duration - elapsed));
    if (running && round && tickWork > 0 && availableEnergy.stored + 1e-8 < round.eut * 20 * tickWork) {
      node = { ...node, data: { ...node.data, nonRecipePaused: true, powerShutdown: true, energy: { ...availableEnergy, stored: 0 } } };
      elapsed = 0;
      break;
    }
    const advanced = advanceMachineWork(
      node,
      work,
      running,
      Math.min(seconds, duration - elapsed),
      round,
    );
    if (!advanced.seconds) break;
    node = advanced.node;
    elapsed += advanced.seconds;
    seconds -= advanced.seconds;
    if (elapsed + 1e-9 < duration) break;
    remaining -= running;
    availableBatches -= running;
    running = 0;
    elapsed = 0;
    round = undefined;
  }
  return {
    node,
    step:
      node === initial ? step : { ...step, remaining, elapsed, feed: { ...feed, running, round } },
  };
}
