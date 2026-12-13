import { hatchDefinition } from "../../machines/construction/hatch-data";
import type { SpatialBuild } from "../../machines/construction/spatial";
import { validMachinePayments, type MachinePayments } from "../../machines/machine-payments";
import { isDebugMode } from "../../board/debug-mode";
import { VOLTAGES, TIER_NAMES, MAX_MACHINE_AMPS } from "../../energy/model";
import { sameItem, type Inventory, type Stack } from "../../../inventory/model";
import { industrialSeed } from "./core";
import { cropGround, cropDetails, matchingBlock } from "./mutation-data";
import { cropProduct, expectedCropDrops } from "./harvest";
import { CROP_SUPPLY_RESOURCES, type CropSupply } from "./crop-manager";
import cropConfig from "./crop-manager-data.json";
import tiers from "./industrial-farm-tiers.json";
import extraSubsoils from "./industrial-farm-subsoil.json";

export const INDUSTRIAL_FARM_ITEM = "gregtech:gt.blockmachines@28055";
export const INDUSTRIAL_FARM_NAME = "工业农场";
export const INDUSTRIAL_FARM_ART = "/power-art/industrial-farm.png?v=3";
export const FARM_CYCLE = 5;
export const FARM_SEED_PORT = "farm-seed";
export const FARM_SUBSOIL_PORT = "farm-subsoil";
export const FARM_MODES = ["input", "farm", "output"] as const;
export const FARM_UNITS = ["growthaccelerationunit", "fertilizerunit", "advancedharvestingunit",
  "environmentalenhancementunit", "overclockedgrowthaccelerationunit"] as const;
type Unit = typeof FARM_UNITS[number];
export type FarmSettings = { tier: number; energyTier: number; units: Record<Unit, number> };
export type IndustrialFarm = FarmSettings & {
  built: boolean; mode: typeof FARM_MODES[number]; seed: Stack | null; subsoil: Stack | null;
  modules: Array<Stack | null>; inputs: Record<string, number>; stored: number; elapsed: number;
  outputs: Record<string, { count: number; carry: number }>;
  submitted?: Record<string, number>;
  paidParts?: MachinePayments;
  structure?: SpatialBuild;
  modePinned?: boolean;
  clearFluidPinned?: boolean;
  debugEnergyTier?: number;
  debugEnergyAmps?: number;
};
export type FarmAction =
  | { action: "configure"; settings: FarmSettings }
  | { action: "build" }
  | { action: "tune-power"; part: "tier" | "amps"; value?: number }
  | { action: "clear-fluid-input" }
  | { action: "pin-mode" | "pin-clear-fluid"; pinned: boolean }
  | { action: "mode"; mode: IndustrialFarm["mode"] }
  | { action: "slot"; slot: "seed" | "subsoil" | "module1" | "module2"; right: boolean };

export function createIndustrialFarm(): IndustrialFarm {
  return { built: false, tier: 2, energyTier: 2,
    units: { growthaccelerationunit: 0, fertilizerunit: 0, advancedharvestingunit: 0,
      environmentalenhancementunit: 0, overclockedgrowthaccelerationunit: 0 },
    mode: "input", seed: null, subsoil: null, modules: [null, null], inputs: {}, stored: 0, elapsed: 0, outputs: {} };
}

