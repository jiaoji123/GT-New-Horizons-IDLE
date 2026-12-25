import { isLaunchPad, LAUNCH_FUELS, LAUNCH_TANK } from "../machines/rocket-launch";
import { rocketAirIntake } from "./rocket-air-intake";
import { advanceBatchEngine, advanceRocketWithIntake } from "./engine-runtime";
import { combustionEngineCycle } from "./planner/sources/engines";
import { sofcWarmupIncrement } from "./planner/sources/sofc";
import { resolvePowerResource } from "./planner/planner-data";
import { isSingleblockGenerator, magicEggs, rtgPellet, singleblockFuelTankCapacity, singleblockLiquidFuelValue, singleblockSolidFuelValue } from "./planner/sources/singleblocks";
import { BATCH_ENGINES, BUFFERED_COMBUSTION_ENGINES, modeledGenerator, setPlannerSetting } from "./source-settings";
import { ADVANCED_SOLAR_BOILER } from "./non-recipe-sources";
import { railcraftLayout, RAILCRAFT_BOILER_ID } from "./railcraft-structure";
import { generatorFlowFor } from "./generator";
import type { MachineNode } from "../machines/MachineCard";
import type { Stack } from "../../inventory/model";
import { chineseResourceName } from "../../localization/resource-names";
import { energyCapacity, TIER_NAMES, VOLTAGES } from "../energy/model";
import { sourceDynamoProblem, sourceInputEnergy, sourceOutputEnergy } from "../energy/power-devices";
import { meterResource } from "../overview/production-meter";
import { boilerFlowFor, defaultBoilerState } from "./boiler";
import { generatorResource, generatorSlotKey, nonRecipeEnergy, nonRecipeGenerator, type GeneratorFlow } from "./generator";

export const sourceSlotCapacity = (flow: GeneratorFlow) => flow.unit === "L" ? 64_000 : 64;
export function sourceInputCapacity(data: MachineNode["data"], flow: GeneratorFlow) {
  if (isLaunchPad(data.machineItemId)) return LAUNCH_TANK;
  if (flow.retained) return data.aePatterns?.copies ?? 1;
  if (flow.name === "Air" && data.nonRecipe?.sourceId === "large-rocket-engine") {
    const intake = rocketAirIntake(data);
    if (intake) return intake.capacity;
  }
  const info = data.nonRecipe;
  const tankCapacity = info && flow.unit === "L"
    ? singleblockFuelTankCapacity(info.sourceId, nonRecipeEnergy(info).tier)
    : undefined;
  return (tankCapacity ?? sourceSlotCapacity(flow)) * (data.aePatterns?.copies ?? 1);
}
export function sourceOutputCapacity(data: MachineNode["data"], flow: GeneratorFlow) {
  const info = data.nonRecipe;
  if (info?.sourceId === RAILCRAFT_BOILER_ID && info.settings?.firebox && flow.resource.id === "steam")
    return railcraftLayout(info.settings).steamCapacity * (data.aePatterns?.copies ?? 1);
  return sourceSlotCapacity(flow) * (data.aePatterns?.copies ?? 1);
}
const simpleSolarSettings = new WeakMap<NonNullable<MachineNode["data"]["nonRecipe"]>, NonNullable<MachineNode["data"]["nonRecipe"]>>();
const advancedSolarSettings = new WeakMap<NonNullable<MachineNode["data"]["nonRecipe"]>, NonNullable<MachineNode["data"]["nonRecipe"]>>();

