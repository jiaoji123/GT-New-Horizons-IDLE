import { chunkOres } from "../../../exploration/world/overworld-ores";
import { chunkKey, validChunk, type Chunk, type Expedition } from "../../../exploration/world/world";
import type { IndexedResource } from "../../../items/types";
import type { BoardSave } from "../../board/persistence";
import { advanceVeinMining, extractVein, type VeinState } from "./vein-core";
import { miningDevice } from "./mining-devices";

type Deposit = Pick<ReturnType<typeof chunkOres>[number], "key" | "amount"> & { chunk: string };
type Ore = { id: string; name: string; weight: number };
export type VeinBinding = { worldId: string; center: Chunk; range: number; ores: Ore[] };
const topology = new WeakMap<VeinBinding, Map<string, Deposit[]>>();

function survey(world: Expedition, center: Chunk, range: number) {
  const deposits = new Map<string, Deposit[]>(), ores = new Map<string, Ore>();
  const half = (range - 1) / 2;
  for (let z = center.z - half; z <= center.z + half; z++) {
    for (let x = center.x - half; x <= center.x + half; x++) {
      const chunk = { x, z };
      if (!validChunk(chunk)) continue;
      for (const ore of chunkOres(world, chunk)) {
        const entry = ores.get(ore.id) ?? { id: ore.id, name: ore.name.replace(/^散矿 · /, ""), weight: 0 };
        entry.weight += ore.amount;
        ores.set(ore.id, entry);
        const entries = deposits.get(ore.id) ?? [];
        if (!deposits.has(ore.id)) deposits.set(ore.id, entries);
        entries.push({ key: ore.key, amount: ore.amount, chunk: chunkKey(chunk) });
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
  const remaining = Object.fromEntries(vein.binding!.ores.map(({ id }) => [id, (deposits.get(id) ?? [])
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
export function boundMining(initial?: Expedition) {
  let world = initial;
  let ledger: Expedition["machineMined"];
  const touched = new Set<string>();
  return {
    get world() { return world; },
    apply(vein: VeinState, seconds?: number): VeinState {
      const binding = vein.binding;
      if (!binding || !world || binding.worldId !== world.miningId) return vein;
      const deposits = sources(world, binding);
      const current = refresh(vein, world, deposits);
      const next = seconds === undefined ? extractVein(current, Math.random()).vein
        : advanceVeinMining(current, seconds, Math.random);
      for (const { id } of binding.ores) {
        let mined = current.remaining[id] - next.remaining[id];
        if (!mined) continue;
        for (const deposit of deposits.get(id) ?? []) {
          const count = Math.min(mined, depositStock(world, deposit));
          if (!count) continue;
          if (!ledger) {
            ledger = { ...world.machineMined };
            world = { ...world, machineMined: ledger };
          }
          if (!touched.has(deposit.chunk)) {
            ledger[deposit.chunk] = { ...ledger[deposit.chunk] };
            touched.add(deposit.chunk);
          }
          const row = ledger[deposit.chunk];
          row[deposit.key] = (row[deposit.key] ?? 0) + count;
          mined -= count;
          if (!mined) break;
        }
      }
      return next;
    },
  };
}

export function pruneBoundVeins<T extends Pick<BoardSave, "nodes" | "edges">>(board: T, worldId?: string, previous?: Expedition): T {
  const removed = new Set<string>();
  let detached = false;
  const nodes = board.nodes.flatMap((node): typeof board.nodes => {
    if (node.type !== "vein") return [node];
    const { binding, miner } = node.data.vein;
    if (!binding || binding.worldId === worldId) return [node];
    if (!miner) { removed.add(node.id); return []; }
    const vein = previous && previous.miningId === binding.worldId
      ? refresh(node.data.vein, previous, sources(previous, binding)) : node.data.vein;
    detached = true;
    return [{ ...node, data: { ...node.data, vein: { ...vein, binding: undefined, detachedOres: binding.ores } } }];
  });
  return removed.size || detached ? { ...board, nodes,
    edges: board.edges?.filter((edge) => !removed.has(edge.source) && !removed.has(edge.target)) } : board;
}
