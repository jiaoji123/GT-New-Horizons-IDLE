import { useSyncExternalStore } from "react";
import { VOLTAGES, TIER_NAMES } from "../energy/model";
import { formatCompact } from "../../original/format-compact";
import { formatRecipeLitres } from "../../items/fluid-amount";

export const RATE_UNITS = [
  { label: "/t", factor: 1 / 20, title: "每刻" },
  { label: "/s", factor: 1, title: "每秒" },
  { label: "/m", factor: 60, title: "每分钟" },
  { label: "/h", factor: 3600, title: "每小时" },
] as const;
export const POWER_UNITS = [
  { label: "EU/t", title: "每刻电量" },
  { label: "A", title: "按设备自身电压显示等效电流" },
] as const;
export const WIRE_CATEGORIES = [["item", "物品"], ["fluid", "流体"], ["power", "电力"]] as const;
type WireCategory = (typeof WIRE_CATEGORIES)[number][0];
let settings = { showCounts: true, rateUnit: 1, powerUnit: 0, hiddenWires: [] as WireCategory[] };
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function useBoardDisplay() {
  return useSyncExternalStore(subscribe, () => settings);
}
export function setBoardDisplay(patch: Partial<typeof settings>) {
  settings = { ...settings, ...patch };
  for (const listener of listeners) listener();
}
export function displayRate(perSecond: number, unit: number, fluid = false) {
  const choice = RATE_UNITS[unit];
  const rate = perSecond * choice.factor;
  return { text: fluid && rate >= 1 ? formatRecipeLitres(rate) : formatCompact(rate), unit: `${fluid ? "L" : ""}${choice.label}` };
}
export function displayPower(eut: number, unit: number, tier?: number) {
  const voltage = tier === undefined ? undefined : VOLTAGES[tier];
  if (!unit || !voltage || tier === undefined) return { text: formatCompact(eut), unit: "EU/t" };
  return { text: formatCompact(eut / voltage), unit: `A ${TIER_NAMES[tier]}` };
}
export function powerText(eut: number, unit: number, tier?: number) {
  const value = displayPower(eut, unit, tier);
  return `${value.text} ${value.unit}`;
}