function baseSourceFlows(data: MachineNode["data"]) {
  if (!data.nonRecipe) return;
  const boiler = boilerFlowFor(data.nonRecipe.sourceId, data.boilerFuel);
  if (data.nonRecipe.sourceId === "solar-boiler") {
    const info = sourceSettingsInfo(data);
    const model = info && modeledGenerator(info);
    if (model) return { inputs: model.inputs, outputs: model.outputs, eut: 0 };
  }
  const sharedFuelModel = ["small-coal-boiler", "large-coal-boiler", RAILCRAFT_BOILER_ID].includes(data.nonRecipe.sourceId);
  if (boiler && (sharedFuelModel || (!data.boilerFuel && Object.keys(data.nonRecipe.settings ?? {}).length))) {
    const info = sharedFuelModel ? sourceSettingsInfo(data) : data.nonRecipe;
    const model = info && modeledGenerator(info);
    if (model) return { inputs: model.inputs, outputs: model.outputs, eut: 0 };
  }
  if (boiler) return {
    inputs: boiler.inputs,
    outputs: boiler.outputs,
    eut: 0,
  };
  const generator = nonRecipeGenerator(data.nonRecipe);
  if (!generator) return;
  const legacyBolt = data.nonRecipe.sourceId === "naquadah-reactor" &&
    (data.boiler?.inputs?.["item:tconstruct:boltpart@1576"] ?? 0) > 0
    ? resolvePowerResource("Legacy Enriched Naquadah Bolt") : undefined;
  const inputs = legacyBolt ? generator.inputs.map((flow) => flow.name === "Enriched Naquadah Bolt (EV)"
    ? { ...flow, resource: legacyBolt } : flow) : generator.inputs;
  return { inputs, outputs: generator.outputs, eut: generator.euPerTick };
}

export function sourceFlows(data: MachineNode["data"]) {
  if (isLaunchPad(data.machineItemId) && !data.pendingConstruction) {
    const id = data.launchFuel ?? LAUNCH_FUELS[0];
    const resource = { id, kind: "fluid" as const };
    const name = chineseResourceName(resource) ?? id;
    return { inputs: [{ name, resource: { ...resource, displayName: name }, unit: "L" as const, perSecond: 200 }], outputs: [], eut: 0 };
  }
  const model = baseSourceFlows(data);
  const copies = data.aePatterns?.copies ?? 1;
  if (!model || copies === 1) return model;
  const scale = (flow: GeneratorFlow) => ({ ...flow, perSecond: flow.perSecond * copies });
  return { inputs: model.inputs.map(scale), outputs: model.outputs.map(scale), eut: model.eut * copies };
}

export function clearSourceSlot(data: MachineNode["data"], side: "inputs" | "outputs", key: string) {
  const state = data.boiler;
  if (data.pendingConstruction || data.awaitingDevice || !state?.[side]?.[key] ||
      !sourceFlows(data)?.[side].some((flow) => generatorSlotKey(flow.resource) === key)) return;
  const slots = { ...state[side] };
  delete slots[key];
  return { ...state, [side]: slots };
}

export function sourceSettingsInfo(data: MachineNode["data"]) {
  const info = data.nonRecipe;
  if (info?.sourceId === "solar-boiler") {
    const advanced = data.machineItemId === ADVANCED_SOLAR_BOILER;
    const cache = advanced ? advancedSolarSettings : simpleSolarSettings;
    const cached = cache.get(info);
    if (cached) return cached;
    const effective = { ...info, settings: { ...info.settings, model: advanced ? "steel" : "bronze", calcified: "0" } };
    cache.set(info, effective);
    return effective;
  }
  const legacy = data.boilerFuel;
  if (!info || !legacy) return info;
  return setPlannerSetting(info, legacy.kind === "solid" ? "solidFuel" : "liquidFuel", legacy.key)
    ?? setPlannerSetting(info, "fuel", legacy.key) ?? info;
}

