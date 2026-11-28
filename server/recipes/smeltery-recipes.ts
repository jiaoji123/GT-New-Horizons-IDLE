import { createHash } from "node:crypto";
import type { IndexedResource } from "../../src/items/types";
import type { Recipe, ResourceAmount } from "../../src/recipes/types";
import { chineseResourceName } from "../../src/localization/resource-names";
import { tinkersPartName } from "../../src/recipes/tinkers/assembly";
import registry from "../../src/recipes/tinkers/smeltery-registry.json";

const smelteryIcons: Readonly<Record<string, string>> = {
  "匠魂熔炼": "tconstruct:smeltery",
  "匠魂合金": "tconstruct:smeltery",
  "匠魂浇铸台": "tconstruct:searedblock",
  "匠魂浇铸盆": "tconstruct:searedblock@2",
};
export const smelteryRecipeMachineId = (map: string) => smelteryIcons[map];

type RegisteredStack = { id: string; meta?: number; amount: number; nbt?: string };

export function buildSmelteryRecipes(resources: readonly IndexedResource[]): Recipe[] {
  const byId = new Map(resources.map((resource) => [resource.kind + ":" + resource.id.toLowerCase(), resource]));
  const variantsByItem = new Map<string, IndexedResource[]>();
  for (const resource of byId.values()) {
    if (resource.kind !== "item" || resource.id.endsWith("@32767")) continue;
    const key = resource.id.split("@")[0].toLowerCase();
    const variants = variantsByItem.get(key);
    if (variants) variants.push(resource);
    else variantsByItem.set(key, [resource]);
  }

  const stack = (kind: "item" | "fluid", source: RegisteredStack): ResourceAmount => {
    const base = source.id.toLowerCase();
    const wildcardMetadata = kind === "item" && source.meta === 32767;
    const id = kind === "item" && source.meta ? base + "@" + source.meta : base;
    const resource = byId.get(kind + ":" + id) ??
      (wildcardMetadata ? variantsByItem.get(base)?.[0] : undefined);
    const identity = { ...resource, kind, id, recipeCount: resource?.recipeCount ?? 0 };
    return {
      ...identity, amount: source.amount,
      translatedName: resource?.translatedName ?? chineseResourceName(identity) ?? tinkersPartName(identity),
      ...(source.nbt ? { nbt: source.nbt } : {}),
      ...(wildcardMetadata ? {
        wildcardMetadata,
        alternatives: (variantsByItem.get(base) ?? []).map((variant) => ({
          ...variant, amount: source.amount, ...(source.nbt ? { nbt: source.nbt } : {}),
        })),
      } : {}),
    };
  };

  const recipes = new Map<string, Recipe>();
  const add = (key: string, name: string, inputs: ResourceAmount[], output: ResourceAmount,
      metadata: Record<string, unknown>, durationTicks = 0) => {
    const digest = createHash("sha256").update(JSON.stringify([key, durationTicks, metadata]))
      .digest("hex").slice(0, 24);
    const id = "local-tinkers-smeltery:" + key + ":" + digest;
    recipes.set(id, {
      id, name: output.translatedName ?? output.displayName ?? output.id,
      machineType: name, source: { recipeMap: name },
      inputs, outputs: [output], durationTicks, eut: 0, metadata,
    });
  };
  for (const row of registry.melting) {
    add("melting", "匠魂熔炼", [stack("item", row.input)], stack("fluid", row.output),
      { smeltery: row });
  }
  for (const row of registry.alloys) {
    add("alloy", "匠魂合金", row.inputs.map((input) => stack("fluid", input)),
      stack("fluid", row.output), { smeltery: row });
  }
  for (const [key, label, rows] of [
    ["table", "匠魂浇铸台", registry.tableCasting],
    ["basin", "匠魂浇铸盆", registry.basinCasting],
  ] as const) {
    for (const row of rows) {
      const inputs = [stack("fluid", row.fluid)];
      if (row.cast) inputs.push({ ...stack("item", row.cast), consumed: row.consumeCast });
      add(key, label, inputs, stack("item", row.output), { smeltery: row }, row.coolTicks);
    }
  }
  return [...recipes.values()];
}
