import { createHash } from "node:crypto";
import { BLAST_FURNACE_MAP } from "../../src/factory/machines/furnace/furnace-fuels";
import type { Recipe, ResourceAmount } from "../../src/recipes/types";
import type { IndexedResource } from "../../src/items/types";
import selection from "./etf-blast-furnace-selection.json";

export function buildEtfBlastFurnaceRecipes(resources: readonly IndexedResource[]): Recipe[] {
  const items = new Map(resources.filter((item) => item.kind === "item").map((item) => [item.id.toLowerCase(), item]));
  const resource = (id: string, amount: number): ResourceAmount => {
    const item = items.get(id.toLowerCase()) ?? (id.endsWith("@32767") ? items.get(id.slice(0, -6).toLowerCase()) : undefined);
    return { ...item, id, kind: "item", recipeCount: item?.recipeCount ?? 0, amount };
  };
  return selection.map((entry) => {
    const [baseRecipe, input, amount, product, outputAmount, ticks] =
      entry as [string, string, number, string, number, number];
    const suffix = createHash("sha256").update(baseRecipe + "|" + input).digest("hex").slice(0, 20);
    const output = resource(product, outputAmount);
    return {
      id: "fzgtnh:etf-blast-furnace:" + suffix,
      name: output.displayName ?? output.id,
      machineType: BLAST_FURNACE_MAP,
      source: { recipeMap: BLAST_FURNACE_MAP },
      durationTicks: Math.max(1, Math.floor(ticks / 2)),
      eut: 0,
      inputs: [resource(input, amount)],
      outputs: [output],
    };
  });
}