export const STEAM_TURBINE_STEAM_ALIAS = "ic2steam";
export const isSteamTurbine = (data: MachineNode["data"]) => data.nonRecipe?.sourceId === "steam-turbine";
export function steamTurbineItem(tier: number) {
  return tier >= 1 && tier <= 3 && Number.isInteger(tier) ? "gregtech:gt.blockmachines@" + (1119 + tier) : undefined;
}
export function tuneSteamTurbine(data: MachineNode["data"], tier: number) {
  const machineItemId = steamTurbineItem(tier);
  if (!isSteamTurbine(data) || !data.nonRecipe || !machineItemId) return;
  const title = chineseResourceName({ kind: "item", id: machineItemId }) ?? data.title;
  const settings = { ...data.nonRecipe.settings };
  delete settings.tier;
  const nonRecipe = { ...data.nonRecipe, tier: TIER_NAMES[tier], settings };
  return { ...data, machineItemId, title, nonRecipe, energy: nonRecipeEnergy(nonRecipe, data.energy, data.aePatterns?.copies) };
}
export function configureSource(data: MachineNode["data"], key: string, value: string) {
  const info = data.nonRecipe;
  const existing = sourceSettingsInfo(data);
  if (!info || !existing || (isSingleblockGenerator(info.sourceId) && key === "tier")) return;
  if (info.sourceId === "solar-boiler" && key !== "waterKind") return;
  if (info.sourceId === "rtg" && key === "pellet" && value !== rtgPellet(info.settings?.pellet).key) {
    const copies = data.aePatterns?.copies ?? 1;
    const minOutput = 512 * copies + rtgPellet(info.settings?.pellet).euPerTick;
    if ((data.energy?.stored ?? 0) >= minOutput || (data.boiler?.fuelRemaining ?? 0) > 0) return;
  }
  const nonRecipe = setPlannerSetting(existing, key, value);
  if (!nonRecipe) return;
  const baseline = generatorFlowFor(info.sourceId, info.tier);
  const model = modeledGenerator(nonRecipe);
  if (baseline && !model) return;
  const boiler = data.boiler;
  if (info.sourceId === "solar-boiler") {
    delete nonRecipe.settings?.model;
    delete nonRecipe.settings?.calcified;
  }
  if (info.sourceId.startsWith("solid-oxide-fuel-cell-") && key === "fuel" &&
      value !== (info.settings?.fuel ?? "Benzene") && (boiler?.fuelRemaining ?? 0) > 0) return;
  const next = { ...data, nonRecipe, boilerFuel: undefined };
  if (!sourceSettingsFit(next)) return;
  const before = sourceFlows(data);
  const after = sourceFlows(next);
  const solidSignature = (flows: GeneratorFlow[] | undefined) =>
    (flows ?? []).filter((flow) => flow.unit === "item")
      .map((flow) => `${generatorSlotKey(flow.resource)}=${flow.perSecond}`).join("|");
  if (boiler && solidSignature(before?.inputs) !== solidSignature(after?.inputs)) {
    const oldFuel = before?.inputs.find((flow) => flow.unit === "item");
    if (oldFuel && boiler.fuelRemaining > 1e-9 &&
        singleblockSolidFuelValue(info.sourceId, oldFuel.name, TIER_NAMES[nonRecipeEnergy(info).tier]) !== undefined) return;
    next.boiler = { ...boiler, fuelRemaining: 0, fuelTotal: 0, magicAbsorbSeconds: undefined };
  }
  return next;
}

export function sourceSettingsFit(data: MachineNode["data"]) {
  const model = sourceFlows(data);
  return (["inputs", "outputs"] as const).every((side) => {
    const keys = new Set(model?.[side].map((flow) => generatorSlotKey(flow.resource)));
    return Object.entries(data.boiler?.[side] ?? {}).every(([key, count]) => count < 1e-9 || keys.has(key));
  });
}

export function transferSourceSlot(data: MachineNode["data"], side: "inputs" | "outputs", key: string, held: Stack | null, right: boolean) {
  const flow = sourceFlows(data)?.[side].find((entry) => generatorSlotKey(entry.resource) === key);
  if (!flow || flow.unit !== "item") return;
  const state = data.boiler ?? defaultBoilerState();
  const count = state[side]?.[key] ?? 0;
  const resource = generatorResource(flow);
  if (held && (held.resource.id !== resource.id || held.resource.kind !== resource.kind || held.chargeEU || held.wear)) return;
  if (held && side === "inputs") {
    const moved = Math.min(right ? 1 : held.count, Math.floor(sourceInputCapacity(data, flow) - count));
    if (moved <= 0) return;
    return { state: { ...state, inputs: { ...state.inputs, [key]: count + moved } },
      held: moved === held.count ? null : { ...held, count: held.count - moved } };
  }
  if (right) return;
  const whole = Math.floor(count + 1e-9);
  const moved = Math.min(whole, 64 - (held?.count ?? 0));
  if (moved <= 0) return;
  return { state: { ...state, [side]: { ...state[side], [key]: Math.max(0, count - moved) } },
    held: { resource, count: (held?.count ?? 0) + moved } };
}