const whole = (n: number, min: number, max: number) => Number.isSafeInteger(n) && n >= min && n <= max;
export const farmCapacity = (tier: number) => (4 * tier + 7) ** 2;
const minTiers: Record<string, number> = tiers;
const extra: Record<string, string[]> = extraSubsoils;
export const farmSeedTier = (crop: string) => minTiers[crop] ?? 2;
export const farmSubsoil = (crop: string) => [...new Set([...(cropGround.get(crop)?.subsoils ?? []), ...(extra[crop] ?? [])])];
const cropRows = cropConfig.crops as Record<string, Array<number | boolean>>;
const fluidPotency: Record<string, [CropSupply, number]> = {
  water: ["water", 1], ic2distilledwater: ["water", 2],
  "cropsnh.fertilizer": ["fertilizer", 1], "cropsnh.enrichedfertilizer": ["fertilizer", 10],
};
const fluids = {
  water: CROP_SUPPLY_RESOURCES.water,
  fertilizer: CROP_SUPPLY_RESOURCES.fertilizer,
  enriched: CROP_SUPPLY_RESOURCES.fertilizer.alternatives![0],
};
export function farmFluid(farm: IndustrialFarm, key: string) {
  return key === "water" && farmFluidCapacity(farm, key) > 0 ? fluids.water : key === "fertilizer" && farmFluidCapacity(farm, key) > 0 ? farm.units.fertilizerunit ? fluids.enriched : fluids.fertilizer : undefined;
}
const farmPorts = new WeakMap<SpatialBuild, { amps: number; energy: number; fluidHatches: { capacity: number; slots: number }[]; output: number }>();
function installedFarmPorts(structure?: SpatialBuild) {
  if (!structure) return;
  const cached = farmPorts.get(structure);
  if (cached) return cached;
  const ports = { amps: 0, energy: 0, fluidHatches: [] as { capacity: number; slots: number }[], output: 0 };
  for (const item of Object.values(structure.cells)) {
    const hatch = hatchDefinition(item);
    if (!hatch) continue;
    if (hatch.role === "energy") {
      ports.amps += hatch.maxAmps ?? 2;
      ports.energy += hatch.capacity;
    }
    if (hatch.role === "fluidInput") {
      const slots = Math.max(1, hatch.slots);
      ports.fluidHatches.push({ capacity: hatch.capacity * slots, slots });
    }
    if (hatch.role === "itemOutput") ports.output += hatch.slots * 64;
  }
  farmPorts.set(structure, ports);
  return ports;
}

export function farmFluidCapacity(farm: IndustrialFarm, supply?: CropSupply) {
  const hatches = installedFarmPorts(farm.structure)?.fluidHatches;
  if (!hatches) return 32000 * farm.tier;
  const total = hatches.reduce((sum, hatch) => sum + hatch.capacity, 0);
  if (!supply) return total;
  if (hatches.length === 1 && hatches[0].slots === 1) return supply === "water" ? total : 0;
  if (hatches.length === 2) return hatches[supply === "water" ? 0 : 1].capacity;
  const half = Math.floor(total / 2);
  return supply === "water" ? total - half : half;
}
export const farmOutputCapacity = (farm: IndustrialFarm) => installedFarmPorts(farm.structure)?.output ?? 64 * (farm.tier + 1) ** 2;
export const farmItemPort = (key: string) => key === FARM_SEED_PORT ? "seed" : key === FARM_SUBSOIL_PORT ? "subsoil" : undefined;
export function addFarmItem(farm: IndustrialFarm, key: "seed" | "subsoil", incoming: Stack) {
  if (!farm.built || farm.mode !== "input" || incoming.resource.kind !== "item") return;
  const seed = industrialSeed(key === "seed" ? incoming : farm.seed ?? incoming);
  if (!seed || farmSeedTier(seed.crop) > farm.tier) return;
  if (key === "subsoil" && (!farm.seed || !matchingBlock(farmSubsoil(seed.crop), incoming.resource.id))) return;
  const stack = key === "seed" ? seed.stack : incoming;
  const current = farm[key];
  if (current && !sameItem(current, stack)) return;
  const count = Math.min(incoming.count, farmCapacity(farm.tier) - (current?.count ?? 0));
  if (count <= 0) return;
  const outputs = key === "seed" && !current ? { ...farm.outputs } : farm.outputs;
  if (outputs !== farm.outputs)
    for (const { id } of expectedCropDrops(seed.crop, 1, 1)) outputs[id] ??= { count: 0, carry: 0 };
  return { count, farm: { ...farm, [key]: { ...stack, count: (current?.count ?? 0) + count }, outputs } };
}
export function farmInputCount(farm: IndustrialFarm, key: string) {
  return Object.entries(farm.inputs).reduce((sum, [id, count]) => sum + (fluidPotency[id]?.[0] === key ? count : 0), 0);
}
function validSettings(value: FarmSettings) {
  if (!value || !whole(value.tier, 2, 13) || !whole(value.energyTier, 0, 13) || !value.units) return false;
  const u = value.units;
  return FARM_UNITS.every((key) => whole(u[key], 0, 12)) &&
    FARM_UNITS.reduce((sum, key) => sum + u[key], 0) <= value.tier - 1 &&
    u.fertilizerunit <= 1 && u.advancedharvestingunit <= 2 && u.environmentalenhancementunit <= 2 &&
    u.overclockedgrowthaccelerationunit <= 1 &&
    (!u.overclockedgrowthaccelerationunit || (value.tier >= 7 && !u.growthaccelerationunit));
}

