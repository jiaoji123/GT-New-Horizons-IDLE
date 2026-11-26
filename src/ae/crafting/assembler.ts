import type { Node } from "@xyflow/react";
import type { Stack } from "../../inventory/model";
import type { Recipe, ResourceAmount } from "../../recipes/types";
import { isWorkbench } from "../../recipes/crafting/craft";
import type { MachineWork } from "./machine-patterns";
import { validElectricRound, type ElectricRound } from "../../factory/energy/overclock";

export const ME_INTERFACE_ID = "appliedenergistics2:tile.blockinterface";
export const ASSEMBLER_ID = "appliedenergistics2:tile.blockmolecularassembler";
export const ASSEMBLER_ART =
  "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/molecular_assembler-7396e47d8817.png";
export const PATTERNS_PER_INTERFACE = 9;
export const ASSEMBLER_SLOTS = 6;
export const MAX_INTERFACE_GROUPS = 8;
export const ASSEMBLY_SECONDS = 1;
export const MAX_ORDER_QUANTITY = 10000;
export const MAX_ORDERS = 32;
export const MAX_ASSEMBLY_STEPS = 64;

export interface AssemblyGroup {
  host: Stack | null;
  machines: Array<Stack | null>;
  patterns: Array<Recipe | null>;
}
export interface AssemblerState {
  groups: AssemblyGroup[];
}
export type AssemblerNode = Node<{ title: string; assembler: AssemblerState }, "assembler">;
export const emptyAssemblyGroup = (): AssemblyGroup => ({
  host: null,
  machines: Array(ASSEMBLER_SLOTS).fill(null),
  patterns: Array(PATTERNS_PER_INTERFACE).fill(null),
});

export const assemblyLanes = (group?: AssemblyGroup) =>
  group?.host ? group.machines.filter(Boolean).length : 0;

function validAmount(item: ResourceAmount) {
  return (
    item?.kind === "item" &&
    typeof item.id === "string" &&
    Number.isSafeInteger(item.amount) &&
    item.amount >= 1 &&
    item.amount <= 64
  );
}

export function supportedPattern(recipe: Recipe) {
  return (
    !!recipe &&
    typeof recipe.id === "string" &&
    isWorkbench(recipe) &&
    Array.isArray(recipe.inputs) &&
    recipe.inputs.length <= 9 &&
    recipe.inputs.every(
      (item) =>
        validAmount(item) &&
        (item.alternatives === undefined ||
          (Array.isArray(item.alternatives) &&
            item.alternatives.every(
              (option) => option?.kind === "item" && typeof option.id === "string",
            ))),
    ) &&
    Array.isArray(recipe.outputs) &&
    recipe.outputs.length === 1 &&
    validAmount(recipe.outputs[0]) &&
    (recipe.outputs[0].chance === undefined || recipe.outputs[0].chance === 1)
  );
}

export function validAssembler(value: unknown): value is AssemblerState {
  const state = value as AssemblerState | undefined;
  const gear = (item: Stack | null, id: string) =>
    item === null ||
    (item?.count === 1 && item.resource?.kind === "item" && item.resource.id === id);
  return (
    !!state &&
    Array.isArray(state.groups) &&
    state.groups.length > 0 &&
    state.groups.length <= MAX_INTERFACE_GROUPS &&
    state.groups.every(
      (group) =>
        group &&
        gear(group.host, ME_INTERFACE_ID) &&
        Array.isArray(group.machines) &&
        group.machines.length === ASSEMBLER_SLOTS &&
        group.machines.every((item) => gear(item, ASSEMBLER_ID)) &&
        Array.isArray(group.patterns) &&
        group.patterns.length === PATTERNS_PER_INTERFACE &&
        group.patterns.every((recipe) => recipe === null || supportedPattern(recipe)) &&
        (group.host !== null || group.patterns.every((recipe) => recipe === null)),
    )
  );
}

