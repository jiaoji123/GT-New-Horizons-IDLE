import handlers from "./machine-rule-handlers.json";
import catalog from "./electric-machines.json";
import type { Recipe } from "../../recipes/types";
import type { EnergyState } from "./model";
import { applyMachineHandlerToRecipe, getMachineBehaviour, getMachineStructuralParallels,
  getMachineTableControls, getNodePowerReport, getOverclockedRecipeStats } from "./original-machine-math";
import { getEffectiveVoltageOrdinal, getHeatDiscountMultiplier, getMachineDurationMultiplier,
  getMachineEutMultiplier, getNodeRunTier, getRecipeCoilTierControl } from "./original-machine-math";

interface Handler { id: string; label: string; machineType: string; kind: string; minimumTier?: string;
  machineConfigControls?: Array<{ id: string; minimumKey: string; defaultKey?: string; tiers: Array<{ key: string; heat?: number; resource: { id: string } }> }> }
const byId = handlers as unknown as Record<string, Handler>;
const definitions = new Map(catalog.machines.map(m => [m.itemId, m]));
const tiers = ["ULV", "LV", "MV", "HV", "EV", "IV", "LuV", "ZPM", "UV", "UHV", "UEV", "UIV", "UMV", "UXV", "MAX"];
const coilMetas = [0, 1, 2, 3, 4, 9, 5, 6, 10, 7, 8, 11, 12, 13];
const coilKeys = ["cupronickel", "kanthal", "nichrome", "tpv", "hss_g", "hss_s", "naquadah", "naquadah_alloy", "trinium", "electrum_flux", "awakened_draconium", "infinity", "hypogen", "eternal"];
const coilControl = { id: "heatingCoil", label: "Heating Coil", minimumKey: coilKeys[0], defaultKey: coilKeys[0],
  tiers: coilMetas.map((meta, rank) => ({ key: coilKeys[rank], label: coilKeys[rank], heat: 1801 + rank * 900,
    resource: { kind: "item", id: "gregtech:gt.blockcasings5" + (meta ? "@" + meta : ""), amount: 1 } })) };
const structures = new WeakMap<EnergyState, Record<string, string>>();
export function bindRuleStructure(energy: EnergyState, structure?: Record<string, string>) {
  if (structure) structures.set(energy, structure);
  return energy;
}
export function carryRuleStructure(from: EnergyState, to: EnergyState) {
  return bindRuleStructure(to, structures.get(from));
}
export function machineRuleName(itemId?: string) { return byId[itemId ?? ""]?.machineType; }
export function machineRuleAmps(itemId?: string) { return getMachineBehaviour(machineRuleName(itemId))?.amperage ?? 1; }
export function machineRuleFullPool(itemId?: string) { return !!getMachineBehaviour(machineRuleName(itemId))?.fullPowerPool; }