const gt = (meta: number) => "gregtech:gt.blockmachines@" + meta;
export function farmParts(farm: FarmSettings) {
  const slices = farm.tier - 1;
  const tier = farm.energyTier;
  const glassTier = Math.max(3, tier);
  const glass = glassTier === 3 ? "bartworks:bw_tieredglass" : "bartworks:bw_tieredglass@" + (glassTier - 3);
  const upgrades = FARM_UNITS.reduce((sum, key) => sum + farm.units[key], 0);
  const part = (id: string, label: string, count: number) => ({ id, label, count });
  return [
    part("cropsnh:cropsnh.casings1", "砖砌农业机械方块", 24 + 2 * slices),
    part("cropsnh:cropsnh.seedbed@" + farm.tier, "苗床 · " + TIER_NAMES[farm.tier], 3 * slices),
    part(glass, "硼玻璃", 4 * slices),
    part("gregtech:gt.blockframes@809", "木框架", slices - upgrades),
    part(gt(tier < 10 ? 40 + tier : 11300 + tier - 10), "能源仓 · " + TIER_NAMES[tier], 1),
    part(gt(52), "流体输入仓", 1), part(gt(72), "物品输入总线", 1),
    part(gt(82), "物品输出总线", 1), part(gt(90), "维护仓", 1),
    ...FARM_UNITS.map((key) => part("cropsnh:cropsnh." + key + "@" + farm.tier, farmUnitLabels[key], farm.units[key])),
  ].filter(({ count }) => count > 0);
}
export const farmUnitLabels: Record<Unit, string> = {
  growthaccelerationunit: "生长加速模块", fertilizerunit: "施肥模块", advancedharvestingunit: "进阶收获模块",
  environmentalenhancementunit: "环境优化单元", overclockedgrowthaccelerationunit: "超频生长加速模块",
};

export function farmPower(farm: IndustrialFarm) {
  const tier = farm.debugEnergyTier ?? farm.energyTier;
  const u = farm.units;
  const ports = installedFarmPorts(farm.structure);
  const amps = farm.debugEnergyAmps ?? ports?.amps ?? 2;
  const available = VOLTAGES[tier] * amps;
  const base = Math.floor(VOLTAGES[farm.tier] * 30 / 32);
  const draw = base + Math.floor(base * u.growthaccelerationunit * 1.25) +
    Math.floor(base * (u.environmentalenhancementunit + u.fertilizerunit + u.advancedharvestingunit) * 0.5);
  const overclocks = u.overclockedgrowthaccelerationunit && available >= draw
    ? Math.floor(Math.log(available / draw) / Math.log(4)) : 0;
  return { tier, amps, capacity: ports?.energy ?? VOLTAGES[farm.energyTier] * 400, stored: farm.stored, reserve: 0,
    active: farm.built, draw: draw * 4 ** overclocks, overclocks, available };
}

export function farmStructureCapacityError(farm: IndustrialFarm) {
  const supplies = new Set(Object.values(fluidPotency).map(([supply]) => supply));
  if ([...supplies].some(supply => farmInputCount(farm, supply) > farmFluidCapacity(farm, supply)) ||
    Object.values(farm.outputs).some(({ count }) => count > farmOutputCapacity(farm)))
    return "更换后的仓室容量不足，请先取出部分缓存";
}

const biomeTags = ["", "HOT", "COLD", "SPARSE", "DENSE", "WET", "DRY", "SAVANNA", "CONIFEROUS", "JUNGLE",
  "SPOOKY", "DEAD", "LUSH", "NETHER", "END", "MUSHROOM", "MAGICAL", "OCEAN", "RIVER", "MESA", "FOREST",
  "PLAINS", "MOUNTAIN", "HILLS", "SWAMP", "SANDY", "SNOWY", "WASTELAND", "BEACH"];