export interface AssemblyOrder {
  id: string;
  target: string;
  group: number;
  remaining: number;
  total: number;
  elapsed: number;
  results: Stack[];
  catalysts: Stack[];
  pending: Stack[];
  graph?: { steps: AssemblyStep[]; delivery: Stack[]; streamsFinal?: boolean };
}

export interface AssemblyStep {
  target: string;
  group: number;
  total: number;
  remaining: number;
  elapsed: number;
  output: Stack;
  serial: boolean;
  dependsOn: number[];
  inputs: Array<Stack & { producer?: number }>;
  produced: Stack[];
  machine?: MachineWork;
  feed?: {
    lines: Array<{ perBatch: number; lots: AssemblyLot[] }>;
    batchOutputs: number;
    running: number;
    round?: ElectricRound;
  };
}

export interface AssemblyLot extends Stack {
  producer?: number;
  outputIndex?: number;
  offset?: number;
}

export function readyAssemblyBatches(steps: AssemblyStep[], step: AssemblyStep) {
  if (!step.feed)
    return step.dependsOn.some((index) => steps[index].remaining) ? 0 : step.remaining;
  let ready = step.total;
  for (const { perBatch, lots } of step.feed.lines) {
    let available = 0;
    for (const lot of lots) {
      if (lot.producer === undefined) {
        available += lot.count;
        continue;
      }
      const producer = steps[lot.producer];
      const index = lot.outputIndex!;
      const count = producer.produced[index].count;
      const made =
        index < producer.feed!.batchOutputs
          ? (count / producer.total) * (producer.total - producer.remaining)
          : producer.remaining === 0
            ? count
            : 0;
      available += Math.min(lot.count, Math.max(0, made - lot.offset!));
    }
    if (perBatch) ready = Math.min(ready, Math.floor(available / perBatch));
    else if (available < lots.reduce((sum, lot) => sum + lot.count, 0)) return 0;
  }
  return Math.max(0, ready - (step.total - step.remaining));
}

export function orderUses(order: AssemblyOrder, target: string, group?: number) {
  const matches = (step: { target: string; group: number }) =>
    step.target === target && (group === undefined || step.group === group);
  return order.graph ? order.graph.steps.some(matches) : matches(order);
}

function validProgress(value: AssemblyOrder | AssemblyStep) {
  return (
    value &&
    typeof value.target === "string" &&
    Number.isInteger(value.group) &&
    value.group >= 0 &&
    value.group < MAX_INTERFACE_GROUPS &&
    Number.isInteger(value.total) &&
    value.total > 0 &&
    value.total <= MAX_ORDER_QUANTITY &&
    Number.isInteger(value.remaining) &&
    value.remaining >= 0 &&
    value.remaining <= value.total &&
    Number.isFinite(value.elapsed) &&
    value.elapsed >= 0 &&
    value.elapsed <
      ("feed" in value && value.feed?.round
        ? value.feed.round.durationTicks / 20
        : "machine" in value && value.machine
          ? value.machine.seconds
          : ASSEMBLY_SECONDS)
  );
}

