import { TINKERS_ASSEMBLY, TINKERS_PARTS, TINKERS_STENCIL } from "../../src/recipes/tinkers/tinkers-stations";
import type { Recipe, ResourceAmount } from "../../src/recipes/types";
import type { IndexedResource } from "../../src/items/types";

const tc = (id: string) => `tconstruct:${id}`;
const mc = (id: string) => `minecraft:${id}`;
const pattern = (meta: number) => tc(`woodpattern@${meta}`);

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
    name: item(output).displayName ?? output,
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
  const stencils = [1, 2, 3, 4, 5, 6, 9, 10, 12, 15, 16, 23, 24, 25].map(pattern)
    .concat([tc("pattern@1"), tc("pattern@2"), tc("pattern@3")]);
  const recipes = stencils.map((id) =>
    create(TINKERS_STENCIL, [station(10, [11, 12, 13]), item(tc("blankpattern"))], id));
  const planks = {
    ...item(mc("planks")),
    alternatives: resources.filter((r) => r.kind === "item" && r.id.startsWith("minecraft:planks@"))
      .map((r) => ({ ...r, amount: 1 })),
  };
  // The RC-2 pattern table measures material in half-units. The last column returns the unused half.
  const parts = [
    [2, "pickaxehead@3", item(mc("flint"))],
    [3, "shovelhead@3", item(mc("flint"))],
    [4, "hatchethead@3", item(mc("flint"))],
    [5, "swordblade@3", item(mc("flint"))],
    [6, "wideguard@5", item(mc("bone")), mc("dye@15")],
    [9, "binding", planks, mc("stick")],
    [12, "knifeblade@3", item(mc("flint")), tc("toolshard@3")],
    [25, "arrowhead@3", item(mc("flint"))],
    [1, "toolrod@5", item(mc("bone")), mc("dye@15")],
    [23, "bowstring", item(mc("string"), 3)],
    [24, "fletching", item(mc("feather"))],
  ] as const;
  for (const [meta, output, material, remainder] of parts) {
    recipes.push(create(TINKERS_PARTS, [station(1, [2, 3, 4]),
      { ...item(pattern(meta)), consumed: false }, material], tc(output), remainder));
  }
  recipes.push(create(TINKERS_PARTS, [station(1, [2, 3, 4]),
    { ...item(tc("pattern@3")), consumed: false }, { ...planks, amount: 2 }], tc("bowlimbpart"), mc("stick")));
  const tools = [
    ["pickaxe", ["pickaxehead@3", "binding"]],
    ["shovel", ["shovelhead@3"]],
    ["hatchet", ["hatchethead@3"]],
    ["broadsword", ["swordblade@3", "wideguard@5"]],
    ["throwingknife", ["knifeblade@3"]],
  ] as const;
  for (const [output, components] of tools) {
    recipes.push(create(TINKERS_ASSEMBLY,
      [station(0), ...components.map((id) => item(tc(id))), item(mc("stick"))], tc(output)));
  }
  recipes.push(
    create(TINKERS_ASSEMBLY, [station(0), item(tc("bowlimbpart"), 2), item(tc("bowstring"))], tc("shortbow")),
    create(TINKERS_ASSEMBLY, [station(0), item(tc("arrowhead@3")), item(tc("toolrod@5")), item(tc("fletching"))], tc("arrowammo")),
  );
  return recipes;
}
