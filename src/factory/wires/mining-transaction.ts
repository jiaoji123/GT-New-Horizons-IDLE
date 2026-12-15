import { DIMENSIONS, dimensionOf, origin, type DimensionTerrain, type Expedition } from "../../exploration/world/world";
import type { BoardNode } from "../board/node-types";

const EMPTY_GEAR: Expedition["gear"] = {};
function miningTerrain(terrain: DimensionTerrain): DimensionTerrain {
  const { seed, miningId, worldgenVersion, resourceMultipliers, chunks, machineMined } = terrain;
  return { seed, miningId, worldgenVersion, resourceMultipliers, chunks, machineMined, position: origin };
}

/** Only the terrain generation inputs and stock ledger travel to the worker;
 * character, revealed-map controls, equipment, structures and backpack stay local. */
export function miningSnapshot(world?: Expedition): Expedition | undefined {
  if (!world) return;
  const inactiveDimensions: Expedition["inactiveDimensions"] = {};
  for (const dimension of DIMENSIONS) {
    const terrain = world.inactiveDimensions?.[dimension];
    if (terrain) inactiveDimensions[dimension] = miningTerrain(terrain);
  }
  return { ...miningTerrain(world), dimension: dimensionOf(world), inactiveDimensions, gear: EMPTY_GEAR };
}
function sameTerrain(a?: DimensionTerrain, b?: DimensionTerrain) {
  return a === b || !!a && !!b && a.seed === b.seed && a.miningId === b.miningId &&
    a.worldgenVersion === b.worldgenVersion && a.resourceMultipliers === b.resourceMultipliers &&
    a.chunks === b.chunks && a.machineMined === b.machineMined;
}
export function sameMiningSnapshot(a?: Expedition, b?: Expedition) {
  return a === b || !!a && !!b && dimensionOf(a) === dimensionOf(b) && sameTerrain(a, b) &&
    DIMENSIONS.every((d) => sameTerrain(a.inactiveDimensions?.[d], b.inactiveDimensions?.[d]));
}

/** Merge only the machine mining ledger, not the worker's reduced terrain object. */
export function mergeMiningLedger(world: Expedition, result: Expedition): Expedition {
  let next = world;
  if (world.machineMined !== result.machineMined)
    next = { ...next, machineMined: result.machineMined };
  for (const dimension of DIMENSIONS) {
    const terrain = world.inactiveDimensions?.[dimension], updated = result.inactiveDimensions?.[dimension];
    if (terrain && updated && terrain.machineMined !== updated.machineMined)
      next = { ...next, inactiveDimensions: { ...next.inactiveDimensions,
        [dimension]: { ...terrain, machineMined: updated.machineMined } } };
  }
  return next;
}

// Fair, non-blocking gate: one shared-stock or factory-link proposal at a time across both clocks.
// The player can still mine/reset/switch dimension; the stock snapshot check
// rejects any proposal based on a changed ledger before it can be committed.
let owner: object | undefined;
const waiting = new Set<object>();
export function acquireMiningTransaction(token: object) {
  if (owner === token) return true;
  waiting.add(token);
  if (owner || waiting.values().next().value !== token) return false;
  waiting.delete(token);
  owner = token;
  return true;
}
export function releaseMiningTransaction(token: object) {
  waiting.delete(token);
  if (owner === token) owner = undefined;
}

export function hasBoundMining(nodes: readonly BoardNode[]) {
  return nodes.some((node) => node.type === "vein" && !!node.data.vein.binding ||
    node.type === "oil" && !!node.data.oil.field && !node.data.oil.field.detached);
}
