import { partRules } from "../../src/recipes/tinkers/part-builder";
import { stencilPatterns, TINKERS_PARTS, TINKERS_STENCIL } from "../../src/recipes/tinkers/tinkers-stations";
import type { Recipe, ResourceAmount } from "../../src/recipes/types";
import type { IndexedResource } from "../../src/items/types";

const tc = (id: string) => `tconstruct:${id}`;

export function buildTinkersRecipes(resources: readonly IndexedResource[]): Recipe[] {
  const catalog = new Map(resources.filter((r) => r.kind === "item").map((r) => [r.id, r]));
  const item = (id: string, amount = 1): ResourceAmount => {
    const resource = catalog.get(id);
    if (!resource) throw new Error(`匠魂配方缺少物品：${id}`);
    return { ...resource, amount };
  };
  const station = (meta: number, alternatives: number[] = []): ResourceAmount => ({
    ...item(tc(meta ? `toolstationblock@${meta}` : "toolstationblock")),
    consumed: false,
    alternatives: alternatives.map((id) => item(tc(`toolstationblock@${id}`))),
  });
  const create = (machineType: string, inputs: ResourceAmount[], output: string, remainder?: string): Recipe => ({
    id: `local-tinkers:${output}`,
    name: item(output).translatedName ?? item(output).displayName ?? output,
    machineType,
    durationTicks: 0,
    eut: 0,
    inputs,
    outputs: [item(output)],
    source: { recipeMap: machineType },
    metadata: {
      localTinkers: true,
      ...(remainder ? { craftingRemainders: { perInput: [{ inputIndex: 2, remainder: item(remainder) }] } } : {}),
    },
  });
  const recipes = stencilPatterns.map(({ id }) =>
    create(TINKERS_STENCIL, [station(10, [11, 12, 13]), item(tc("blankpattern"))], id));
  for (const rule of partRules) {
    for (const [index, group] of rule.materials.entries()) {
      const amount = Math.ceil(rule.cost / group.units);
      const [first, ...alternatives] = group.ids.filter((id) => catalog.has(id));
      if (!first) continue;
      const recipe = create(TINKERS_PARTS, [
        station(1, [2, 3, 4]),
        { ...item(rule.pattern), consumed: false },
        { ...item(first, amount), alternatives: alternatives.map((id) => item(id, amount)) },
      ], rule.output.id, amount * group.units > rule.cost ? rule.remainder?.id : undefined);
      if (index) recipe.id += ":" + index;
      recipes.push(recipe);
    }
  }
  return recipes;
}
