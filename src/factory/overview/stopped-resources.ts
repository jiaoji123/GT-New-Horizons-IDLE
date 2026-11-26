import type { BoardNode } from "../board/node-types";
import { meterKey } from "./production-meter";
/** Build once per sampled board; resource rows never scan every machine. */
export function stoppedResources(nodes: readonly BoardNode[]) {
  const groups = new Map<string, { total: number; stopped: number }>();
  for (const node of nodes) {
    const keys = new Set(Object.keys(node.productionMeter?.counts ?? {}));
    let stopped = false;
    if (node.type === "machine") {
      stopped = !!(node.data.nonRecipePaused || node.data.powerShutdown || node.data.powerDevice?.enabled === false);
      const recipes = [node.data.machineRecipe?.recipe, ...(node.data.sharedRecipes?.extra.map(state => state.recipe) ?? []), ...(node.data.aePatterns?.mode === "ae" ? node.data.aePatterns.slots : [])];
      for (const recipe of recipes) if (recipe) {
        for (const item of recipe.inputs) if (item.consumed !== false) keys.add(meterKey("input", item.kind, item.id));
        for (const item of recipe.outputs) keys.add(meterKey("output", item.kind, item.id));
      }
    } else if (node.type === "plant") stopped = node.data.industrialFarm
      ? node.data.industrialFarm.mode !== "farm" : node.data.cropManager
      ? !node.data.cropManager.running : !node.data.plant.harvester || node.data.plant.harvester.enabled === false;
    else if (node.type === "vein") stopped = !node.data.vein.miner || node.data.vein.miner.enabled === false;
    else if (node.type === "oil") stopped = !node.data.oil.pump || node.data.oil.pump.enabled === false;
    else if (node.type === "water") stopped = !!node.data.water.paused;
    for (const key of keys) {
      const entry = groups.get(key) ?? { total: 0, stopped: 0 };
      entry.total++; if (stopped) entry.stopped++;
      groups.set(key, entry);
    }
  }
  return new Map([...groups].filter(([, group]) => group.stopped).map(([key, group]) => [key, group.stopped === group.total ? "已停机" : "部分停机"]));
}