function moduleTag(stack: Stack | null) {
  const meta = /^cropsnh:environmentalmodule@(\d+)$/.exec(stack?.resource.id ?? "")?.[1];
  return meta ? biomeTags[Number(meta)] : undefined;
}
export function farmRates(farm: IndustrialFarm, fertilized: boolean) {
  const seed = farm.seed && industrialSeed(farm.seed);
  if (!seed) return [];
  const stats = cropRows[seed.crop];
  if (!stats) return [];
  const [cropTier, growthPoints,, growthMultiplier] = stats as [number, number, number, number, boolean, boolean];
  const liked = cropDetails[seed.crop]?.[2] ?? [];
  const tags = new Set(farm.modules.map(moduleTag).filter((tag) => tag && liked.includes(tag)));
  const nutrient = 17 + (fertilized ? 10 : 0) + Math.min(2, tags.size) * 14;
  const diff = nutrient * 5 - cropTier * 10;
  const growth = Math.trunc(Math.max(0, Math.trunc((6 + seed.stats[0]) * (100 + (diff >= 0 ? diff : 4 * diff)) / 100)) * growthMultiplier);
  if (!growth) return [];
  const u = farm.units;
  const progress = 100 / 256 / Math.ceil(growthPoints / growth) *
    (1 + u.growthaccelerationunit) * (1 + 0.5 * u.fertilizerunit) * 2 ** farmPower(farm).overclocks;
  const harvest = (1 + farm.tier * 0.2 + u.fertilizerunit * 0.5) * (1 + u.advancedharvestingunit * 0.2);
  const drops = new Map<string, number>();
  for (const { id, amount } of expectedCropDrops(seed.crop, seed.stats[1], harvest))
    drops.set(id, (drops.get(id) ?? 0) + amount * progress * seed.stack.count);
  return [...drops].map(([id, amount]) => ({ id, amount }));
}

function fluidUse(farm: IndustrialFarm, supply: CropSupply, needed: number) {
  const used: Record<string, number> = {};
  for (const [id, count] of Object.entries(farm.inputs)) {
    const entry = fluidPotency[id];
    if (entry?.[0] !== supply) continue;
    if (supply === "fertilizer" && farm.units.fertilizerunit && id !== fluids.enriched.id) continue;
    const potency = supply === "fertilizer" && farm.units.fertilizerunit ? 1 : entry[1];
    const spend = Math.min(count, Math.ceil(needed / potency));
    if (spend) used[id] = spend;
    needed -= spend * potency;
    if (needed <= 0) return used;
  }
}

export function farmCycle(farm: IndustrialFarm) {
  if (!farm.built || farm.mode !== "farm") return { problem: farm.built ? "等待操作" : "等待搭建" } as const;
  const seed = farm.seed && industrialSeed(farm.seed);
  if (!seed) return { problem: "缺少种子" } as const;
  if (farmSeedTier(seed.crop) > farm.tier) return { problem: "苗床等级不足" } as const;
  const soils = farmSubsoil(seed.crop);
  if (soils.length && (!matchingBlock(soils, farm.subsoil?.resource.id) || (farm.subsoil?.count ?? 0) < seed.stack.count))
    return { problem: "底土不匹配或数量不足" } as const;
  const power = farmPower(farm);
  if (power.draw > power.available) return { problem: "能源仓功率不足" } as const;
  const potency = Math.ceil(farmCapacity(farm.tier) * 100 / 256) * 2 ** power.overclocks;
  const water = fluidUse(farm, "water", potency);
  if (!water) return { problem: "缺少水" } as const;
  const fertilizer = fluidUse(farm, "fertilizer", potency);
  if (farm.units.fertilizerunit && !fertilizer) return { problem: "缺少富集肥料" } as const;
  const drops = farmRates(farm, !!fertilizer);
  if (!drops.length) return { problem: "当前环境无法生长" } as const;
  const outputs = { ...farm.outputs };
  for (const { id, amount } of drops) {
    const slot = outputs[id] ?? { count: 0, carry: 0 };
    const produced = slot.carry + amount;
    const count = slot.count + Math.floor(produced);
    if (count > farmOutputCapacity(farm)) return { problem: "输出槽已满" } as const;
    outputs[id] = { count, carry: produced % 1 };
  }
  return { problem: "", outputs, fluids: { ...water, ...fertilizer }, draw: power.draw };
}