function advanceFluidFuel(
  node: MachineNode, flow: GeneratorFlow, dt: number, litersPerOperation: number, energyPerOperation: number,
): MachineNode {
  if (energyPerOperation <= 0) return node;
  const state = node.data.boiler ?? defaultBoilerState();
  const energy = sourceOutputEnergy(node.data);
  const key = generatorSlotKey(flow.resource);
  const available = state.inputs?.[key] ?? 0;
  // GT5U checks every ten ticks and burns whole operations until fuel or room runs out.
  const interval = 0.5;
  const operations = Math.floor(Math.min(available / litersPerOperation,
    (energyCapacity(energy) - energy.stored) / energyPerOperation));
  if (operations <= 0 || !(dt > 0)) return node;
  const elapsed = (state.fluidBurnSeconds ?? state.steamBurnSeconds ?? 0) + dt;
  if (elapsed + 1e-9 < interval)
    return { ...node, data: { ...node.data, boiler: { ...state, fluidBurnSeconds: elapsed, steamBurnSeconds: undefined } } };

  const consumed = operations * litersPerOperation;
  const measured = meterResource(node, "input", flow.resource.kind, flow.resource.id, consumed);
  return { ...measured, data: { ...measured.data,
    boiler: { ...state, steamBurnSeconds: undefined,
      fluidBurnSeconds: Math.max(0, elapsed - Math.floor((elapsed + 1e-9) / interval) * interval),
      inputs: { ...state.inputs, [key]: available - consumed } },
    energy: { ...energy, stored: energy.stored + energyPerOperation * operations },
  } };
}

function advanceSolidGenerator(
  node: MachineNode, fuel: GeneratorFlow, returns: GeneratorFlow[], dt: number, value: number, voltage?: number,
): MachineNode {
  const state = node.data.boiler ?? defaultBoilerState();
  const energy = sourceOutputEnergy(node.data);
  const copies = node.data.aePatterns?.copies ?? 1;
  // Older cards already consumed an item and stored the unspent burn in seconds.
  const legacyCredit = state.fuelTotal > 0 ? Math.round(value * state.fuelRemaining / state.fuelTotal) : 0;
  const stored = energy.stored + legacyCredit;
  const key = generatorSlotKey(fuel.resource);
  const available = state.inputs?.[key] ?? 0;
  const threshold = 20 * (voltage ?? VOLTAGES[energy.tier]) + 512;
  const eligible = Math.min(copies, Math.floor(available), Math.max(0, Math.ceil((threshold * copies - stored) / threshold)));
  const quantities = returns.map((flow) => {
    const key = generatorSlotKey(flow.resource);
    const count = Math.round(flow.perSecond / fuel.perSecond);
    const existing = state.outputs?.[key] ?? 0;
    return { flow, key, count, existing, room: count > 0
      ? Math.floor((sourceOutputCapacity(node.data, flow) - existing) / count) : Infinity };
  });
  const batch = Math.max(0, Math.min(eligible, ...quantities.map(({ room }) => room)));
  const elapsed = (state.fluidBurnSeconds ?? 0) + dt;
  const burned = elapsed + 1e-9 >= 0.5 ? batch : 0;
  if (!batch && !legacyCredit) return node;
  let measured = node;
  const outputs = { ...state.outputs };
  if (burned) {
    measured = meterResource(measured, "input", fuel.resource.kind, fuel.resource.id, burned);
    for (const { flow, key, count, existing } of quantities) {
      const amount = count * burned;
      outputs[key] = existing + amount;
      measured = meterResource(measured, "output", flow.resource.kind, flow.resource.id, amount);
    }
  }
  const charge = stored + burned * value;
  return { ...measured, data: { ...measured.data,
    boiler: { ...state, fuelRemaining: 0, fuelTotal: 0,
      fluidBurnSeconds: batch ? Math.max(0, elapsed - Math.floor((elapsed + 1e-9) / 0.5) * 0.5) : state.fluidBurnSeconds,
      inputs: burned ? { ...state.inputs, [key]: available - burned } : state.inputs, outputs },
    energy: { ...energy, stored: charge, hatchCapacity: Math.max(energyCapacity(energy), charge) },
  } };
}

