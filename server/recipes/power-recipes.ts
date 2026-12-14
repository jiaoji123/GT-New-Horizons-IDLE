import { matchesPinyinSearch } from "../../src/localization/pinyin-search";
import { chineseResourceName } from "../../src/localization/resource-names";
/**
 * The "Generators" tab's synthetic recipes: one card per power source from the original project's registry, at its
 * default settings. Flows carry the resource the dataset knows (steam, helium plasma, ...) so a stencil condition or a
 * text search finds the machine that takes or makes it, exactly like the original browser's power search.
 */
import flows from "../../src/factory/power/power-flows.json";
import variants from "../../src/factory/power/power-variants.json";
import { NON_RECIPE_SOURCES, ROCKET_GENERATOR_VARIANTS } from "../../src/factory/power/non-recipe-sources";
import type { Clause, Recipe, ResourceAmount } from "../../src/recipes/types";
import type { IndexedResource } from "../../src/items/types";
import { TIERS } from "../../src/recipes/types";

interface Flow {
  name: string;
  perSecond: number;
  unit: string;
  resource: { kind: string; id: string; displayName: string } | null;
}
interface SourceFlow {
  id: string;
  name: string;
  group: string;
  tier: string | null;
  euPerTick: number;
  inputs: Flow[];
  outputs: Flow[];
}

const TIER_INDEX = (tier: string | null | undefined) => (tier ? TIERS.indexOf(tier) : -1);

function flowResource(flow: Flow, catalog: Map<string, IndexedResource>): ResourceAmount {
  const known = flow.resource ? catalog.get(`${flow.resource.kind}:${flow.resource.id}`) : undefined;
  return {
    kind: flow.resource?.kind ?? "fluid",
    id: flow.resource?.id ?? flow.name,
    displayName: known?.displayName ?? flow.name,
    translatedName: known?.translatedName,
    iconPath: known?.iconPath,
    dominantColor: known?.dominantColor,
    recipeCount: known?.recipeCount ?? 0,
    amount: flow.perSecond,
  };
}

export function buildPowerRecipes(resources: IndexedResource[], map: string): Recipe[] {
  const catalog = new Map(resources.map((resource) => [`${resource.kind}:${resource.id}`, resource]));
  return (flows as unknown as SourceFlow[]).map((source) => {
    const definition = NON_RECIPE_SOURCES.find((entry) => entry.id === source.id);
    const tiered = (
      variants as Record<
        string,
        Array<{
          tier: string;
          label: string;
          euPerTick: number;
          inputs: Flow[];
          outputs: Flow[];
        }>
      >
    )[source.id];
    const itemMatch = /^(.*@)(\d+)$/.exec(definition?.itemId ?? "");
    const noun = (catalog.get(`item:${definition?.itemId}`)?.displayName ?? source.name).replace(
      /^(?:Basic|Advanced|Turbo|Ultimate|Elite|Epic|Vulcan|Novice|Adept|Master|Grandmaster)\s+/i,
      "",
    );
    return {
      id: `power:${source.id}`,
      name: source.name,
      machineType: map,
      minimumTier: source.tier ?? "NONE",
      durationTicks: 20,
      eut: source.euPerTick,
      inputs: source.inputs.map((flow) => flowResource(flow, catalog)),
      outputs: source.outputs.map((flow) => flowResource(flow, catalog)),
      source: { recipeMap: map },
      metadata: {
        powerSourceId: source.id,
        itemId: definition?.itemId,
        powerVariants: tiered?.map((variant, index) => {
          const base = catalog.get(`item:${definition?.itemId}`);
          let label = base?.translatedName || base?.displayName || `${source.name} ${variant.tier}`,
            itemId = definition?.itemId;
          if (source.id === "rocket-fuel-generator") {
            itemId = ROCKET_GENERATOR_VARIANTS.find((entry) => entry.tier === variant.tier)?.itemId;
            const resource = catalog.get(`item:${itemId}`);
            label = resource?.translatedName || resource?.displayName || `${source.name} ${variant.tier}`;
          } else if (itemMatch && index > 0) {
            const candidate = catalog.get(
              `item:${itemMatch[1]}${Number(itemMatch[2]) + index}`,
            );
            if (candidate && (candidate.displayName ?? "").includes(noun)) {
              label = candidate.translatedName || candidate.displayName || label;
              itemId = candidate.id;
            }
          }
          return {
            tier: variant.tier,
            label,
            itemId,
            euPerTick: variant.euPerTick,
            inputs: variant.inputs.map((flow) => flowResource(flow, catalog)),
            outputs: variant.outputs.map((flow) => flowResource(flow, catalog)),
          };
        }),
      },
      machineHandlers: [
        {
          id: source.id,
          minimumTier: source.tier ?? "NONE",
          durationTicks: 20,
          eut: source.euPerTick,
        },
      ],
    } as Recipe;
  });
}

function flowMatches(resource: ResourceAmount, clause: Clause): boolean {
  if (resource.kind === clause.kind && resource.id === clause.id) return true;
  if (clause.alternatives?.some((face) => flowMatches(resource, { ...face, role: clause.role }))) return true;
  const label = `${resource.displayName ?? ""} ${resource.translatedName ?? ""}`.toLocaleLowerCase();
  return [clause.displayName, clause.translatedName, clause.id]
    .filter((value): value is string => !!value)
    .some((value) => label.includes(value.toLocaleLowerCase()));
}

function sideMatches(items: ResourceAmount[], clauses: Clause[], op: string): boolean {
  if (!clauses.length) return true;
  const hit = (resource: ResourceAmount) => clauses.some((clause) => flowMatches(resource, clause));
  if (op === "any") return clauses.some((clause) => items.some((resource) => flowMatches(resource, clause)));
  if (op === "only") return items.every(hit);
  return clauses.every((clause) => items.some((resource) => flowMatches(resource, clause)));
}

export function powerRecipeMatches(
  recipe: Recipe,
  clauses: Clause[],
  takesOp: string,
  makesOp: string,
  text: string,
  maxTier: number,
): boolean {
  if (maxTier >= 0 && TIER_INDEX(recipe.minimumTier) > maxTier) return false;
  if (text) {
    const haystack = [
      recipe.name,
      recipe.minimumTier ?? "",
      ...[...recipe.inputs, ...recipe.outputs].flatMap((resource) => [
        resource.displayName ?? resource.id, resource.translatedName ?? chineseResourceName(resource) ?? "",
      ]),
    ]
      .join(" ")
      .toLocaleLowerCase();
    if (!matchesPinyinSearch(haystack, text)) return false;
  }
  const takes = clauses.filter((clause) => clause.role === "takes"),
    makes = clauses.filter((clause) => clause.role === "makes");
  const inputs = recipe.inputs.filter((resource) => resource.consumed !== false);
  const machineId = recipe.metadata?.itemId;
  if (takesOp !== "only" && typeof machineId === "string") {
    inputs.push({ kind: "item", id: machineId, recipeCount: 0, amount: 1 });
  }
  return sideMatches(inputs, takes, takesOp) && sideMatches(recipe.outputs, makes, makesOp);
}
