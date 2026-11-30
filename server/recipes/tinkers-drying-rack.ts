import type { IndexedResource } from "../../src/items/types";
import type { Recipe, ResourceAmount } from "../../src/recipes/types";
import { DRYING_RACK_MAP, dryingItemId, dryingRecipes, type DryingStack } from "../../src/factory/machines/drying-rack/drying-rack";

export function buildDryingRackRecipes(resources: readonly IndexedResource[]): Recipe[] {
  const items = new Map(resources.filter((resource) => resource.kind === "item")
    .map((resource) => [resource.id.toLowerCase(), resource]));
  const item = (stack: DryingStack): ResourceAmount => {
    const id = dryingItemId(stack);
    const resource = items.get(id);
    return { ...resource, kind: "item", id: resource?.id ?? id, recipeCount: resource?.recipeCount ?? 0,
      amount: stack.amount, ...(stack.nbt ? { nbt: stack.nbt } : {}) };
  };
  return dryingRecipes.map((row) => {
    const input = item(row.input);
    const output = item(row.output);
    return {
      id: "fzgtnh:drying-rack:" + input.id,
      name: output.translatedName ?? output.displayName ?? output.id,
      machineType: DRYING_RACK_MAP,
      source: { recipeMap: DRYING_RACK_MAP },
      durationTicks: row.durationTicks,
      eut: 0,
      inputs: [input],
      outputs: [output],
    };
  });
}