function advanceMagicEgg(node: MachineNode, flow: GeneratorFlow, dt: number): MachineNode {
  const egg = magicEggs.find(({ id }) => id === flow.resource.id);
  const state = node.data.boiler;
  const key = generatorSlotKey(flow.resource);
  const installed = Math.min(node.data.aePatterns?.copies ?? 1, Math.floor(state?.inputs?.[key] ?? 0));
  if (!egg || !state || !installed || !(dt > 0)) return node;
  const energy = sourceOutputEnergy(node.data);
  const capacity = energyCapacity(energy);
  if (energy.stored >= capacity) return node;
  const interval = Math.max(1, Math.floor(egg.eu / (2 * VOLTAGES[energy.tier]))) / 20;
  const elapsed = (state.magicAbsorbSeconds ?? 0) + dt;
  const cycles = Math.floor((elapsed + 1e-9) / interval);
  return { ...node, data: { ...node.data,
    boiler: { ...state, magicAbsorbSeconds: Math.max(0, elapsed - cycles * interval) },
    ...(cycles ? { energy: { ...energy, stored: Math.min(capacity, energy.stored + cycles * egg.eu * installed) } } : {}),
  } };
}

function advanceFuelCell(
  node: MachineNode, model: NonNullable<ReturnType<typeof sourceFlows>>, dt: number, increment: number,
): MachineNode {
  const energy = sourceOutputEnergy(node.data);
  if (energy.amps === 0 || !(dt > 0)) return node;
  const state = node.data.boiler ?? defaultBoilerState();
  const inputs = { ...state.inputs };
  const outputs = { ...state.outputs };
  let efficiency = state.sofcWarmup ?? 0;
  let remaining = state.sofcWarmup === undefined ? 0 : state.fuelRemaining;
  let stored = energy.stored;
  let measured = node;

  while (dt > 1e-9) {
    if (remaining <= 1e-9) {
      if (!model.inputs.length || model.inputs.some((flow) =>
        (inputs[generatorSlotKey(flow.resource)] ?? 0) < flow.perSecond)) {
        if (!efficiency && measured === node && stored === energy.stored && !state.fuelRemaining) return node;
        efficiency = 0;
        remaining = 0;
        break;
      }
      for (const flow of model.inputs) {
        const key = generatorSlotKey(flow.resource);
        inputs[key] -= flow.perSecond;
        measured = meterResource(measured, "input", flow.resource.kind, flow.resource.id, flow.perSecond);
      }
      if (efficiency === 10_000) {
        for (const flow of model.outputs) {
          const key = generatorSlotKey(flow.resource);
          const count = outputs[key] ?? 0;
          const produced = Math.max(0, Math.min(flow.perSecond, sourceOutputCapacity(node.data, flow) - count));
          outputs[key] = count + produced;
          measured = meterResource(measured, "output", flow.resource.kind, flow.resource.id, produced);
        }
      }
      remaining = 1;
    }
    const work = Math.min(dt, remaining);
    const output = Math.floor(model.eut * efficiency / 10_000);
    stored = Math.min(energyCapacity(energy), stored + output * 20 * work);
    remaining -= work;
    dt -= work;
    if (remaining <= 1e-9) {
      remaining = 0;
      efficiency = Math.min(10_000, efficiency + increment);
    }
  }

  return { ...measured, data: { ...measured.data, energy: { ...energy, stored },
    boiler: { ...state, inputs, outputs, sofcWarmup: efficiency,
      fuelRemaining: remaining, fuelTotal: remaining > 0 ? 1 : 0 },
  } };
}

