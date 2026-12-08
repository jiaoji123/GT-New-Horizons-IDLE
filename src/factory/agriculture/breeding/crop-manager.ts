import type { BoardNode } from "../../board/node-types";
import type { Wire } from "../../wires/model";
import { breedingDimensions, cropSpeciesId, type BreedingField } from "./core";
import { cropProduct, expectedCropDrops } from "./harvest";
import raw from "./crop-manager-data.json";
import { TIER_NAMES, VOLTAGES } from "../../energy/model";
import type { ResourceAmount } from "../../../recipes/types";

export const CROP_FIELD_LINK = "crop-field-link";
export const CROP_FIELD_SOURCE = "o:" + CROP_FIELD_LINK;
export const CROP_FIELD_TARGET = "i:" + CROP_FIELD_LINK;
export const CROP_OUTPUT_CAPACITY = 64;
export const CROP_MANAGER_ENERGY_BUFFER = "crop-manager-energy-buffer";
const crops = raw.crops as unknown as
  Record<string, [number, number, number, number, boolean, boolean]>;
export const cropManagerDevices = raw.devices.map(([id, label, art], index) =>
  ({ id, label, art, tier: index + 1, voltage: TIER_NAMES[index + 1] }));
export const cropManagerDevice = (id: string | undefined) => cropManagerDevices.find((device) => device.id === id);
export const cropManagerHarvestEU = (tier: number) => VOLTAGES[tier] / 8;
export const CROP_SUPPLIES = ["water", "fertilizer"] as const;
export type CropSupply = typeof CROP_SUPPLIES[number];
type Profile = [number, number, number, number];
type SupplyStorage = { enabled: boolean; count: number; reserve: number; fluids?: Record<string, number> };
export type CropOutput = { rate: number; count: number; carry: number; profile?: Profile };
export type CropManager = { itemId: string; running: boolean; fields: string[]; outputs: Record<string, CropOutput>;
  stored?: number; draw?: number; actualDraw?: number; drawProfile?: Profile; crops?: number; supplies?: Partial<Record<CropSupply, SupplyStorage>> };
const emptySupply: SupplyStorage = { enabled: false, count: 0, reserve: 0 };
const CROP_BONUS_LIMIT = 100;
const SUPPLY_LOSS_PER_CROP_SECOND = 20 / 256;
export const cropSupply = (manager: CropManager, key: CropSupply) => manager.supplies?.[key] ?? emptySupply;
export function cropSupplyRate(manager: CropManager, key: CropSupply) {
  return manager.running && cropSupply(manager, key).enabled
    ? (manager.crops ?? 0) * SUPPLY_LOSS_PER_CROP_SECOND : 0;
}
function supplyBonus(slot: SupplyStorage, plants: number) {
  if (!slot.enabled || !plants || !slot.reserve) return 0;
  // CropsNH rounds the nutrients from each ten units of hydration or fertilizer up.
  return Math.min(10, Math.ceil(slot.reserve / plants / (CROP_BONUS_LIMIT / 10)));
}
export const cropSupplyBonus = (manager: CropManager, key: CropSupply) =>
  manager.running ? supplyBonus(cropSupply(manager, key), manager.crops ?? 0) : 0;
export const cropSupplyCapacity = (manager: CropManager, key: CropSupply) =>
  cropManagerDevice(manager.itemId)!.tier * (key === "water" ? 32000 : 36864);
const cropFluid = (id: string, name: string, dominantColor: string): ResourceAmount =>
  ({ id, kind: "fluid", translatedName: name, dominantColor, amount: 1, recipeCount: 0 });