export function advanceIndustrialFarm(farm: IndustrialFarm, dt: number) {
  if (!farm.seed) {
    const outputs = Object.entries(farm.outputs);
    if (outputs.some(([, slot]) => !slot.count))
      return { ...farm, outputs: Object.fromEntries(outputs.filter(([, slot]) => slot.count > 0)) };
    return farm;
  }
  const cycle = farmCycle(farm);
  if (cycle.problem || !cycle.outputs || !cycle.fluids) return farm;
  const elapsed = Math.min(FARM_CYCLE, farm.elapsed + dt);
  const energy = (elapsed - farm.elapsed) * cycle.draw * 20;
  if (farm.stored + 1e-6 < energy) return farm;
  const stored = Math.max(0, farm.stored - energy);
  if (elapsed < FARM_CYCLE) return { ...farm, stored, elapsed };
  const inputs = { ...farm.inputs };
  for (const [id, count] of Object.entries(cycle.fluids)) inputs[id] -= count;
  return { ...farm, stored, elapsed: 0, inputs, outputs: cycle.outputs };
}

export function editIndustrialFarm(farm: IndustrialFarm, bag: Inventory, edit: FarmAction): { farm: IndustrialFarm; inventory: Inventory } | undefined {
  if (edit.action === "configure") {
    if (farm.built || farm.submitted || !validSettings(edit.settings)) return;
    const { tier, energyTier, units } = edit.settings;
    return { farm: { ...farm, tier, energyTier, units: { ...units } }, inventory: bag };
  }
  if (edit.action === "build") {
    if (farm.built) return;
    if (isDebugMode()) return { farm: { ...farm, built: true, paidParts: farm.paidParts ?? farm.submitted, submitted: undefined }, inventory: bag };
    const slots = bag.slots.slice();
    const submitted = { ...farm.submitted };
    let moved = 0;
    let complete = true;
    for (const part of farmParts(farm)) {
      let needed = part.count - (submitted[part.id] ?? 0);
      for (let index = 0; index < slots.length && needed; index++) {
        const stack = slots[index];
        if (!stack || !matchingBlock([part.id], stack.resource.id)) continue;
        const count = Math.min(needed, stack.count);
        needed -= count;
        moved += count;
        submitted[part.id] = (submitted[part.id] ?? 0) + count;
        slots[index] = count === stack.count ? null : { ...stack, count: stack.count - count };
      }
      if (needed) complete = false;
    }
    if (!moved) return;
    return { farm: { ...farm, built: complete, paidParts: submitted, submitted: complete ? undefined : submitted }, inventory: { ...bag, slots } };
  }
  if (!farm.built) return;
  if (edit.action === "tune-power") {
    if (!isDebugMode()) return;
    if (edit.part === "tier" && (edit.value === undefined || whole(edit.value, 0, 13)))
      return { farm: { ...farm, debugEnergyTier: edit.value }, inventory: bag };
    if (edit.part === "amps" && (edit.value === undefined || whole(edit.value, 1, MAX_MACHINE_AMPS)))
      return { farm: { ...farm, debugEnergyAmps: edit.value }, inventory: bag };
    return;
  }
  if (edit.action === "clear-fluid-input") {
    return { farm: Object.keys(farm.inputs).length ? { ...farm, inputs: {} } : farm, inventory: bag };
  }
  if (edit.action === "pin-mode" || edit.action === "pin-clear-fluid") {
    if (typeof edit.pinned !== "boolean") return;
    const field = edit.action === "pin-mode" ? "modePinned" : "clearFluidPinned";
    return { farm: { ...farm, [field]: edit.pinned || undefined }, inventory: bag };
  }
  if (edit.action === "mode") {
    if (!FARM_MODES.includes(edit.mode)) return;
    return { farm: { ...farm, mode: edit.mode, elapsed: 0 }, inventory: bag };
  }
  if (edit.action !== "slot" || !["seed", "subsoil", "module1", "module2"].includes(edit.slot)) return;
  const moduleIndex = edit.slot === "module1" ? 0 : edit.slot === "module2" ? 1 : -1;
  const key = edit.slot === "subsoil" ? "subsoil" : "seed";
  if (moduleIndex >= farm.units.environmentalenhancementunit || farm.mode === "farm") return;
  const current = moduleIndex >= 0 ? farm.modules[moduleIndex] : farm[key];
  const held = bag.held;
  const update = (slot: Stack | null) => {
    if (edit.slot === "seed" && !slot) return { ...farm, seed: null, elapsed: 0, outputs: {} };
    if (moduleIndex < 0) return { ...farm, [key]: slot };
    const modules = farm.modules.slice();
    modules[moduleIndex] = slot;
    return { ...farm, modules };
  };
  if (farm.mode === "output") {
    if (!current || (held && !sameItem(held, current))) return;
    const count = Math.min(edit.right ? 1 : current.count, 64 - (held?.count ?? 0));
    if (!count) return;
    return { farm: update(current.count > count ? { ...current, count: current.count - count } : null),
      inventory: { ...bag, held: { ...current, count: (held?.count ?? 0) + count } } };
  }
  if (!held) return;
  const result = moduleIndex < 0 ? addFarmItem(farm, key, { ...held, count: edit.right ? 1 : held.count }) :
    !current && moduleTag(held) ? { farm: update({ ...held, count: 1 }), count: 1 } : undefined;
  if (!result) return;
  const { count } = result;
  return { farm: result.farm,
    inventory: { ...bag, held: held.count > count ? { ...held, count: held.count - count } : null } };
}

