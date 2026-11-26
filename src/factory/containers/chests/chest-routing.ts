import { batteryCharge } from "../../energy/battery-data";
import type { Stack } from "../../../inventory/model";

export type ChestRouting = {
  input: string[];
  output: string[];
  mode: "specified" | "round-robin" | "ordered";
  lastOutput?: string;
};

export const defaultChestRouting: ChestRouting = { input: [], output: [], mode: "round-robin" };

export function validChestRouting(value: unknown): value is ChestRouting {
  if (!value || typeof value !== "object") return false;
  const config = value as ChestRouting;
  const validList = (list: unknown) => Array.isArray(list) && list.length <= 128 &&
    list.every((id) => typeof id === "string" && id.length > 0 && id.length <= 512) &&
    new Set(list).size === list.length;
  return validList(config.input) && validList(config.output) &&
    ["specified", "round-robin", "ordered"].includes(config.mode) &&
    (config.lastOutput === undefined || (typeof config.lastOutput === "string" && config.lastOutput.length <= 512));
}

export function chestOutputSlots(slots: (Stack | null)[], config = defaultChestRouting) {
  const available = new Map<string, number>();
  slots.forEach((stack, index) => {
    if (stack?.count && !batteryCharge(stack) && !available.has(stack.resource.id))
      available.set(stack.resource.id, index);
  });
  const order = config.output.length ? config.output : [...available.keys()];
  if (config.mode === "specified") {
    const index = available.get(config.output[0]);
    return index === undefined ? [] : [index];
  }
  const start = config.mode === "round-robin" ? order.indexOf(config.lastOutput ?? "") + 1 : 0;
  const rotated = [...order.slice(start), ...order.slice(0, start)];
  const stocked = rotated.flatMap((id) => {
    const index = available.get(id);
    return index === undefined ? [] : [index];
  });
  return config.mode === "ordered" ? stocked.slice(0, 1) : stocked;
}

export function takeChestOutput(slots: (Stack | null)[], index: number, count: number) {
  const next = slots.slice();
  const stack = slots[index]!;
  next[index] = stack.count > count ? { ...stack, count: stack.count - count } : null;
  return next;
}