const water = cropFluid("water", "水", "#2c3ef4");
const distilled = cropFluid("ic2distilledwater", "蒸馏水", "#4151f5");
const fertilizer = cropFluid("cropsnh.fertilizer", "液态肥料", "#258a25");
const enriched = cropFluid("cropsnh.enrichedfertilizer", "富集肥料", "#20ba11");
export const CROP_SUPPLY_RESOURCES = {
  water: { ...water, alternatives: [distilled] },
  fertilizer: { ...fertilizer, alternatives: [enriched] },
};
export const cropSupplyPotency = (id: string) => id === distilled.id ? 2 : id === enriched.id ? 10 : 1;
// The per-fluid ledger stores effective units so applied nutrients cannot be drained as liquid.
export function addCropSupplyFluid(slot: SupplyStorage, id: string, litres: number): SupplyStorage {
  const amount = litres * cropSupplyPotency(id);
  return { ...slot, count: slot.count + amount, fluids: { ...slot.fluids, [id]: (slot.fluids?.[id] ?? 0) + amount } };
}
export function setCropSupply(manager: CropManager, key: CropSupply, enabled: boolean) {
  return { ...manager, supplies: { ...manager.supplies, [key]: { ...cropSupply(manager, key), enabled } } };
}
export function cropManagerPower(manager: CropManager) {
  const tier = cropManagerDevice(manager.itemId)!.tier;
  return { tier, amps: 1, capacity: tier * VOLTAGES[tier] ** 2, stored: manager.stored ?? 0, reserve: 0, active: true };
}
export const createCropManager = (itemId: string): CropManager => ({ itemId, running: false, fields: [], outputs: {} });
const validProfile = (v: unknown) => Array.isArray(v) && v.length === 4 && v.every((n) => Number.isFinite(n) && n >= 0);
export function validCropManager(value: unknown): value is CropManager {
  if (!value || typeof value !== "object") return false;
  const v = value as CropManager;
  return !!cropManagerDevice(v.itemId) && typeof v.running === "boolean" &&
    (v.stored === undefined || (Number.isFinite(v.stored) && v.stored >= 0 && v.stored <= cropManagerPower(v).capacity)) &&
    (v.draw === undefined || (Number.isFinite(v.draw) && v.draw >= 0)) &&
    (v.actualDraw === undefined || (Number.isFinite(v.actualDraw) && v.actualDraw >= 0)) &&
    (v.drawProfile === undefined || validProfile(v.drawProfile)) &&
    (v.crops === undefined || (Number.isInteger(v.crops) && v.crops >= 0 && v.crops <= 9075)) &&
    (v.supplies === undefined || (!!v.supplies && typeof v.supplies === "object" && !Array.isArray(v.supplies) &&
      CROP_SUPPLIES.every((key) => {
        const slot = v.supplies?.[key];
        return slot === undefined || (!!slot && typeof slot.enabled === "boolean" &&
          Number.isFinite(slot.count) && slot.count >= 0 && slot.count <= cropSupplyCapacity(v, key) &&
          Number.isFinite(slot.reserve) && slot.reserve >= 0 && slot.reserve <= 9075 * 200 &&
          (slot.fluids === undefined || (!!slot.fluids && typeof slot.fluids === "object" &&
            Object.entries(slot.fluids).every(([id, amount]) =>
              [CROP_SUPPLY_RESOURCES[key].id, ...CROP_SUPPLY_RESOURCES[key].alternatives.map((fluid) => fluid.id)].includes(id) &&
              Number.isFinite(amount) && amount >= 0) &&
            Object.values(slot.fluids).reduce((sum, amount) => sum + amount, 0) <= slot.count + 1e-6)));
      }))) &&
    Array.isArray(v.fields) && v.fields.length <= 2000 && new Set(v.fields).size === v.fields.length &&
    v.fields.every((id) => typeof id === "string") && (!v.running || v.fields.length > 0) &&
    !!v.outputs && typeof v.outputs === "object" && !Array.isArray(v.outputs) &&
    Object.entries(v.outputs).every(([id, slot]) => !!cropProduct(id) && !!slot &&
      Number.isFinite(slot.rate) && slot.rate >= 0 && slot.rate <= 100000 &&
      Number.isInteger(slot.count) && slot.count >= 0 && slot.count <= CROP_OUTPUT_CAPACITY &&
      (slot.profile === undefined || validProfile(slot.profile)) &&
      Number.isFinite(slot.carry) && slot.carry >= 0 && slot.carry < 1);
}
export const isCropFieldWire = (edge: Pick<Wire, "sourceHandle" | "targetHandle">) =>
  edge.sourceHandle === CROP_FIELD_SOURCE && edge.targetHandle === CROP_FIELD_TARGET;
type Lookup = (id: string) => BoardNode | undefined;
const getField = (node: BoardNode | undefined) => node?.type === "plant" ? node.data.breeding : undefined;
const getManager = (node: BoardNode | undefined) => node?.type === "plant" ? node.data.cropManager : undefined;
const cropWireIndexes = new WeakMap<readonly Wire[], { sources: Map<string, string[]>; targets: Map<string, string[]> }>();
function cropWireIndex(edges: readonly Wire[]) {
  const cached = cropWireIndexes.get(edges);
  if (cached) return cached;
  const sources = new Map<string, string[]>(), targets = new Map<string, string[]>();
  for (const edge of edges) if (isCropFieldWire(edge)) {
    const fields = sources.get(edge.source) ?? [];
    fields.push(edge.target);
    sources.set(edge.source, fields);
    const managers = targets.get(edge.target) ?? [];
    managers.push(edge.source);
    targets.set(edge.target, managers);
  }
  const result = { sources, targets };
  cropWireIndexes.set(edges, result);
  return result;
}
export const cropFieldLocked = (id: string, edges: readonly Wire[], lookup: Lookup) =>
  cropWireIndex(edges).targets.get(id)?.some((source) => getManager(lookup(source))?.running) ?? false;

