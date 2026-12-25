/**
 * Steam boilers: they burn one whole item at a time and put out steam, not EU. The burn time is the item rate's
 * reciprocal. All inputs are supplied to the machine's own slots.
 */
import flows from "./power-flows.json";
import fuelTables from "./boiler-fuels.json";
import { generatorSlotKey, type GeneratorFlow } from "./generator";

export interface BoilerFuelOption {
  name: string;
  settings: { kind: "liquid" | "solid"; key: string };
  inputs: Array<{
    name: string;
    perSecond: number;
    unit: string;
    resource: { kind: string; id: string; displayName: string; iconPath?: string; translatedName?: string } | null;
  }>;
  outputs: BoilerFuelOption["inputs"];
}
export interface BoilerFuelSelection {
  kind: "liquid" | "solid";
  key: string;
}

export interface BoilerModel {
  inputs: GeneratorFlow[];
  steam: GeneratorFlow;
  water?: GeneratorFlow;
  fuel?: GeneratorFlow;
  outputs: GeneratorFlow[];
}

export interface BoilerState {
  /** Seconds of burn left on the item already taken. */
  fuelRemaining: number;
  /** Seconds one item burns for. */
  fuelTotal: number;
  /** Retained for compatibility with saves made before input buffers. */
  waterDebt: number;
  steamBurnSeconds?: number;
  fluidBurnSeconds?: number;
  airIntakeSeconds?: number;
  magicAbsorbSeconds?: number;
  engineCycle?: EngineCycleState;
  sofcWarmup?: number;
  engine?: { ticks: number; efficiency: number; elapsed: number; boosted: boolean };
  /** Steam and byproducts waiting for a wire. */
  inputs?: Record<string, number>;
  outputs: Record<string, number>;
}

const table = flows as Array<{
  euPerTick: number;
  inputs: Array<{
    name: string;
    perSecond: number;
    unit: string;
    resource: { kind: string; id: string; displayName: string; iconPath?: string } | null;
  }>;
  outputs: Array<{
    name: string;
    perSecond: number;
    unit: string;
    resource: { kind: string; id: string; displayName: string; iconPath?: string } | null;
  }>;
  id: string;
}>;

const toFlow = (flow: (typeof table)[number]["inputs"][number]): GeneratorFlow | undefined =>
  flow.resource
    ? {
        name: flow.name,
        perSecond: flow.perSecond,
        unit: flow.unit === "L" ? "L" : "item",
        resource: flow.resource,
      }
    : undefined;

export function boilerFlow(sourceId: string | undefined): BoilerModel | undefined {
  if (!sourceId) return;
  const entry = table.find((item) => item.id === sourceId);
  if (!entry || entry.euPerTick !== 0) return;
  return modelFromFlows(entry.inputs, entry.outputs);
}

function modelFromFlows(
  rawInputs: BoilerFuelOption["inputs"],
  rawOutputs: BoilerFuelOption["outputs"],
): BoilerModel | undefined {
  const outputs = rawOutputs.map(toFlow).filter((flow): flow is GeneratorFlow => !!flow);
  const steam = outputs.find((flow) => /steam/i.test(flow.name));
  if (!steam) return;
  const inputs = rawInputs.map(toFlow).filter((flow): flow is GeneratorFlow => !!flow);
  return {
    inputs,
    steam,
    water: inputs.find((flow) => /water/i.test(flow.name)),
    fuel: inputs.find((flow) => !/water/i.test(flow.name)),
    outputs,
  };
}

/** The liquid and solid fuel tables a large boiler offers, from the original Power Planner data. */
export function boilerFuelOptions(sourceId: string | undefined): {
  liquid: BoilerFuelOption[];
  solid: BoilerFuelOption[];
} {
  const entry = (
    fuelTables as Record<string, { liquid?: BoilerFuelOption[]; solid?: BoilerFuelOption[] }>
  )[sourceId ?? ""];
  return { liquid: entry?.liquid ?? [], solid: entry?.solid ?? [] };
}

export function boilerFlowFor(
  sourceId: string | undefined,
  selected: BoilerFuelSelection | undefined,
): BoilerModel | undefined {
  if (!sourceId) return;
  if (selected) {
    const option = boilerFuelOptions(sourceId)[selected.kind]?.find(
      (entry) => entry.settings.key === selected.key,
    );
    if (option) return modelFromFlows(option.inputs, option.outputs);
  }
  return boilerFlow(sourceId);
}

export const defaultBoilerState = (): BoilerState => ({
  fuelRemaining: 0,
  fuelTotal: 0,
  waterDebt: 0,
  outputs: {},
});

export const boilerSlotKey = generatorSlotKey;

export const ENGINE_FAULTS = {
  dynamo: "动力仓功率不足，已关机", "dynamo-warmup": "预热中 · 动力仓超限，本刻电量作废",
  output: "等待电量缓存腾出空间",
  fuel: "等待燃料", air: "空气不足", co2: "二氧化碳不足", residue: "有毒残渣超限", promoter: "助燃剂不足",
} as const;
export type EngineCycleState = {
  elapsed: number;
  runtime: number;
  left: number;
  heat: number;
  power: number;
  boosted: boolean;
  residue: number;
  factor: number;
  goal: number;
  fault?: keyof typeof ENGINE_FAULTS;
  generatedEUt?: number;
};
export function validEngineCycle(value: unknown): value is EngineCycleState {
  if (!value || typeof value !== "object") return false;
  const c = value as EngineCycleState;
  return Number.isFinite(c.elapsed) && c.elapsed >= 0 && c.elapsed < 0.05 &&
    [c.runtime, c.left, c.heat, c.power, c.residue, c.factor, c.goal].every(n => Number.isSafeInteger(n) && n >= 0) &&
    c.runtime < 1200 && c.left <= 240 && c.factor >= 500 && c.factor <= 1500 && c.goal >= 700 && c.goal <= 1300 &&
    (c.generatedEUt === undefined || (Number.isSafeInteger(c.generatedEUt) && c.generatedEUt >= 0)) &&
    typeof c.boosted === "boolean" && (c.fault === undefined || Object.hasOwn(ENGINE_FAULTS, c.fault));
}
