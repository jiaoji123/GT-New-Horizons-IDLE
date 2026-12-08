import { IRON_VEIN, initialAmounts, veinDefinition, hasVeinDefinition } from "./definitions";
import { validChunk } from "../../../exploration/world/world";
import type { VeinBinding } from "./bound-vein";
import type { IndexedResource } from "../../../items/types";
import { miningDevice, miningSpeed } from "./mining-devices";
export const VEIN_SLOT_CAPACITY = 64;
export const VEIN_MERGED_OUTPUT = "special:vein-merged";
export type VeinSettingId = "manual-mining" | "merged-output";
export const isVeinSetting = (value: unknown): value is VeinSettingId =>
  value === "manual-mining" || value === "merged-output";
export interface VeinState {
  definitionId: string;
  binding?: VeinBinding;
  detachedOres?: VeinBinding["ores"];
  remaining: Record<string, number>;
  buffer: Record<string, number>;
  outputId: string | null;
  coverId: string;
  expanded: boolean;
  merged?: boolean;
  continuousMining?: boolean;
  pinnedSettings?: VeinSettingId[];
  disabled?: string[];
  discarded?: string[];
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
export const veinStateDefinition = (vein: VeinState) => {
  const ores = vein.binding?.ores ?? vein.detachedOres;
  return ores ? {
    id: vein.definitionId,
    label: "探索矿脉",
    coverId: vein.coverId,
    total: ores.reduce((sum, ore) => sum + ore.weight, 0),
    ores,
  } : veinDefinition(vein.definitionId);
};

export const hasVeinOre = (vein: VeinState, id: string) => vein.remaining[id] > 0 || vein.buffer[id] > 0;
export const veinOreEnabled = (vein: VeinState, id: string) =>
  !vein.disabled?.includes(id) && !vein.discarded?.includes(id);
export const selectedVeinOre = (vein: VeinState) =>
  vein.outputId && hasVeinOre(vein, vein.outputId) ? vein.outputId : null;
export function toggleVeinPin(vein: VeinState, pin: VeinSettingId): VeinState {
  const pins = vein.pinnedSettings ?? [];
  return { ...vein, pinnedSettings: pins.includes(pin) ? pins.filter((id) => id !== pin) : [...pins, pin] };
}
export function changeVeinOre(vein: VeinState, id: string, action: "disableOre" | "deleteOre"): VeinState {
  if (!Object.hasOwn(vein.buffer, id) || !hasVeinOre(vein, id)) return vein;
  const disabled = (vein.disabled ?? []).filter((ore) => ore !== id);
  if (action === "disableOre") return {
    ...vein,
    disabled: veinOreEnabled(vein, id) ? [...disabled, id] : disabled,
  };
  return {
    ...vein, disabled, discarded: [...(vein.discarded ?? []), id],
    remaining: { ...vein.remaining, [id]: 0 }, buffer: { ...vein.buffer, [id]: 0 },
    outputId: vein.outputId === id ? null : vein.outputId,
  };
}
export const remainingTotal = (vein: VeinState) =>
  veinStateDefinition(vein).ores.reduce((sum, ore) => sum + vein.remaining[ore.id], 0);
export const availableOutput = (vein: VeinState) =>
  Object.entries(vein.remaining).reduce((total, [id, count]) =>
    veinOreEnabled(vein, id) && (!selectedVeinOre(vein) || vein.outputId === id) ? total + count : total, 0);
export const canMine = (vein: VeinState, accepts: (id: string) => boolean = () => true) =>
  veinStateDefinition(vein).ores.some(
    (ore) =>
      accepts(ore.id) && veinOreEnabled(vein, ore.id) &&
      (!selectedVeinOre(vein) || vein.outputId === ore.id) &&
      vein.remaining[ore.id] > 0 &&
      vein.buffer[ore.id] < VEIN_SLOT_CAPACITY,
  );
// Sampling from remaining stock without replacement prevents overproduction and depleted ores being drawn.
export function extractVein(
  vein: VeinState,
  roll: number,
  accepts: (id: string) => boolean = () => true,
): { vein: VeinState; drop: { id: string; amount: number } | null } {
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) throw new Error("随机数需要在0到1之间");
  const ores = veinStateDefinition(vein).ores.filter(
    (ore) =>
      accepts(ore.id) && veinOreEnabled(vein, ore.id) &&
      (!selectedVeinOre(vein) || vein.outputId === ore.id) &&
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
    !veinOreEnabled(vein, id) ||
    !veinStateDefinition(vein).ores.some((ore) => ore.id === id)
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
  const binding = v.binding;
  const ores = binding?.ores ?? v.detachedOres;
  if (binding !== undefined) {
    if (!binding || v.definitionId !== "exploration" || typeof binding.worldId !== "string" ||
      !/^[a-f0-9-]{36}$/i.test(binding.worldId) || !validChunk(binding.center) ||
      ![1, 3, 5, 7, 9, 13, 19].includes(binding.range) || v.detachedOres !== undefined) return false;
  } else if (v.detachedOres !== undefined) {
    if (v.definitionId !== "exploration" || !v.miner) return false;
  } else if (typeof v.definitionId !== "string" || !hasVeinDefinition(v.definitionId)) return false;
  if ((binding || v.detachedOres !== undefined) &&
      (!Array.isArray(ores) || !ores.length || ores.length > 512 ||
       !ores.every((ore) => ore && typeof ore.id === "string" && ore.id.includes(":") &&
         typeof ore.name === "string" && Number.isSafeInteger(ore.weight) && ore.weight > 0 &&
         (ore.tier === undefined || (Number.isSafeInteger(ore.tier) && ore.tier >= 0))) ||
       new Set(ores.map((ore) => ore.id)).size !== ores.length)) return false;
  const definition = veinStateDefinition(v),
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
    (v.merged !== undefined && typeof v.merged !== "boolean") ||
    (v.continuousMining !== undefined && typeof v.continuousMining !== "boolean") ||
    (v.pinnedSettings !== undefined && (!Array.isArray(v.pinnedSettings) ||
      v.pinnedSettings.length > 2 || !v.pinnedSettings.every(isVeinSetting))) ||
    [v.disabled, v.discarded].some((list) => list !== undefined &&
      (!Array.isArray(list) || list.length > ids.length || !list.every((id) => ids.includes(id)))) ||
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
      v.buffer[id] <= (ores ? VEIN_SLOT_CAPACITY : initial[id] - v.remaining[id]),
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