const preparedCache = new WeakMap<Recipe, Map<string, ReturnType<typeof prepareUncached>>>();
function prepare(recipe: Recipe, itemId?: string) {
  const key = itemId ?? "";
  let entries = preparedCache.get(recipe);
  if (!entries) preparedCache.set(recipe, entries = new Map());
  if (entries.has(key)) return entries.get(key);
  const prepared = prepareUncached(recipe, itemId);
  if (entries.size >= 32) entries.clear();
  entries.set(key, prepared);
  return prepared;
}
function prepareUncached(recipe: Recipe, itemId?: string) {
  const definition = definitions.get(itemId ?? "");
  const h = byId[itemId ?? ""];
  if (!definition || !h) return;
  const recipeHandler = recipe.machineHandlers?.find(entry => entry.id === definition.familyId);
  const machineType = h.machineType;
  const sourceControls = h.machineConfigControls ?? [];
  const controls = sourceControls.some(c => c.id === "heatingCoil")
    ? sourceControls.map(c => c.id === "heatingCoil" ? { ...c, tiers: c.tiers.map(t => ({ ...t, heat: coilControl.tiers.find(coil => coil.resource.id === t.resource.id)?.heat ?? t.heat })) } : c)
    : [...sourceControls, coilControl];
  const handler = { ...h, ...recipeHandler, machineType, label: h.label, kind: definition.kind,
    minimumTier: recipeHandler?.minimumTier ?? h.minimumTier ?? recipe.minimumTier ?? "ULV", machineConfigControls: controls };
  const special = recipe.specialValue ?? recipe.metadata?.specialValue;
  return { ...recipe, minimumTier: recipe.minimumTier ?? "ULV",
    nei: { ...((recipe as Recipe & { nei?: object }).nei ?? {}), additionalInfo: typeof special === "number" ? ["Special Value: " + special] : (recipe as Recipe & { nei?: { additionalInfo?: string[] } }).nei?.additionalInfo ?? [] },
    machineHandlers: [handler], machineConfigControls: controls };
}
function nodeFor(recipe: Recipe, energy: EnergyState, itemId?: string, coilId?: string, runtimeParallels?: number) {
  const prepared = prepare(recipe, itemId);
  if (!prepared) return;
  const effective = applyMachineHandlerToRecipe(prepared, { machineHandlerId: definitions.get(itemId!)!.familyId });
  const controls = [...(byId[itemId!]?.machineConfigControls ?? []), ...getMachineTableControls(effective.machineType, prepared), coilControl];
  const structure = structures.get(energy) ?? {};
  const settings: Record<string, string> = {};
  for (const control of controls) {
    const selected = control.tiers.find(t => Object.values(structure).includes(t.resource.id) || t.resource.id === coilId);
    if (selected) settings[control.id] = selected.key;
  }
  const coil = controls.find(c => c.id === "heatingCoil")?.tiers.find(t => t.resource.id === coilId);
  return { recipe: prepared, effective, node: { machineHandlerId: definitions.get(itemId!)!.familyId,
    overclockTier: tiers[energy.tier], hatchVoltageTier: tiers[energy.tier], hatchAmps: energy.amps ?? 1,
    powerInputMode: "amps", machineConfigTiers: settings, coilTier: coil?.key ?? settings.heatingCoil,
    runtimeParallels } };
}
export function originalMachineBase(recipe: Recipe, itemId?: string) {
  const prepared = prepare(recipe, itemId);
  return prepared ? applyMachineHandlerToRecipe(prepared, { machineHandlerId: definitions.get(itemId!)!.familyId }) : undefined;
}
const runCache = new WeakMap<Recipe, Map<string, ReturnType<typeof uncachedRun>>>();
export function originalMachineRun(recipe: Recipe, energy: EnergyState, itemId?: string, coilId?: string, batches?: number) {
  const structure = structures.get(energy);
  const key = [itemId, energy.tier, energy.amps, coilId, batches, structure ? Object.values(structure).join(",") : ""].join("|");
  let entries = runCache.get(recipe);
  if (!entries) runCache.set(recipe, entries = new Map());
  if (entries.has(key)) return entries.get(key);
  const result = uncachedRun(recipe, energy, itemId, coilId, batches);
  if (entries.size >= 64) entries.clear();
  entries.set(key, result);
  return result;
}
function uncachedRun(recipe: Recipe, energy: EnergyState, itemId?: string, coilId?: string, batches?: number) {
  const at = nodeFor(recipe, energy, itemId, coilId, batches);
  if (!at) return;
  const { effective, node } = at;
  const blast = effective.machineType === "Electric Blast Furnace" || effective.machineType === "Blast Furnace" ? (() => {
    const tier = getNodeRunTier(effective, node);
    const ordinal = getEffectiveVoltageOrdinal(effective, node, tier);
    const coilHeat = getRecipeCoilTierControl(effective, node)?.current.heat ?? 0;
    const voltageBonus = Math.max(0, ordinal - 2) * 100;
    return { coilHeat, voltageBonus, heatDiscount: getHeatDiscountMultiplier(effective, node, tier, ordinal),
      eutMultiplier: getMachineEutMultiplier(effective, node), durationMultiplier: getMachineDurationMultiplier(effective, node),
      baseEut: Math.abs(effective.eut), baseTicks: effective.durationTicks };
  })() : undefined;
  return { stats: getOverclockedRecipeStats(at.recipe, at.node), report: getNodePowerReport(at.recipe, at.node),
    structural: getMachineStructuralParallels(effective, node), blast };
}
export function originalMachineLimit(recipe: Recipe, energy: EnergyState, itemId: string | undefined, coilId: string | undefined, copies = 1) {
  const at = originalMachineRun(recipe, energy, itemId, coilId);
  if (!at || at.report.state !== "ok") return at ? 0 : undefined;
  const native = Math.max(1, Math.floor(at.structural * copies));
  // The imported single-block report describes ONE physical machine, not the
  // stacked card. Its power pool must not cap the entire stack at one recipe.
  if (definitions.get(itemId ?? "")?.kind === "single") {
    const perMachine = Math.min(at.structural, Math.floor(at.report.poolEuT / Math.max(1, at.report.singleDrawEuT)));
    return Math.max(0, Math.floor(perMachine * copies));
  }
  const paid = Math.max(1, Math.min(native, Math.floor(at.report.poolEuT / Math.max(1, at.report.singleDrawEuT))));
  const full = originalMachineRun(recipe, energy, itemId, coilId, paid)!;
  const subTicks = definitions.get(itemId ?? "")?.kind === "multiblock" ? Math.max(1, Math.round(1 / full.stats.durationTicks)) : 1;
  return Math.min(Number.MAX_SAFE_INTEGER, paid * subTicks);
}
