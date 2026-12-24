import { sofcWarmupIncrement } from "./planner/sources/sofc";
import { rtgPellet, singleblockFuelTankCapacity } from "./planner/sources/singleblocks";
import { energyCapacity, VOLTAGES, type EnergyState } from "../energy/model";
import { BATCH_ENGINES, BUFFERED_COMBUSTION_ENGINES, modeledGenerator } from "./source-settings";
import type { NonRecipeInfo } from "../machines/MachineCard";
/**
 * The non-recipe generators' power data: one fluid-input flow per source from the original project's power table.
 * A generator card reads its flow from here, draws the fluid straight out of the connected tank, and stores the EU it
 * makes in the same bottom buffer electric machines use.
 */
import { chineseResourceName } from "../../localization/resource-names";
import flows from "./power-flows.json";
import variants from "./power-variants.json";
import { TIERS } from "../../recipes/types";
import type { IndexedResource } from "../../items/types";

export interface GeneratorResource {
  kind: string;
  id: string;
  displayName: string;
  iconPath?: string;
  dominantColor?: string;
  translatedName?: string;
}
export interface GeneratorFlow {
  retained?: boolean;
  name: string;
  perSecond: number;
  unit: "L" | "item";
  resource: GeneratorResource;
}

export interface GeneratorModel {
  euPerTick: number;
  inputs: GeneratorFlow[];
  outputs: GeneratorFlow[];
}

const table = flows as Array<{
  id: string;
  euPerTick: number;
  inputs: Array<{
    name: string;
    perSecond: number;
    unit: string;
    resource: { kind: string; id: string; displayName: string } | null;
  }>;
  outputs: Array<{
    name: string;
    perSecond: number;
    unit: string;
    resource: { kind: string; id: string; displayName: string } | null;
  }>;
}>;

const withResource = (flow: (typeof table)[number]["inputs"][number]): GeneratorFlow | undefined =>
  flow.resource
    ? {
        name: flow.name,
        perSecond: flow.perSecond,
        unit: flow.unit === "L" ? "L" : "item",
        resource: flow.resource,
      }
    : undefined;

export function generatorFlow(sourceId: string | undefined): GeneratorModel | undefined {
  if (!sourceId) return;
  const entry = table.find((item) => item.id === sourceId);
  if (!entry) return;
  return modelOf(entry);
}

/** The same source at the tier of the machine card that was placed (Basic/Advanced/Turbo variants). */
export function generatorFlowFor(
  sourceId: string | undefined,
  tier: string | undefined,
): GeneratorModel | undefined {
  if (!sourceId) return;
  const variant = (
    variants as Record<
      string,
      Array<{
        tier: string;
        euPerTick: number;
        inputs: Array<{
          name: string;
          perSecond: number;
          unit: string;
          resource: GeneratorResource | null;
        }>;
        outputs: Array<{
          name: string;
          perSecond: number;
          unit: string;
          resource: GeneratorResource | null;
        }>;
      }>
    >
  )[sourceId]?.find((entry) => entry.tier === tier);
  if (variant)
    return {
      euPerTick: variant.euPerTick,
      inputs: variant.inputs
        .filter((flow) => !!flow.resource)
        .map((flow) => ({ ...flow, resource: flow.resource! }))
        .map((flow) => ({ ...flow, unit: flow.unit === "L" ? "L" : "item" })),
      outputs: variant.outputs
        .filter((flow) => !!flow.resource)
        .map((flow) => ({ ...flow, resource: flow.resource! }))
        .map((flow) => ({ ...flow, unit: flow.unit === "L" ? "L" : "item" })),
    };
  return generatorFlow(sourceId);
}

function modelOf(entry: (typeof table)[number]): GeneratorModel {
  return {
    euPerTick: entry.euPerTick,
    inputs: entry.inputs.map(withResource).filter((flow): flow is GeneratorFlow => !!flow),
    outputs: entry.outputs.map(withResource).filter((flow): flow is GeneratorFlow => !!flow),
  };
}

export const generatorSlotKey = (resource: { kind: string; id: string }) =>
  `${resource.kind}:${resource.id}`;

export const generatorResource = (flow: GeneratorFlow): IndexedResource => ({
  kind: flow.resource.kind,
  id: flow.resource.id,
  displayName: flow.resource.displayName,
  translatedName: flow.resource.translatedName ?? chineseResourceName(flow.resource),
  iconPath: flow.resource.iconPath,
  dominantColor: flow.resource.dominantColor,
  recipeCount: 0,
  amount: 1,
});

