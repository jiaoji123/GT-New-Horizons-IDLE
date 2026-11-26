import { IRON_VEIN, initialAmounts, veinDefinition, hasVeinDefinition } from "./definitions";
import type { IndexedResource } from "../../../items/types";
import { miningDevice, miningSpeed } from "./mining-devices";
export const VEIN_SLOT_CAPACITY = 64;
export interface VeinState {
  definitionId: string;
  remaining: Record<string, number>;
  buffer: Record<string, number>;
  outputId: string | null;
  coverId: string;
  expanded: boolean;
  miner?: { resource: IndexedResource; progress: number; enabled?: boolean };
}
export function createVein(definitionId = IRON_VEIN.id): VeinState {
  const definition = veinDefinition(definitionId);
  return {
    definitionId: definition.id,
    remaining: initialAmounts(definition),
    buffer: Object.fromEntries(definition.ores.map((ore) => [ore.id, 0])),
    outputId: null,
    coverId: definition.coverId,
    expanded: false,
  };
}
export const remainingTotal = (vein: VeinState) =>
  veinDefinition(vein.definitionId).ores.reduce((sum, ore) => sum + vein.remaining[ore.id], 0);
export const availableOutput = (vein: VeinState) =>
  vein.outputId ? vein.remaining[vein.outputId] : remainingTotal(vein);
export const canMine = (vein: VeinState) =>
  veinDefinition(vein.definitionId).ores.some(
    (ore) =>
      (!vein.outputId || vein.outputId === ore.id) &&
      vein.remaining[ore.id] > 0 &&
      vein.buffer[ore.id] < VEIN_SLOT_CAPACITY,
  );
// Sampling from remaining stock without replacement prevents overproduction and depleted ores being drawn.
export function extractVein(
  vein: VeinState,
  roll: number,
): { vein: VeinState; drop: { id: string; amount: number } | null } {
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) throw new Error("随机数需要在0到1之间");
  const ores = veinDefinition(vein.definitionId).ores.filter(
    (ore) =>
      (!vein.outputId || vein.outputId === ore.id) &&
      vein.remaining[ore.id] > 0 &&
      vein.buffer[ore.id] < VEIN_SLOT_CAPACITY,
  );
  const total = ores.reduce((sum, ore) => sum + vein.remaining[ore.id], 0);
  if (!total) return { vein, drop: null };
  let point = Math.floor(roll * total);
  for (const ore of ores) {
    if (point < vein.remaining[ore.id])
      return {
        vein: {
          ...vein,
          remaining: { ...vein.remaining, [ore.id]: vein.remaining[ore.id] - 1 },
          buffer: { ...vein.buffer, [ore.id]: vein.buffer[ore.id] + 1 },
        },
        drop: { id: ore.id, amount: 1 },
      };
    point -= vein.remaining[ore.id];
  }
  return { vein, drop: null };
}
// Future transport drains this buffer; it must never mine another ore when merely collecting existing output.
export function takeVeinOutput(vein: VeinState, id: string, count: number) {
  if (
    !Number.isSafeInteger(count) ||
    count < 1 ||
    !veinDefinition(vein.definitionId).ores.some((ore) => ore.id === id)
  )
    return { vein, amount: 0 };
  const amount = Math.min(count, vein.buffer[id]);
  return {
    vein: amount ? { ...vein, buffer: { ...vein.buffer, [id]: vein.buffer[id] - amount } } : vein,
    amount,
  };
}
export function isVeinState(value: unknown): value is VeinState {
  if (!value || typeof value !== "object") return false;
  const v = value as VeinState;
  if (typeof v.definitionId !== "string" || !hasVeinDefinition(v.definitionId)) return false;
  const definition = veinDefinition(v.definitionId),
    initial = initialAmounts(definition),
    ids = definition.ores.map((ore) => ore.id);
  if (
    v.miner !== undefined &&
    (!v.miner ||
      !miningDevice(v.miner.resource) ||
      (v.miner.enabled !== undefined && typeof v.miner.enabled !== "boolean") ||
      !Number.isFinite(v.miner.progress) ||
      v.miner.progress < 0 ||
      v.miner.progress >= 1)
  )
    return false;
  if (
    typeof v.expanded !== "boolean" ||
    !ids.includes(v.coverId) ||
    (v.outputId !== null && !ids.includes(v.outputId))
  )
    return false;
  if (
    !v.remaining ||
    !v.buffer ||
    typeof v.remaining !== "object" ||
    typeof v.buffer !== "object" ||
    Array.isArray(v.remaining) ||
    Array.isArray(v.buffer)
  )
    return false;
  if (
    Object.keys(v.remaining).some((id) => !ids.includes(id)) ||
    Object.keys(v.buffer).some((id) => !ids.includes(id))
  )
    return false;
  return ids.every(
    (id) =>
      Number.isSafeInteger(v.remaining[id]) &&
      v.remaining[id] >= 0 &&
      v.remaining[id] <= initial[id] &&
      Number.isSafeInteger(v.buffer[id]) &&
      v.buffer[id] >= 0 &&
      v.buffer[id] <= initial[id] - v.remaining[id],
  );
}

export function advanceVeinMining(
  vein: VeinState,
  seconds: number,
  random: () => number,
): VeinState {
  const device = miningDevice(vein.miner?.resource);
  if (
    !device ||
    !vein.miner ||
    vein.miner.enabled === false ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  )
    return vein;
  if (!canMine(vein))
    return vein.miner.progress ? { ...vein, miner: { ...vein.miner, progress: 0 } } : vein;
  const budget = vein.miner.progress + Math.min(1, seconds) * miningSpeed(device.tier);
  let next = vein;
  const count = Math.floor(budget + 1e-9);
  for (let i = 0; i < count; i++) {
    const result = extractVein(next, random());
    if (!result.drop) break;
    next = result.vein;
  }
  const progress = canMine(next) ? Math.max(0, budget - count) : 0;
  return { ...next, miner: { ...vein.miner, progress } };
}
