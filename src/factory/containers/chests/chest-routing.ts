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

export function chestOutputSlots(slots: (Stack | null)[], lastOutput?: string) {
  const available = new Map<string, number>();
  slots.forEach((stack, index) => {
    if (stack?.count && !batteryCharge(stack) && !available.has(stack.resource.id))
      available.set(stack.resource.id, index);
  });
  const order = [...available.keys()];
  const start = order.indexOf(lastOutput ?? "") + 1;
  return [...order.slice(start), ...order.slice(0, start)].map((id) => available.get(id)!);
}

export function takeChestOutput(slots: (Stack | null)[], index: number, count: number) {
  const next = slots.slice();
  const stack = slots[index]!;
  next[index] = stack.count > count ? { ...stack, count: stack.count - count } : null;
  return next;
}