export function defaultGeneratorEnergy(tier: string | undefined) {
  const index = tier ? TIERS.indexOf(tier) : -1;
  return { tier: index >= 0 ? index : 1, stored: 0, amps: 1 };
}

const generatorCache = new WeakMap<NonRecipeInfo, { model?: GeneratorModel; tier?: string }>();

function generatorConfiguration(info: NonRecipeInfo) {
  const cached = generatorCache.get(info);
  if (cached) return cached;
  const baseline = generatorFlowFor(info.sourceId, info.tier);
  const physicalFuelTank = info.sourceId !== "steam-turbine" &&
    singleblockFuelTankCapacity(info.sourceId, 1) !== undefined;
  const solidElectrical = info.sourceId === "naquadah-reactor" || info.sourceId === "magic-energy-converter";
  const modeled = physicalFuelTank || solidElectrical || info.sourceId === "rtg" || sofcWarmupIncrement(info.sourceId) !== undefined || BUFFERED_COMBUSTION_ENGINES.has(info.sourceId) || BATCH_ENGINES.has(info.sourceId) ||
    (baseline && baseline.euPerTick !== 0 && Object.keys(info.settings ?? {}).length > 0)
    ? modeledGenerator(physicalFuelTank && !info.settings?.fuel && baseline?.inputs[0]
        ? { ...info, settings: { ...info.settings, fuel: baseline.inputs[0].name } }
        : info)
    : undefined;
  const configuredTier = info.settings?.tier;
  const panelTier = info.settings?.panel;
  const tier = info.sourceId === "solar-panel"
    ? (modeled && panelTier && TIERS.some((entry) => entry === panelTier) ? panelTier : "LV")
    : modeled && configuredTier && TIERS.some((entry) => entry === configuredTier)
      ? configuredTier : info.tier;
  const result = { model: modeled ?? baseline, tier };
  generatorCache.set(info, result);
  return result;
}

export function nonRecipeGenerator(info: NonRecipeInfo | undefined) {
  return info && generatorConfiguration(info).model;
}

// GTNH 2.9.0 MTEBasicGenerator: 80 voltage packets plus the 512 EU minimum.
export const STEAM_TURBINE_MINIMUM_EU = 512;

export function sourcePowerDemand(info?: NonRecipeInfo) {
  const model = nonRecipeGenerator(info);
  return model && model.euPerTick < 0 && model.outputs.length ? -model.euPerTick : 0;
}

export function nonRecipeEnergy(info?: NonRecipeInfo, saved?: EnergyState, copies = 1): EnergyState {
  const tier = info && generatorConfiguration(info).tier;
  const base = defaultGeneratorEnergy(tier);
  if (info?.sourceId === "magic-energy-absorber") {
    const stored = saved?.stored ?? 0;
    return { ...base, amps: copies, stored, hatchCapacity: Math.max(stored, (16_000 * VOLTAGES[base.tier] + 512) * copies) };
  }
  if (info?.sourceId === "rtg") {
    const voltage = rtgPellet(info.settings?.pellet).euPerTick;
    const tier = VOLTAGES.findIndex((rated) => rated >= voltage);
    const stored = saved?.stored ?? 0;
    return { tier, amps: copies, stored, hatchCapacity: Math.max(stored, (VOLTAGES[tier] * 80 + 512) * copies) };
  }
  if (info && (singleblockFuelTankCapacity(info.sourceId, base.tier) !== undefined ||
      info.sourceId === "naquadah-reactor" || info.sourceId === "magic-energy-converter")) {
    const packets = info.sourceId === "rocket-fuel-generator" ? 500 : 80;
    const nominalCapacity = (packets * VOLTAGES[base.tier] + STEAM_TURBINE_MINIMUM_EU) * copies;
    const stored = saved?.stored ?? 0;
    return { tier: base.tier, amps: copies, hatchCapacity: Math.max(nominalCapacity, stored), stored };
  }
  if (copies > 1) {
    const hatchCapacity = energyCapacity(base) * copies;
    return { ...base, amps: Math.max(copies, Math.ceil((nonRecipeGenerator(info)?.euPerTick ?? 0) * copies / VOLTAGES[base.tier])),
      hatchCapacity, stored: Math.min(saved?.stored ?? 0, hatchCapacity) };
  }
  if (!saved) return base;
  if (saved.tier === base.tier && saved.hatchCapacity === undefined) return saved;
  return { ...base, stored: Math.min(saved.stored, energyCapacity(base)) };
}
