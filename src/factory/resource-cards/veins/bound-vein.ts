import { terrainForMining, terrainSnapshot, dimensionOf } from "../../../exploration/world/world";
import { chunkVeinOres } from "../../../exploration/world/overworld-ores";
import { chunkKey, validChunk, type Chunk, type Expedition } from "../../../exploration/world/world";
import type { IndexedResource } from "../../../items/types";
import type { BoardSave } from "../../board/persistence";
import { advanceVeinMining, extractVein, type VeinState } from "./vein-core";
import { manualVeinTool } from "./manual-vein";
import { miningDevice } from "./mining-devices";
import { detachFluid, fluidDepositStock } from "../oil/bound-fluid";
import { advanceOil, collectOil, oilFluidId, OIL_PER_COLLECT, type OilState } from "../oil/oil-core";

type Deposit = Pick<ReturnType<typeof chunkVeinOres>[number], "key" | "amount" | "tier"> & { chunk: string };
type Ore = { id: string; name: string; weight: number; tier?: number };
export type VeinBinding = { worldId: string; center: Chunk; range: number; ores: Ore[] };
const topology = new WeakMap<VeinBinding, Map<string, Deposit[]>>();

function survey(world: Expedition, center: Chunk, range: number) {
  const deposits = new Map<string, Deposit[]>(), ores = new Map<string, Ore>();
  const half = (range - 1) / 2;
  for (let z = center.z - half; z <= center.z + half; z++) {
    for (let x = center.x - half; x <= center.x + half; x++) {
      const chunk = { x, z };
      if (!validChunk(chunk)) continue;
      for (const ore of chunkVeinOres(world, chunk)) {
        const entry = ores.get(ore.id) ?? { id: ore.id, name: ore.name, weight: 0, tier: ore.tier };
        entry.tier = Math.min(entry.tier ?? ore.tier, ore.tier);
        entry.weight += ore.amount;
        ores.set(ore.id, entry);
        const entries = deposits.get(ore.id) ?? [];
        if (!deposits.has(ore.id)) deposits.set(ore.id, entries);
        entries.push({ key: ore.key, amount: ore.amount, tier: ore.tier, chunk: chunkKey(chunk) });
      }
    }
  }
  return { ores: [...ores.values()], deposits };
}

function depositStock(world: Expedition, deposit: Deposit) {
  return Math.max(0, deposit.amount - (world.chunks[deposit.chunk]?.[deposit.key] ?? 0) -
    (world.machineMined?.[deposit.chunk]?.[deposit.key] ?? 0));
}

function sources(world: Expedition, binding: VeinBinding) {
  const cached = topology.get(binding);
  if (cached) return cached;
  const { deposits } = survey(world, binding.center, binding.range);
  topology.set(binding, deposits);
  return deposits;
}

function refresh(vein: VeinState, world: Expedition, deposits: Map<string, Deposit[]>) {
  const remaining = Object.fromEntries(vein.binding!.ores.map(({ id }) => [id, vein.discarded?.includes(id) ? 0 : (deposits.get(id) ?? [])
    .reduce((sum, deposit) => sum + depositStock(world, deposit), 0)]));
  return Object.keys(remaining).every((id) => remaining[id] === vein.remaining[id])
    ? vein : { ...vein, remaining };
}

export function createBoundVein(world: Expedition, center: Chunk, miner?: IndexedResource): VeinState | undefined {
  if (!world.miningId || !validChunk(center)) return;
  const range = miningDevice(miner)?.range ?? 1;
  const { ores, deposits } = survey(world, center, range);
  if (!ores.length) return;
  const binding = { worldId: world.miningId, center, range, ores };
  topology.set(binding, deposits);
  const vein = refresh({
    definitionId: "exploration", binding, remaining: {},
    buffer: Object.fromEntries(ores.map(({ id }) => [id, 0])),
    outputId: null, coverId: ores[0].id, expanded: false,
    ...(miner ? { miner: { resource: miner, progress: 0 } } : {}),
  }, world, deposits);
  return Object.values(vein.remaining).some(Boolean) ? vein : undefined;
}