export function validOrders(orders: unknown, validStack: (value: Stack) => boolean) {
  if (!Array.isArray(orders) || orders.length > MAX_ORDERS) return false;
  return (
    orders.every((value: AssemblyOrder) => {
      const stacks = (list: Stack[], max: number) =>
        Array.isArray(list) && list.length <= max && list.every(validStack);
      return (
        value &&
        typeof value.id === "string" &&
        validProgress(value) &&
        stacks(value.results, 10) &&
        value.results.length > 0 &&
        stacks(value.catalysts, 9) &&
        stacks(value.pending, value.graph ? MAX_ASSEMBLY_STEPS * 19 : 19) &&
        (value.graph === undefined ||
          (!!value.graph &&
            (value.graph.streamsFinal === undefined ||
              typeof value.graph.streamsFinal === "boolean") &&
            stacks(value.graph.delivery, MAX_ASSEMBLY_STEPS * 42) &&
            Array.isArray(value.graph.steps) &&
            value.graph.steps.length > 0 &&
            value.graph.steps.length <= MAX_ASSEMBLY_STEPS &&
            value.graph.steps.every(
              (step, index) =>
                validProgress(step) &&
                validStack(step.output) &&
                typeof step.serial === "boolean" &&
                (step.machine === undefined ||
                  (!!step.machine &&
                    !!step.feed &&
                    step.group === 0 &&
                    typeof step.machine.recipeId === "string" &&
                    Number.isFinite(step.machine.seconds) &&
                    step.machine.seconds >= 0.05 &&
                    Number.isFinite(step.machine.eut) &&
                    step.machine.eut >= 0 &&
                    (step.machine.requiredHeat === undefined ||
                      (Number.isSafeInteger(step.machine.requiredHeat) &&
                        step.machine.requiredHeat > 0)) &&
                    typeof step.machine.fuel === "boolean" &&
                    (!step.machine.fuel || step.machine.eut === 0))) &&
                Array.isArray(step.dependsOn) &&
                step.dependsOn.length <= index &&
                stacks(step.inputs, 4096) &&
                step.inputs.every(
                  (item) => item.producer === undefined || step.dependsOn.includes(item.producer),
                ) &&
                stacks(step.produced, step.machine ? 42 : 19) &&
                step.produced.length > 0 &&
                step.dependsOn.every(
                  (dependency) =>
                    Number.isInteger(dependency) &&
                    dependency >= 0 &&
                    dependency < index &&
                    (step.feed !== undefined ||
                      (step.remaining === step.total && step.elapsed === 0) ||
                      value.graph!.steps[dependency]?.remaining === 0),
                ),
            ) &&
            value.graph.steps.every((step) => {
              const feed = step.feed;
              if (feed === undefined) return true;
              return (
                !!feed &&
                Number.isInteger(feed.running) &&
                feed.running >= 0 &&
                feed.running <=
                  Math.min(step.remaining, step.serial ? 1 : step.machine ? Number.MAX_SAFE_INTEGER : ASSEMBLER_SLOTS) &&
                (feed.running > 0 || step.elapsed === 0) &&
                (feed.round === undefined ||
                  (!!step.machine &&
                    step.machine.eut > 0 &&
                    feed.running > 0 &&
                    validElectricRound(feed.round))) &&
                Number.isInteger(feed.batchOutputs) &&
                feed.batchOutputs > 0 &&
                feed.batchOutputs <= step.produced.length &&
                step.produced
                  .slice(0, feed.batchOutputs)
                  .every((item) => item.count % step.total === 0) &&
                Array.isArray(feed.lines) &&
                feed.lines.length <= (step.machine ? 32 : 9) &&
                feed.lines.every(
                  ({ perBatch, lots }) =>
                    Number.isSafeInteger(perBatch) &&
                    perBatch >= 0 &&
                    stacks(lots, 4096) &&
                    lots.length > 0 &&
                    (!perBatch ||
                      lots.reduce((sum, lot) => sum + lot.count, 0) === perBatch * step.total) &&
                    lots.every((lot) => {
                      if (lot.producer === undefined) return true;
                      if (!step.dependsOn.includes(lot.producer)) return false;
                      const source = value.graph!.steps[lot.producer];
                      const output = source?.produced[lot.outputIndex!];
                      return (
                        !!source?.feed &&
                        !!output &&
                        Number.isInteger(lot.outputIndex) &&
                        Number.isSafeInteger(lot.offset) &&
                        lot.offset! >= 0 &&
                        lot.offset! + lot.count <= output.count
                      );
                    }),
                )
              );
            })))
      );
    }) && new Set(orders.map((order: AssemblyOrder) => order.id)).size === orders.length
  );
}
