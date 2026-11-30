import type { IndexedResource } from "../../src/items/types";
import type { Recipe, ResourceAmount } from "../../src/recipes/types";
import registry from "./tinkers-drying-rack.json";

export const DRYING_RACK_ITEM = "tconstruct:armor.dryingrack";
export const DRYING_RACK_MAP = "晾干架";
type DryingStack = { id: string; meta: number; amount: number; nbt?: string };

export function buildDryingRackRecipes(resources: readonly IndexedResource[]): Recipe[] {
  const items = new Map(resources.filter((resource) => resource.kind === "item")
    .map((resource) => [resource.id.toLowerCase(), resource]));
  const item = (stack: DryingStack): ResourceAmount => {
    const id = stack.id.toLowerCase() + (stack.meta ? "@" + stack.meta : "");
    const resource = items.get(id);
    return { ...resource, kind: "item", id: resource?.id ?? id, recipeCount: resource?.recipeCount ?? 0,
      amount: stack.amount, ...(stack.nbt ? { nbt: stack.nbt } : {}) };
  };
  return registry.recipes.map((row) => {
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
