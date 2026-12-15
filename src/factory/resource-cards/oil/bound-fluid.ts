import { chunkGatherables } from "../../../exploration/gathering/chunk-gathering";
import { oilDepositAmount } from "../../../exploration/world/oil";
import { chunkKey, validChunk, type Chunk, type Expedition } from "../../../exploration/world/world";
import type { IndexedResource } from "../../../items/types";
import { oilFluidId, oilFluidBuffer, OIL_ID, OIL_PER_COLLECT, type FluidDeposit, type OilState } from "./oil-core";

const fluidIds: Record<string, string> = { "minecraft:water_bucket": "water", "minecraft:lava_bucket": "lava" };

export function chunkOilDeposit(world: Expedition, center: Chunk): FluidDeposit | undefined {
  const amount = oilDepositAmount(world, center);
  if (amount) return { id: OIL_ID, key: "fluid/oil", name: "石油", amount };
}

export function fluidDepositStock(world: Expedition, center: Chunk, deposit: FluidDeposit) {
  const key = chunkKey(center);
  return Math.max(0, deposit.amount - (world.chunks[key]?.[deposit.key] ?? 0) -
    (world.machineMined?.[key]?.[deposit.key] ?? 0)) * OIL_PER_COLLECT;
}

export function createBoundFluid(world: Expedition, center: Chunk, pump?: IndexedResource): OilState | undefined {
  if (!world.miningId || !validChunk(center)) return;
  const oil = chunkOilDeposit(world, center);
  const sources = chunkGatherables(world, center, "blocks").flatMap((entry) => {
    const id = fluidIds[entry.id];
    return id && entry.amount > 0 ? [{ id, name: entry.name, key: entry.key, amount: entry.amount }] : [];
  });
  if (oil) sources.unshift(oil);
  const active = sources.find((source) => fluidDepositStock(world, center, source) > 0);
  if (!active) return;
  return {
    field: { worldId: world.miningId, center, sources },
    activeFluid: active.id, remaining: fluidDepositStock(world, center, active), buffer: 0,
    parked: Object.fromEntries(sources.filter((source) => source !== active)
      .map((source) => [source.id, { remaining: fluidDepositStock(world, center, source), buffer: 0 }])),
    ...(pump ? { pump: { resource: pump } } : {}),
  };
}

export function detachFluid(oil: OilState, world?: Expedition): OilState {
  const field = oil.field;
  if (!field || field.detached) return oil;
  const detached: OilState = { ...oil, field: { ...field, detached: true } };
  if (!world || world.miningId !== field.worldId) return detached;
  detached.parked = {};
  for (const source of field.sources) {
    const remaining = fluidDepositStock(world, field.center, source);
    if (source.id === oilFluidId(oil)) detached.remaining = remaining;
    else detached.parked[source.id] = { remaining, buffer: oilFluidBuffer(oil, source.id) };
  }
  return detached;
}
