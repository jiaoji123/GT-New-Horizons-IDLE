export const resourceMultiplierFields = [
  ["combat", "怪物"],
  ["animals", "中立生物"],
  ["surface", "树木与花草"],
  ["blocks", "常见方块"],
  ["ore", "矿物"],
  ["structures", "结构"],
] as const;

export type ResourceCategoryMultiplier = typeof resourceMultiplierFields[number][0];
export type ResourceMultipliers = Record<ResourceCategoryMultiplier, number>;
export const maxResourceMultiplier = 10;

export function validResourceMultiplier(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= maxResourceMultiplier;
}

export function normalizeResourceMultipliers(values?: Partial<ResourceMultipliers>): ResourceMultipliers {
  const value = (key: ResourceCategoryMultiplier) => {
    const multiplier = values?.[key];
    return validResourceMultiplier(multiplier) ? multiplier : 1;
  };
  return { combat: value("combat"), animals: value("animals"), surface: value("surface"),
    blocks: value("blocks"), ore: value("ore"), structures: value("structures") };
}

export function scaledResourceCount(world: { resourceMultipliers?: ResourceMultipliers }, category: ResourceCategoryMultiplier, count: number) {
  const multiplier = world.resourceMultipliers?.[category];
  return Math.round(count * (validResourceMultiplier(multiplier) ? multiplier : 1));
}

export function structureInstanceCount(world: { resourceMultipliers?: ResourceMultipliers }, roll: number) {
  const value = world.resourceMultipliers?.structures;
  const multiplier = validResourceMultiplier(value) ? value : 1;
  return Math.floor(multiplier) + Number(roll < multiplier % 1);
}

export function structureInstanceKey(key: string, instance = 0) {
  return instance === 0 ? key : `${key}/${instance}`;
}