export function validIndustrialFarm(value: unknown): value is IndustrialFarm {
  if (!value || typeof value !== "object") return false;
  const farm = value as IndustrialFarm;
  const stack = (item: Stack | null, limit: number) => item === null || (item &&
    whole(item.count, 1, limit) && item.resource?.kind === "item" && typeof item.resource.id === "string");
  return validSettings(farm) && typeof farm.built === "boolean" && FARM_MODES.includes(farm.mode) &&
    (farm.debugEnergyTier === undefined || whole(farm.debugEnergyTier, 0, 13)) &&
    (farm.debugEnergyAmps === undefined || whole(farm.debugEnergyAmps, 1, MAX_MACHINE_AMPS)) &&
    (farm.modePinned === undefined || typeof farm.modePinned === "boolean") &&
    (farm.clearFluidPinned === undefined || typeof farm.clearFluidPinned === "boolean") &&
    stack(farm.seed, farmCapacity(farm.tier)) && (!farm.seed || !!industrialSeed(farm.seed)) &&
    stack(farm.subsoil, farmCapacity(farm.tier)) && Array.isArray(farm.modules) &&
    farm.modules.length === 2 && farm.modules.every((item) => stack(item, 1) && (!item || moduleTag(item))) &&
    validMachinePayments(farm.paidParts) &&
    (farm.submitted === undefined || (!farm.built && farm.submitted && !Array.isArray(farm.submitted) &&
      Object.entries(farm.submitted).every(([id, count]) =>
        farmParts(farm).some((part) => part.id === id && whole(count, 1, part.count))))) &&
    Number.isFinite(farm.stored) && farm.stored >= 0 && farm.stored <= farmPower(farm).capacity &&
    Number.isFinite(farm.elapsed) && farm.elapsed >= 0 && farm.elapsed < FARM_CYCLE &&
    !!farm.inputs && !Array.isArray(farm.inputs) && Object.entries(farm.inputs).every(([id, count]) =>
      Object.hasOwn(fluidPotency, id) && whole(count, 0, farmFluidCapacity(farm))) &&
    !!farm.outputs && !Array.isArray(farm.outputs) && Object.entries(farm.outputs).every(([id, slot]) =>
      !!cropProduct(id) && !!slot && whole(slot.count, 0, farmOutputCapacity(farm)) &&
      Number.isFinite(slot.carry) && slot.carry >= 0 && slot.carry < 1);
}
