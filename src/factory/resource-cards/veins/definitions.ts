import catalog from "./catalog.json";
export interface VeinDefinition {
  id: string;
  label: string;
  total: number;
  coverId: string;
  ores: { id: string; name: string; weight: number; tier?: number }[];
}
export const VEIN_DEFINITIONS: readonly VeinDefinition[] = catalog.definitions;
export const UNAVAILABLE_VEINS = catalog.unavailable;
const byId = new Map(VEIN_DEFINITIONS.map((v) => [v.id, v]));
export const IRON_VEIN = byId.get("magnetite")!;
export function veinDefinition(id: string): VeinDefinition {
  const definition = byId.get(id);
  if (!definition) throw new Error("未知矿脉类型");
  return definition;
}
export const hasVeinDefinition = (id: string) => byId.has(id);
export function initialAmounts(definition: VeinDefinition = IRON_VEIN): Record<string, number> {
  const sum = definition.ores.reduce((n, ore) => n + ore.weight, 0);
  const entries = definition.ores.map((ore, index) => ({
    id: ore.id,
    index,
    exact: (definition.total * ore.weight) / sum,
  }));
  const counts = Object.fromEntries(entries.map((ore) => [ore.id, Math.floor(ore.exact)]));
  let rest = definition.total - Object.values(counts).reduce((a, b) => a + b, 0);
  for (const ore of [...entries].sort(
    (a, b) => (b.exact % 1) - (a.exact % 1) || a.index - b.index,
  )) {
    if (!rest) break;
    counts[ore.id]++;
    rest--;
  }
  return counts;
}
