import { dieselItemFuels } from "./planner/sources/singleblocks";
import { solidFuelByName } from "./solid-fuels";
import { buildPowerSettingsReader, type PowerSetting } from "./planner/types";
import { getPowerSource } from "./planner/registry";
import { resolvePowerResource } from "./planner/planner-data";
import type { NonRecipeInfo } from "../machines/MachineCard";
import type { GeneratorModel } from "./generator";
import { BOILER_LIQUIDS } from "./planner/sources/railcraft";
import { RAILCRAFT_BOILER_ID } from "./railcraft-structure";

export function normalizePowerSetting(setting: PowerSetting, value: string): string | undefined {
  if (setting.type === "select") return setting.options.some((option) => option.key === value) ? value : undefined;
  if (setting.type === "toggle") return value === "0" || value === "1" ? value : undefined;
  const numeric = value.trim() ? Number(value) : NaN;
  return Number.isFinite(numeric) ? String(Math.min(setting.max, Math.max(setting.min, numeric))) : undefined;
}

export function plannerSource(info: NonRecipeInfo) {
  const source = getPowerSource(info.sourceId === "factoryflow:water-tank" ? "railcraft-water-tank" : info.sourceId);
  const firebox = info.settings?.firebox;
  if (!source || info.sourceId !== RAILCRAFT_BOILER_ID || (firebox !== "liquid" && firebox !== "solid")) return source;
  return { ...source, settings: source.settings.map((setting) =>
    setting.id === "fuel" && setting.type === "select" ? {
      ...setting,
      defaultKey: firebox === "liquid" ? "Creosote Oil" : "Coal",
      options: setting.options.filter(({ key }) => BOILER_LIQUIDS.some((fuel) => fuel.name === key) === (firebox === "liquid")),
    } : setting) };
}

export function plannerModel(info: NonRecipeInfo) {
  const source = plannerSource(info);
  if (!source) return;
  const values = { tier: info.tier ?? "", ...info.settings };
  const read = buildPowerSettingsReader(source, values);
  return { source, read, model: source.compute(read) };
}

export const BUFFERED_COMBUSTION_ENGINES = new Set([
  "large-combustion-engine",
  "extreme-combustion-engine",
  "large-semifluid-generator",
]);

export const BATCH_ENGINES = new Set(["large-rocket-engine", "large-neutralization-engine", "universal-chemical-fuel-engine"]);

const runtimeModels = new WeakMap<NonRecipeInfo, GeneratorModel>();
export function modeledGenerator(info: NonRecipeInfo): GeneratorModel | undefined {
  const cached = runtimeModels.get(info);
  if (cached) return cached;
  const model = plannerModel(info)?.model;
  if (!model || !Number.isFinite(model.euPerTick)) return;
  const resolve = (lines: typeof model.inputs) => lines.filter((flow) => flow.perSecond > 0 || flow.retained).map((flow) => {
    const container = info.sourceId === "combustion-generator" &&
      dieselItemFuels.find((fuel) => fuel.inputId === flow.name || fuel.outputId === flow.name);
    const resource = container ? {
      kind: "item",
      id: flow.name,
      displayName: flow.name === container.inputId ? container.inputName : container.outputName ?? flow.name,
      iconPath: flow.name === container.inputId ? container.iconPath ?? undefined : undefined,
    } : info.sourceId === "large-neutralization-engine" && flow.name.startsWith("gregtech:gt.metaitem.01@")
      ? { kind: "item", id: flow.name, displayName: "机械臂" }
      : resolvePowerResource(flow.name) ?? solidFuelByName(flow.name)?.resource;
    return resource && Number.isFinite(flow.perSecond) ? { ...flow, resource } : undefined;
  });
  const inputs = resolve(model.inputs);
  const outputs = resolve(model.outputs);
  if (inputs.some((flow) => !flow) || outputs.some((flow) => !flow)) return;
  const result = { euPerTick: model.euPerTick, inputs: inputs.flatMap((flow) => flow ? [flow] : []),
    outputs: outputs.flatMap((flow) => flow ? [flow] : []) };
  runtimeModels.set(info, result);
  return result;
}

export function setPlannerSetting(info: NonRecipeInfo, id: string, value: string): NonRecipeInfo | undefined {
  if (info.sourceId === RAILCRAFT_BOILER_ID && info.settings?.firebox && id !== "fuel") return;
  const setting = plannerSource(info)?.settings.find((entry) => entry.id === id);
  if (!setting) return;
  const normalized = normalizePowerSetting(setting, value);
  if (normalized === undefined) return;
  return { ...info, settings: { ...info.settings, [id]: normalized } };
}