export function cropManagerFields(id: string, edges: readonly Wire[], lookup: Lookup) {
  return (cropWireIndex(edges).sources.get(id) ?? []).flatMap((target) => {
    const field = getField(lookup(target));
    return field ? [{ id: target, field }] : [];
  });
}
const fieldLoads = new WeakMap<BreedingField, { used: number; hasSubsoil: boolean }>();
export function cropManagerLoad(itemId: string, fields: readonly BreedingField[]) {
  const tier = cropManagerDevice(itemId)?.tier ?? 0;
  let used = 0;
  let hasSubsoil = false;
  for (const field of fields) {
    let load = fieldLoads.get(field);
    if (!load) {
      const { width, height } = breedingDimensions(field);
      load = { used: width * height, hasSubsoil: field.plots.some((plot) =>
        !!plot.subsoil || (!!plot.seed && crops[cropSpeciesId(plot.seed)]?.[5])) };
      fieldLoads.set(field, load);
    }
    used += load.used;
    hasSubsoil ||= load.hasSubsoil;
  }
  return { used, capacity: tier === 1 ? 363 : (4 * tier + 7) ** 2 * (hasSubsoil ? 2 : 3) - 1 };
}

export function cropLinkAllowed(source: string, target: string, edges: readonly Wire[], lookup: Lookup) {
  const owner = lookup(source), destination = lookup(target);
  const manager = getManager(owner), field = getField(destination);
  if (!manager || manager.running || !field || owner?.board !== destination?.board ||
    edges.some((edge) => edge.target === target && isCropFieldWire(edge))) return false;
  const { used, capacity } = cropManagerLoad(manager.itemId, [...cropManagerFields(source, edges, lookup).map((entry) => entry.field), field]);
  return used <= capacity;
}

export function toggleCropManager(node: BoardNode | undefined, edges: readonly Wire[], lookup: Lookup): CropManager | string {
  const manager = getManager(node);
  if (!node || !manager) return "找不到作物管理器";
  if (manager.running) return { ...manager, running: false };
  const fields = cropManagerFields(node.id, edges, lookup);
  const { used, capacity } = cropManagerLoad(manager.itemId, fields.map((entry) => entry.field));
  if (!fields.length) return "请先连接育种田";
  if (used > capacity) return `育种田占用 ${used} 格，超过上限 ${capacity} 格`;
  const tier = cropManagerDevice(manager.itemId)!.tier;
  const rates = new Map<string, Profile>();
  const drawProfile: Profile = [0, 0, 0, 0];
  let planted = 0;
  for (const { field } of fields) for (const plot of field.plots) {
    if (!plot.seed || plot.seed.plain) continue;
    const crop = cropSpeciesId(plot.seed);
    const stats = crops[crop];
    if (!stats || stats[4]) continue;
    const [cropTier, points, cycleTicks, multiplier] = stats;
    planted++;
    const demand = cropTier * 10;
    const growth = 6 + plot.seed.stats[0];
    const drops = expectedCropDrops(crop, plot.seed.stats[1], 1 + 0.05 * tier);
    for (let profile = 0; profile < 4; profile++) {
      // Reference sky and biome stay fixed. Water and fertilizer each cap their nutrient bonus at 100 units.
      const supply = (5 + (profile & 1 ? 10 : 0) + (profile & 2 ? 10 : Math.ceil(plot.fertilizer / 10)) + 2 + 28) * 5;
      const factor = supply >= demand ? 100 + supply - demand : Math.max(0, 100 - (demand - supply) * 4);
      const perCycle = Math.trunc(Math.trunc(growth * factor / 100) * multiplier);
      if (perCycle <= 0) continue;
      const seconds = Math.ceil(points / perCycle) * cycleTicks / 20;
      if (!(seconds > 0)) continue;
      drawProfile[profile] += cropManagerHarvestEU(tier) / (seconds * 20);
      for (const drop of drops) {
        const values = rates.get(drop.id) ?? [0, 0, 0, 0];
        values[profile] += drop.amount / seconds;
        rates.set(drop.id, values);
      }
    }
  }
  const outputs = Object.fromEntries(Object.entries(manager.outputs).filter(([id, slot]) => slot.count || rates.has(id))
    .map(([id, slot]) => [id, { count: slot.count, rate: 0, carry: 0 } as CropOutput]));
  for (const [id, profile] of rates) outputs[id] = { rate: profile[0], count: manager.outputs[id]?.count ?? 0, carry: 0, profile };
  return { ...manager, fields: fields.map((entry) => entry.id), running: true, outputs,
    draw: drawProfile[0], drawProfile, crops: planted };
}