function advanceCombustionEngine(
  node: MachineNode, model: NonNullable<ReturnType<typeof sourceFlows>>,
  rule: NonNullable<ReturnType<typeof combustionEngineCycle>>, dt: number,
): MachineNode {
  const energy = sourceOutputEnergy(node.data);
  if (energy.amps === 0 || !(dt > 0)) return node;
  const fuel = model.inputs[0];
  const lube = model.inputs.find(({ name }) => name === "Lubricant");
  const booster = model.inputs.find(({ name }) => name === rule.booster);
  if (!fuel || !lube) return node;
  const copies = node.data.aePatterns?.copies ?? 1;
  const state = node.data.boiler ?? defaultBoilerState();
  const inputs = { ...state.inputs };
  const engine = { ...(state.engine ?? { ticks: 0, efficiency: 0, elapsed: 0, boosted: false }) };
  let stored = energy.stored;
  let measured = node;
  const read = (flow: GeneratorFlow) => inputs[generatorSlotKey(flow.resource)] ?? 0;
  const spend = (flow: GeneratorFlow, amount: number) => {
    if (!amount) return;
    inputs[generatorSlotKey(flow.resource)] = read(flow) - amount;
    measured = meterResource(measured, "input", flow.resource.kind, flow.resource.id, amount);
  };
  const elapsed = engine.elapsed + dt;
  const ticks = Math.floor((elapsed + 1e-9) * 20);
  engine.elapsed = Math.max(0, elapsed - ticks / 20);
  for (let tick = 0; tick < ticks; tick++) {
    const boosterUsed = rule.boosterPerTick * copies;
    const boost = !!booster && read(booster) >= boosterUsed;
    const fuelBoost = rule.meterCurrentBoost ? boost : engine.boosted;
    const fuelUsed = (Math.floor((fuelBoost ? 2 : 1) * rule.baseOutput / rule.value) +
      (fuelBoost && rule.extraLitreChance > 0 && Math.random() < rule.extraLitreChance ? 1 : 0)) * copies;
    const lubricantReserve = (boost ? 2 : 1) * copies;
    const lubricant = engine.ticks % 72 === 0 ? lubricantReserve : 0;
    const requiredLubricant = rule.meterCurrentBoost ? lubricantReserve : lubricant;
    if ((!rule.meterCurrentBoost && !boost && rule.value > rule.baseOutput) || read(fuel) < fuelUsed ||
        (!fuelUsed && !read(fuel)) || read(lube) < requiredLubricant) {
      engine.ticks = 0;
      engine.efficiency = 0;
      engine.boosted = false;
      break;
    }
    spend(fuel, fuelUsed);
    spend(lube, lubricant);
    if (boost && booster) spend(booster, boosterUsed);
    engine.boosted = boost;
    const maxEfficiency = boost ? (rule.meterCurrentBoost ? 15_000 : 30_000) : 10_000;
    const baseOutput = boost && rule.meterCurrentBoost ? rule.baseOutput * 2 : rule.baseOutput;
    if (engine.efficiency >= 2000) {
      const produced = Math.floor(baseOutput * Math.min(maxEfficiency, engine.efficiency) / 10_000) * copies;
      stored = Math.min(energyCapacity(energy), stored + produced);
    }
    engine.efficiency = Math.min(maxEfficiency, engine.efficiency + rule.rise);
    engine.ticks = (engine.ticks + 1) % 1002;
  }
  const old = state.engine;
  if (measured === node && stored === energy.stored && old?.ticks === engine.ticks &&
      old.efficiency === engine.efficiency && old.elapsed === engine.elapsed && old.boosted === engine.boosted) return node;
  return { ...measured, data: { ...measured.data, energy: { ...energy, stored }, boiler: { ...state, inputs, engine } } };
}