// One transaction owns the shared stock across every mining card in this simulation step.
function boundMiningOne(initial?: Expedition) {
  let world = initial;
  let ledger: Expedition["machineMined"];
  const touched = new Set<string>();
  function debitStock(chunk: string, key: string, count: number) {
    if (!ledger) {
      ledger = { ...world!.machineMined };
      world = { ...world!, machineMined: ledger };
    }
    if (!touched.has(chunk)) {
      ledger[chunk] = { ...ledger[chunk] };
      touched.add(chunk);
    }
    const row = ledger[chunk];
    row[key] = (row[key] ?? 0) + count;
  }
  return {
    get world() { return world; },
    applyFluid(oil: OilState, seconds?: number) {
      const field = oil.field;
      if (!field || field.detached) return seconds === undefined ? collectOil(oil).oil : advanceOil(oil, seconds);
      if (!world || field.worldId !== world.miningId) return oil;
      const source = field.sources.find(({ id }) => id === oilFluidId(oil));
      if (!source) return oil;
      const remaining = fluidDepositStock(world, field.center, source);
      const current = remaining === oil.remaining ? oil : { ...oil, remaining };
      const next = seconds === undefined ? collectOil(current).oil : advanceOil(current, seconds);
      const drawn = current.remaining - next.remaining;
      if (drawn) debitStock(chunkKey(field.center), source.key, drawn / OIL_PER_COLLECT);
      return next;
    },
    apply(vein: VeinState, seconds?: number, manual?: (state: VeinState, eligibleStock?: Record<string, number>) => VeinState): VeinState {
      const binding = vein.binding;
      if (!binding || !world || binding.worldId !== world.miningId) return vein;
      const deposits = sources(world, binding);
      const current = refresh(vein, world, deposits);
      const automated = seconds === undefined ? extractVein(current, Math.random()).vein
        : advanceVeinMining(current, seconds, Math.random);
      const debit = (before: VeinState, after: VeinState, tier = Infinity) => {
        for (const { id } of binding.ores) {
          let mined = before.remaining[id] - after.remaining[id];
          if (!mined) continue;
          for (const deposit of deposits.get(id) ?? []) {
            if (deposit.tier > tier) continue;
            const count = Math.min(mined, depositStock(world!, deposit));
            if (!count) continue;
            debitStock(deposit.chunk, deposit.key, count);
            mined -= count;
            if (!mined) break;
          }
        }
      };
      debit(current, automated);
      if (!manual) return automated;
      const tier = manualVeinTool(world)?.tier ?? -1;
      const eligibleStock = Object.fromEntries([...deposits].map(([id, rows]) => [id,
        rows.reduce((sum, row) => sum + (row.tier <= tier ? depositStock(world!, row) : 0), 0)]));
      const next = manual(automated, eligibleStock);
      debit(automated, next, tier);
      return next;
    },
  };
}

export function boundMining(initial?: Expedition) {
  const active = boundMiningOne(initial);
  const inactive = new Map<string, ReturnType<typeof boundMiningOne>>();
  function forTerrain(id?: string) {
    if (!id || !initial || id === initial.miningId) return active;
    let transaction = inactive.get(id);
    if (!transaction) {
      const terrain = terrainForMining(initial, id);
      if (!terrain) return;
      transaction = boundMiningOne(terrain);
      inactive.set(id, transaction);
    }
    return transaction;
  }
  return {
    get world(): Expedition | undefined {
      const current = active.world;
      if (!current) return current;
      let result = current;
      for (const transaction of inactive.values()) {
        const next = transaction.world;
        if (!next) continue;
        const dimension = dimensionOf(next);
        if (result.inactiveDimensions?.[dimension]?.machineMined === next.machineMined) continue;
        result = { ...result, inactiveDimensions: { ...result.inactiveDimensions, [dimension]: terrainSnapshot(next) } };
      }
      return result;
    },
    applyFluid(oil: OilState, seconds?: number) {
      return forTerrain(oil.field?.detached ? undefined : oil.field?.worldId)?.applyFluid(oil, seconds) ?? oil;
    },
    apply(vein: VeinState, seconds?: number, manual?: (state: VeinState, eligibleStock?: Record<string, number>) => VeinState) {
      const transaction = forTerrain(vein.binding?.worldId);
      // Manual extraction requires the character's current dimension.
      return transaction?.apply(vein, seconds, transaction === active ? manual : undefined) ?? vein;
    },
  };
}

export function pruneBoundVeins<T extends Pick<BoardSave, "nodes" | "edges">>(board: T, worldId?: string, previous?: Expedition): T {
  const removed = new Set<string>();
  let detached = false;
  const nodes = board.nodes.flatMap((node): typeof board.nodes => {
    if (node.type === "oil" && node.data.oil.field && !node.data.oil.field.detached) {
      const field = node.data.oil.field;
      const { pump } = node.data.oil;
      if (field.worldId === worldId || Object.values(previous?.inactiveDimensions ?? {})
        .some((terrain) => terrain?.miningId === field.worldId)) return [node];
      if (!pump && !node.data.oil.buffer && !Object.values(node.data.oil.parked ?? {}).some((slot) => slot.buffer)) {
        removed.add(node.id);
        return [];
      }
      detached = true;
      return [{ ...node, data: { ...node.data, oil: detachFluid(node.data.oil, previous) } }];
    }
    if (node.type !== "vein") return [node];
    const { binding, miner } = node.data.vein;
    if (!binding || binding.worldId === worldId || Object.values(previous?.inactiveDimensions ?? {}).some((terrain) => terrain?.miningId === binding.worldId)) return [node];
    if (!miner) { removed.add(node.id); return []; }
    const vein = previous && previous.miningId === binding.worldId
      ? refresh(node.data.vein, previous, sources(previous, binding)) : node.data.vein;
    detached = true;
    return [{ ...node, data: { ...node.data, vein: { ...vein, binding: undefined, detachedOres: binding.ores } } }];
  });
  return removed.size || detached ? { ...board, nodes,
    edges: board.edges?.filter((edge) => edge.data?.transport || (!removed.has(edge.source) && !removed.has(edge.target))) } : board;
}
