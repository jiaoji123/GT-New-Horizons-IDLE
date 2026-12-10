import { isCraftingStationWire, isPatternChestWire, readPort, type Wire } from "../wires/model";
import { isCropFieldWire } from "../agriculture/breeding/crop-manager";
import { isSmelteryDrain } from "../smeltery/ports";
import type { BoardNode } from "./node-types";

export const WIRE_CATEGORIES = [
  ["item", "物品"], ["fluid", "流体"], ["power", "电力"],
  ["crafting", "合成站"], ["pattern", "模具箱子"], ["crop", "作物管理器"], ["ae", "AE 网络"],
] as const;
export type WireCategory = (typeof WIRE_CATEGORIES)[number][0];
export type SavedWireCategory = Exclude<WireCategory, "crafting">;
export const validHiddenWireKinds = (value: unknown): value is SavedWireCategory[] =>
  Array.isArray(value) && new Set(value).size === value.length &&
  value.every((kind) => kind !== "crafting" && WIRE_CATEGORIES.some(([entry]) => entry === kind));

export function wireDisplayCategory(wire: Wire, getNode: (id: string) => BoardNode | undefined): WireCategory | undefined {
  if (isCraftingStationWire(wire)) return "crafting";
  if (isPatternChestWire(wire)) return "pattern";
  if (isCropFieldWire(wire)) return "crop";
  if (isSmelteryDrain(wire.sourceHandle)) return "fluid";
  const kind = readPort(getNode(wire.source), wire.sourceHandle)?.resource.kind ??
    readPort(getNode(wire.target), wire.targetHandle)?.resource.kind;
  if (kind === "item" || kind === "fluid" || kind === "power") return kind;
}