export function sourcePause(data: MachineNode["data"], paused: boolean): Partial<MachineNode["data"]> {
  const patch = { nonRecipePaused: paused, powerShutdown: undefined };
  const id = data.nonRecipe?.sourceId;
  const boiler = data.boiler;
  if (!paused && id === "large-rocket-engine" && boiler?.engineCycle?.fault === "dynamo")
    return { ...patch, boiler: { ...boiler, engineCycle: undefined } };
  if (!paused || !boiler || !id) return patch;
  if (sofcWarmupIncrement(id) !== undefined) return {
    ...patch, boiler: { ...boiler, sofcWarmup: 0, fuelRemaining: 0, fuelTotal: 0 },
  };
  if (BUFFERED_COMBUSTION_ENGINES.has(id)) return { ...patch, boiler: { ...boiler, engine: undefined } };
  return patch;
}

export function advanceSourceBuffers(node: MachineNode, dt: number): MachineNode {
  if (!node.data.pendingConstruction && !node.data.awaitingDevice && node.data.nonRecipe &&
      BATCH_ENGINES.has(node.data.nonRecipe.sourceId)) {
    const model = sourceFlows(node.data);
    if (!model) return node;
    return node.data.nonRecipe.sourceId === "large-rocket-engine"
      ? advanceRocketWithIntake(node, model, dt)
      : advanceBatchEngine(node, model, dt);
  }
  if (node.data.nonRecipePaused || node.data.pendingConstruction || node.data.awaitingDevice || node.data.powerShutdown || !node.data.nonRecipe) return node;
  const sourceId = node.data.nonRecipe.sourceId;
  const model = sourceFlows(node.data);
  if (model && sourceDynamoProblem(node.data, model.eut)) return node;
  const engine = model?.inputs[0] && combustionEngineCycle(sourceId, model.inputs[0].name);
  if (engine && model) return advanceCombustionEngine(node, model, engine, dt);
  const warmup = sofcWarmupIncrement(sourceId);
  if (warmup !== undefined && model) return advanceFuelCell(node, model, dt, warmup);
  const retained = model?.inputs.find((flow) => flow.retained);
  if (sourceId === "magic-energy-absorber" && retained) return advanceMagicEgg(node, retained, dt);
  if (isSteamTurbine(node.data)) {
    const steam = model?.inputs.find((flow) => flow.unit === "L" && flow.resource.id === "steam");
    return steam ? advanceFluidFuel(node, steam, dt, 6 + nonRecipeEnergy(node.data.nonRecipe).tier, 3) : node;
  }
  const fuel = model?.inputs.length === 1 && model.inputs[0].unit === "L" ? model.inputs[0] : undefined;
  if (fuel && singleblockFuelTankCapacity(sourceId, 1) !== undefined) {
    const tier = TIER_NAMES[nonRecipeEnergy(node.data.nonRecipe).tier];
    const value = singleblockLiquidFuelValue(sourceId, fuel.name, tier);
    if (value !== undefined) return advanceFluidFuel(node, fuel, dt, 1, value);
  }
  const solidFuel = model?.inputs.length === 1 && model.inputs[0].unit === "item" ? model.inputs[0] : undefined;
  if (model && solidFuel && sourceId === "rtg") {
    const pellet = rtgPellet(node.data.nonRecipe.settings?.pellet);
    return dt > 0 ? advanceSolidGenerator(node, solidFuel, [], dt, pellet.euPerPellet, pellet.euPerTick) : node;
  }
  if (model && solidFuel) {
    const tier = TIER_NAMES[nonRecipeEnergy(node.data.nonRecipe).tier];
    const value = singleblockSolidFuelValue(sourceId, solidFuel.name, tier);
    if (value && dt > 0) return advanceSolidGenerator(node, solidFuel, model.outputs, dt, value);
  }
  // A zero-output source must not burn fuel. Solar is the supported passive source.
  if (!model || (!model.outputs.length &&
      (model.eut <= 0 || (!model.inputs.length && sourceId !== "solar-panel")))) return node;
  const state = node.data.boiler ?? defaultBoilerState();
  const inputs = { ...state.inputs };
  const outputs = { ...state.outputs };
  const energy = model.eut > 0 ? sourceOutputEnergy(node.data) : undefined;
  if (energy?.amps === 0) return node;
  const consumption = model.eut < 0 ? sourceInputEnergy(node.data) : undefined;
  if (model.eut < 0 && !consumption) return node;
  const energyRate = model.eut * 20;
  let seconds = energy ? Math.min(dt, (energyCapacity(energy) - energy.stored) / energyRate) : dt;
  if (consumption) seconds = Math.min(seconds, consumption.stored / -energyRate);
  const solid = model.inputs.filter((flow) => flow.unit === "item" && flow.perSecond > 0);
  const fluids = model.inputs.filter((flow) => flow.unit === "L" && flow.perSecond > 0);
  for (const flow of fluids)
    seconds = Math.min(seconds, (inputs[generatorSlotKey(flow.resource)] ?? 0) / flow.perSecond);
  const wholeItemByproducts = solid.length === 1 && (
    sourceId === "combustion-generator" || sourceId === "naquadah-reactor" || sourceId === "magic-energy-converter");
  const byproductCount = (flow: GeneratorFlow) => wholeItemByproducts && flow.unit === "item"
    ? Math.round(flow.perSecond / solid[0].perSecond) : 0;
  for (const flow of model.outputs) {
    if (flow.perSecond <= 0 || byproductCount(flow)) continue;
    const key = generatorSlotKey(flow.resource);
    seconds = Math.min(seconds, (sourceOutputCapacity(node.data, flow) - (outputs[key] ?? 0)) / flow.perSecond);
  }
  // Track fuel in single-machine seconds so changing the stack size cannot create fuel.
  const copies = node.data.aePatterns?.copies ?? 1;
  let fuelRemaining = state.fuelRemaining;
  let fuelTotal = state.fuelTotal;
  let consumedSolids = 0;
  if (solid.length) {
    const cycle = Math.min(...solid.map(flow => copies / flow.perSecond));
    const availableInputs = solid.map(flow => Math.floor(inputs[generatorSlotKey(flow.resource)] ?? 0));
    const availableReturns = model.outputs.flatMap((flow) => {
      const count = byproductCount(flow);
      if (!count) return [];
      const room = sourceOutputCapacity(node.data, flow) - (outputs[generatorSlotKey(flow.resource)] ?? 0);
      return [Math.max(0, Math.floor(room / count))];
    });
    const available = Math.min(...availableInputs, ...availableReturns);
    seconds = Math.min(seconds, (fuelRemaining + available * cycle) / copies);
    if (seconds > 1e-9) {
      const work = seconds * copies;
      consumedSolids = Math.min(available, Math.max(0, Math.ceil((work - fuelRemaining) / cycle - 1e-9)));
      fuelRemaining = Math.max(0, fuelRemaining + consumedSolids * cycle - work);
      if (consumedSolids) fuelTotal = cycle;
    }
  }
  if (seconds <= 1e-9) return node;
  let measured = node;
  for (const flow of model.inputs) {
    const key = generatorSlotKey(flow.resource);
    const amount = flow.unit === "item" ? (flow.perSecond > 0 ? consumedSolids : 0) : seconds * flow.perSecond;
    if (amount <= 0) continue;
    inputs[key] = Math.max(0, (inputs[key] ?? 0) - amount);
    measured = meterResource(measured, "input", flow.resource.kind, flow.resource.id, amount);
  }
  for (const flow of model.outputs) {
    const key = generatorSlotKey(flow.resource);
    const count = byproductCount(flow);
    const amount = count ? consumedSolids * count : seconds * flow.perSecond;
    if (amount <= 0) continue;
    outputs[key] = Math.min(sourceOutputCapacity(node.data, flow), (outputs[key] ?? 0) + amount);
    measured = meterResource(measured, "output", flow.resource.kind, flow.resource.id, amount);
  }
  return { ...measured, data: { ...node.data,
    boiler: { ...state, inputs, outputs, waterDebt: 0, fuelTotal, fuelRemaining: solid.length ? fuelRemaining : 0 },
    ...(energy ? { energy: { ...energy, stored: Math.min(energyCapacity(energy), energy.stored + seconds * energyRate) } }
      : consumption ? { energy: { ...consumption, stored: Math.max(0, consumption.stored + seconds * energyRate) } } : {}),
  } };
}
