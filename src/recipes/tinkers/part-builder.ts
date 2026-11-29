import type { Inventory, Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import { insertStack } from "../crafting/craft";
import { isPartBuilder } from "./tinkers-stations";
import data from "./part-recipes.json";

type PartRule = {
  pattern: string;
  cost: number;
  materials: readonly { ids: readonly string[]; units: number }[];
  output: IndexedResource;
  remainder?: IndexedResource;
};

export const partRules: readonly PartRule[] = data.recipes.map(({ materialGroup, ...rule }) => ({
  ...rule, materials: data.materials[materialGroup],
}));
const byPattern = new Map<string, PartRule[]>();
const materialIds = new Set<string>();
for (const rule of partRules) {
  const group = byPattern.get(rule.pattern);
  if (group) group.push(rule);
  else byPattern.set(rule.pattern, [rule]);
  for (const material of rule.materials)
    for (const id of material.ids) materialIds.add(id);
}

export const isPartPattern = (id: string) => byPattern.has(id);
export const isPartMaterial = (id: string) => materialIds.has(id);

export function partPreview(pattern?: Stack | null, material?: Stack | null) {
  if (!pattern || !material || pattern.resource.kind !== "item" || material.resource.kind !== "item") return;
  for (const rule of byPattern.get(pattern.resource.id) ?? []) {
    const source = rule.materials.find(({ ids }) => ids.includes(material.resource.id));
    if (!source) continue;
    const count = Math.ceil(rule.cost / source.units);
    if (material.count < count) return;
    const remainder = count * source.units > rule.cost ? rule.remainder : undefined;
    return { output: rule.output, count, remainder };
  }
}

export function takePart(bag: Inventory, station: string | undefined, patternSource: number | Stack, materialSlot: number) {
  const validSlot = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < bag.slots.length;
  if (!isPartBuilder(station) || bag.held || !validSlot(materialSlot)) return;
  if (typeof patternSource === "number" && (!validSlot(patternSource) || patternSource === materialSlot)) return;
  const material = bag.slots[materialSlot];
  const pattern = typeof patternSource === "number" ? bag.slots[patternSource] : patternSource;
  const result = partPreview(pattern, material);
  if (!result || !material) return;
  const slots = bag.slots.slice();
  slots[materialSlot] = material.count === result.count ? null : { ...material, count: material.count - result.count };
  const next: Inventory = { ...bag, slots, held: { resource: result.output, count: 1 } };
  if (result.remainder && !insertStack(next, { ...result.remainder, amount: 1 })) return;
  return next;
}
