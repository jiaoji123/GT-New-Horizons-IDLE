import type { IndexedResource } from "../../src/items/types";
import { STEAM_WATER_PUMP_ITEM, STEAM_WATER_PUMP_MAP, STEAM_SMOKER_MAP } from "../../src/factory/machines/steam-machines";
import type { Recipe, ResourceAmount } from "../../src/recipes/types";
import smoking from "./steam-smoking-selection.json";

export function steamRecipeMachineId(map: string) {
  if (map === STEAM_WATER_PUMP_MAP) return STEAM_WATER_PUMP_ITEM;
  if (map === STEAM_SMOKER_MAP) return "gregtech:gt.blockmachines@31087";
}

export function buildSteamRecipes(resources: readonly IndexedResource[]): Recipe[] {
  const byId = new Map(resources.map((item) => [item.kind + ":" + item.id, item]));
  const resource = (kind: string, id: string, amount: number): ResourceAmount => {
    const indexed = byId.get(kind + ":" + id) ?? byId.get(kind + ":" + id.replace(/@32767$/, ""));
    return { ...indexed, id, kind, recipeCount: indexed?.recipeCount ?? 0, amount };
  };
  const pump: Recipe = {
    id: "fzgtnh:steam-water-pump", name: "抽水", machineType: STEAM_WATER_PUMP_MAP,
    durationTicks: 20, eut: 0,
    inputs: [resource("fluid", "steam", 1500)], outputs: [resource("fluid", "water", 1500)],
  };
  return [pump, ...smoking.map(([input, output, count]): Recipe => {
    const product = resource("item", String(output), Number(count));
    return {
      id: "fzgtnh:steam-smoking:" + input, name: product.translatedName ?? product.displayName ?? product.id,
      machineType: STEAM_SMOKER_MAP, durationTicks: 64, eut: 4,
      inputs: [resource("item", String(input), 1)], outputs: [product],
    };
  })];
}