export function retierCropManager(node: BoardNode | undefined, tier: number, edges: readonly Wire[], lookup: Lookup) {
  const manager = getManager(node), device = cropManagerDevices.find((entry) => entry.tier === tier);
  if (!manager || !device || node?.type !== "plant") return;
  if (manager.itemId === device.id) return;
  const previous = cropManagerPower(manager), rated = { ...manager, itemId: device.id, running: false, draw: 0 };
  rated.stored = Math.min(previous.stored, cropManagerPower(rated).capacity);
  if (CROP_SUPPLIES.some((key) => cropSupply(manager, key).count > cropSupplyCapacity(rated, key)))
    return;
  if (!manager.running) return rated;
  const next = toggleCropManager({ ...node, data: { ...node.data, cropManager: rated } }, edges, lookup);
  return typeof next === "string" ? rated : next;
}

export function advanceCropManager(manager: CropManager, seconds: number, linked: ReadonlySet<string> | undefined) {
  if (!manager.running) return manager;
  if (!linked || linked.size !== manager.fields.length || manager.fields.some((id) => !linked.has(id)))
    return { ...manager, running: false };
  const plants = manager.crops ?? 0;
  let stored = manager.stored ?? 0;
  let refillBudget = Math.max(0, stored - (manager.draw ?? 0) * 20 * seconds);
  let refillSpent = 0;
  let supplies = manager.supplies;
  const bonuses: number[] = [];
  for (const key of CROP_SUPPLIES) {
    const slot = cropSupply(manager, key);
    let reserve = Math.min(slot.reserve, plants * 200);
    let count = slot.count;
    if (slot.enabled && plants > 0 && reserve <= plants * 180 && count > 0) {
      // Aggregate the crop sticks' 180 → 200 refill and their secondary-action EU cost.
      const secondaryEU = cropManagerHarvestEU(cropManagerPower(manager).tier) / 4;
      const shortage = plants * 200 - reserve;
      const perApplication = Math.max(20, shortage / plants);
      const applied = Math.min(count, shortage, Math.floor(refillBudget / secondaryEU) * perApplication);
      reserve += applied;
      count -= applied;
      const cost = Math.ceil(applied / perApplication - 1e-9) * secondaryEU;
      refillSpent += cost;
      stored = Math.max(0, stored - cost);
      refillBudget = Math.max(0, refillBudget - cost);
    }
    bonuses.push(supplyBonus({ ...slot, reserve }, plants) / 10);
    reserve = Math.max(0, reserve - plants * SUPPLY_LOSS_PER_CROP_SECOND * seconds);
    if (count !== slot.count || reserve !== slot.reserve) {
      let fluids = slot.fluids;
      if (fluids && count < slot.count) {
        let consumed = Math.max(0, Object.values(fluids).reduce((sum, amount) => sum + amount, 0) - count);
        if (consumed > 0) {
          fluids = { ...fluids };
          for (const id of Object.keys(fluids)) {
            const used = Math.min(fluids[id], consumed);
            fluids[id] -= used;
            consumed -= used;
            if (consumed <= 0) break;
          }
        }
      }
      supplies = { ...supplies, [key]: { ...slot, count, reserve, fluids } };
    }
  }
  const [waterBonus, fertilizerBonus] = bonuses;
  const mix = (profile: Profile | undefined, fallback: number) => profile
    ? (profile[0] * (1 - waterBonus) + profile[1] * waterBonus) * (1 - fertilizerBonus) +
      (profile[2] * (1 - waterBonus) + profile[3] * waterBonus) * fertilizerBonus : fallback;
  const draw = mix(manager.drawProfile, manager.draw ?? 0);
  const spent = Math.min(stored, draw * 20 * seconds);
  const poweredSeconds = draw ? spent / (draw * 20) : 0;
  let producing = false;
  let outputs: CropManager["outputs"] | undefined;
  for (const [id, slot] of Object.entries(manager.outputs)) {
    const rate = mix(slot.profile, slot.rate);
    const working = rate > 0 && poweredSeconds > 0 && slot.count < CROP_OUTPUT_CAPACITY;
    producing ||= working;
    if (!working && rate === slot.rate) continue;
    const total = slot.carry + (working ? rate * poweredSeconds : 0);
    const count = Math.min(CROP_OUTPUT_CAPACITY, slot.count + Math.floor(total));
    (outputs ??= { ...manager.outputs })[id] = { ...slot, rate, count, carry: total % 1 };
  }
  if (producing) stored -= spent;
  const actualDraw = seconds > 0 ? (refillSpent + (producing ? spent : 0)) / (20 * seconds) : 0;
  return outputs || supplies !== manager.supplies || stored !== (manager.stored ?? 0) || draw !== manager.draw || actualDraw !== manager.actualDraw
    ? { ...manager, outputs: outputs ?? manager.outputs, draw, actualDraw, stored, supplies } : manager;
}
