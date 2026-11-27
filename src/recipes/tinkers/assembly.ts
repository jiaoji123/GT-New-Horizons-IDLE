import type { Inventory, Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import { isPartBuilder, isStencilTable } from "./tinkers-stations";
import tools from "./assembly-tools.json";
import materials from "./tool-materials.json";
import partRecipes from "./part-recipes.json";

export const TOOL_STATION = "tconstruct:toolstationblock";
export const TOOL_FORGE = "tconstruct:toolforgeblock";
export const isToolForge = (id?: string) => !!id && /^tconstruct:toolforgeblock(?:@(?:[1-9]|1[0-3]))?$/.test(id);
export const tinkersStationLabel = (id?: string) =>
  isPartBuilder(id) ? "部件加工台" : isStencilTable(id) ? "模具加工台" : id === TOOL_STATION ? "工具组装台" : isToolForge(id) ? "工具装配台" : undefined;
export const assemblyTools = tools;
export type AssemblyTool = (typeof assemblyTools)[number];
type Material = (typeof materials)[number];

const materialsById = new Map(materials.map((row) => [row.materialId, row]));
const materialsByPart = new Map<string, Material>();
const gregMaterials = new Map<string, Material>();
for (const { output } of partRecipes.recipes) {
  const material = materialsById.get(Number(output.id.split("@")[1] ?? 0));
  if (material) materialsByPart.set(output.id, material);
}
const gregParts: Readonly<Record<string, string | undefined>> = {
  pickaxehead: "pickaxehead", shovelhead: "shovelhead", hatchethead: "axehead",
  swordblade: "swordblade", toolrod: "toolrod", binding: "binding", wideguard: "mediumguard",
  handguard: "largeguard", crossbar: "crossbar", frypanhead: "frypanhead", signhead: "signhead",
  knifeblade: "knifeblade", fullguard: "fullguard", chiselhead: "chiselhead",
  scytheblade: "scythehead", toughrod: "toughrod", toughbinding: "toughbind",
  broadaxehead: "lumberhead", heavyplate: "largeplate", largeswordblade: "largeswordblade",
  excavatorhead: "excavatorhead", hammerhead: "hammerhead",
  arrowhead: "arrowhead", shurikenpart: "shuriken", bowlimbpart: "bowlimb",
  crossbowbodypart: "crossbowbody", crossbowlimbpart: "crossbowlimb",
};
for (const row of materials) {
  for (const item of row.resources) {
    const shard = /^tgregworks:tgregtoolpartchunk@(\d+)$/.exec(item.id);
    if (shard) gregMaterials.set(shard[1], row);
    const match = /^tconstruct:[^@]+(?:@(\d+))?$/.exec(item.id);
    if (match && Number(match[1] ?? 0) === row.materialId) materialsByPart.set(item.id, row);
  }
}

export const tinkersPartLabels: Record<string, string> = {
  pickaxehead: "镐头", shovelhead: "锹头", hatchethead: "斧刃", swordblade: "剑刃",
  toolrod: "手柄", binding: "绑定结", wideguard: "宽护手", handguard: "护手", crossbar: "十字柄",
  frypanhead: "盘面", signhead: "牌板", knifeblade: "刀刃", fullguard: "大型护手", chiselhead: "凿头",
  scytheblade: "镰刀刀刃", toughrod: "坚韧手柄", toughbinding: "坚韧绑定结", broadaxehead: "宽斧刃",
  heavyplate: "大板", largeswordblade: "宽剑刃", excavatorhead: "开掘铲头", hammerhead: "锤头",
  arrowhead: "箭头", shurikenpart: "手里剑部件", bowlimbpart: "弓臂", bowstring: "弓弦",
  crossbowbodypart: "弩身", crossbowlimbpart: "弩臂", arrowshaft: "箭杆", fletching: "箭羽", boltpart: "弩箭杆", toolshard: "碎片",
};

const gregPartKinds = new Map<string, string>(
  Object.entries(gregParts).flatMap(([kind, registryName]) =>
    registryName ? [[registryName, kind] as const] : []),
);
gregPartKinds.set("chunk", "toolshard");

export function tinkersPartName(resource: IndexedResource): string | undefined {
  if (resource.kind !== "item") return;
  const [registry, metadata] = resource.id.toLowerCase().split("@");
  const meta = Number(metadata ?? 0);
  if (!Number.isInteger(meta) || meta < 0 || meta === 32767) return;
  const gregKind = registry.startsWith("tgregworks:tgregtoolpart")
    ? gregPartKinds.get(registry.slice("tgregworks:tgregtoolpart".length))
    : undefined;
  const kind = gregKind ?? (registry.startsWith("tconstruct:") ? registry.slice("tconstruct:".length) : "");
  const label = tinkersPartLabels[kind];
  if (!label) return;
  const dedicated = specialPart(registry, meta);
  if (kind === "bowstring" || kind === "fletching" || kind === "arrowshaft") return dedicated?.name;
  const material = gregKind ? gregMaterials.get(String(meta)) :
    materialsByPart.get(resource.id) ?? materialsById.get(meta);
  if (!material) return;
  const tip = kind === "boltpart" ? boltTip(resource) : undefined;
  return (tip && tip.materialId !== material.materialId ? material.name + "·" + tip.name : material.name) + label;
}

const bowstrings = [
  { name: "弓弦", texture: "string", color: 15658734, draw: 1, flight: 1 },
  { name: "附魔弓弦", texture: "magicfabric", color: 6536409, draw: .8, flight: .9 },
  { name: "火焰弓弦", texture: "flamestring", color: 15941967, draw: 1.1, flight: 1.2 },
];
const fletchings = [
  { name: "羽毛箭羽", texture: "feather", color: 16777215, accuracy: 95, fragility: .05, durability: 1 },
  { name: "树叶箭羽", texture: "leaf", color: 16777215, accuracy: 75, fragility: 0, durability: 2.5 },
  { name: "绿色史莱姆箭羽", texture: "slime", color: 8570995, accuracy: 100, fragility: .005, durability: .8 },
  { name: "蓝色史莱姆箭羽", texture: "blueslime", color: 7653575, accuracy: 100, fragility: .005, durability: .8 },
  { name: "史莱姆叶箭羽", texture: "slimeleaf", color: 7661767, accuracy: 98, fragility: .02, durability: 1.4 },
];
const shafts = [
  { items: ["minecraft:stick", "tconstruct:toolrod"], name: "木箭杆", texture: "wood", color: 8807718, durability: 1, weight: 1, fragility: .15 },
  { items: ["minecraft:bone", "tconstruct:toolrod@5"], name: "骨箭杆", texture: "bone", color: 15591103, durability: .95, weight: 1.8, fragility: .02 },
  { items: ["minecraft:blaze_rod"], name: "烈焰箭杆", texture: "blaze", color: 13107079, durability: 1.5, weight: .5, fragility: .66 },
  { items: ["minecraft:reeds"], name: "甘蔗箭杆", texture: "reed", color: 16773933, durability: 1.2, weight: .9, fragility: .08 },
];
type Part = Pick<Material, "materialId" | "id" | "name" | "color" | "base" | "bow" | "arrow">;
function specialPart(part: string, meta: number): Part | undefined {
  const details = part === "tconstruct:bowstring" ? bowstrings[meta] :
    part === "tconstruct:fletching" ? fletchings[meta] : part === "tconstruct:arrowshaft" ? shafts[meta] : undefined;
  return details && { materialId: meta, id: details.texture, name: details.name, color: details.color, base: [0, 1, 0, 0, 0] };
}
function renderPartKind(tool: AssemblyTool, index: number) {
  if (tool.id === "tconstruct:boltammo") return index === 2 ? "tconstruct:fletching" : "tconstruct:boltpart";
  return tool.parts[index];
}

export function withTinkersPartTag<T extends IndexedResource>(resource: T): T {
  if (resource.nbt || resource.kind !== "item" || resource.id.split("@")[0] !== "tconstruct:boltpart") return resource;
  const source = resource.tooltip?.find((line) => line.startsWith("NBT: "))?.slice(5);
  const secondary = source && /\bDualMat\s*:\s*\{[^{}]*\bMaterial2\s*:\s*(\d+)/.exec(source);
  return secondary ? { ...resource, nbt: JSON.stringify({ DualMat: { Material2: Number(secondary[1]) } }) } : resource;
}

function boltTip(resource: IndexedResource) {
  const raw = withTinkersPartTag(resource).nbt;
  if (!raw) return;
  try {
    const id = JSON.parse(raw).DualMat?.Material2;
    return materialsById.get(id) ?? gregMaterials.get(String(id));
  } catch {
    const match = /\bDualMat\s*:\s*\{[^{}]*\bMaterial2\s*:\s*(\d+)/.exec(raw);
    if (match) return materialsById.get(Number(match[1])) ?? gregMaterials.get(match[1]);
  }
}

function rangedAttributes(tool: AssemblyTool, parts: Part[]) {
  const [head, handle, accessory] = parts;
  switch (tool.id) {
    case "tconstruct:shortbow":
    case "tconstruct:longbow": {
      const string = bowstrings[handle.materialId];
      if (!head.bow || !accessory.bow || !string) return null;
      const draw = Math.trunc((head.bow[0] + accessory.bow[0]) / 2 * string.draw);
      const long = tool.id === "tconstruct:longbow";
      return { DrawSpeed: Math.trunc(draw * (long ? 1.8 : .9)),
        FlightSpeed: (head.bow[1] + accessory.bow[1]) / 2 * string.flight * (long ? 1.5 : 1) };
    }
    case "tconstruct:crossbow": {
      const string = bowstrings[accessory.materialId];
      if (!head.bow || !string) return null;
      const draw = Math.trunc(Math.trunc(head.bow[0] * string.draw) * 2.5);
      return { DrawSpeed: Math.trunc(draw * .75), FlightSpeed: head.bow[1] * string.flight * 1.5 };
    }
    case "tconstruct:arrowammo": {
      const shaft = shafts[handle.materialId], feather = fletchings[accessory.materialId];
      if (!head.arrow || !shaft || !feather) return null;
      return {
        TotalDurability: Math.max(1, Math.trunc(head.base[0] * shaft.durability * feather.durability)),
        Mass: head.arrow[0] + shaft.weight, Accuracy: feather.accuracy,
        BreakChance: shaft.fragility * head.arrow[1] + feather.fragility,
      };
    }
    case "tconstruct:boltammo": {
      const feather = fletchings[accessory.materialId];
      if (!head.arrow || !handle.arrow || !feather) return null;
      return {
        TotalDurability: Math.max(1, Math.trunc(head.base[0] * handle.base[1] * feather.durability)),
        Mass: head.arrow[0] + handle.arrow[0] * 1.5, Accuracy: (100 + feather.accuracy) / 2,
        BreakChance: (feather.fragility * 2 + .15 * handle.arrow[1]) * head.arrow[1] / 2,
      };
    }
    default: return {};
  }
}

export function assemblyPart(resource: IndexedResource, part: string): Part | undefined {
  if (resource.kind !== "item") return;
  const [id, meta] = resource.id.split("@");
  if (part === "tconstruct:arrowshaft")
    return specialPart(part, shafts.findIndex((shaft) => shaft.items.includes(resource.id)));
  if (id === part) {
    const custom = specialPart(part, Number(meta ?? 0));
    if (custom) return custom;
    if (part === "tconstruct:boltpart")
      return boltTip(resource) ? materialsByPart.get(resource.id) ?? materialsById.get(Number(meta ?? 0)) ?? gregMaterials.get(meta) : undefined;
    return materialsByPart.get(resource.id);
  }
  // ToolRecipe accepts a vanilla stick in place of a regular wooden rod.
  if (part === "tconstruct:toolrod" && resource.id === "minecraft:stick") return materialsById.get(0);
  const gregPart = gregParts[part.slice("tconstruct:".length)];
  if (gregPart && id === "tgregworks:tgregtoolpart" + gregPart) return gregMaterials.get(meta);
}

const NBT_ROLES = ["Head", "Handle", "Accessory", "Extra"] as const;
type ToolStats = {
  TotalDurability: number;
  Attack: number;
  HarvestLevel: number;
  MiningSpeed: number;
  RenderHead: number;
  RenderHandle: number;
  RenderAccessory?: number;
  RenderExtra?: number;
  DrawSpeed?: number;
  FlightSpeed?: number;
  Mass?: number;
  BreakChance?: number;
  Accuracy?: number;
  Broken?: boolean | number;
  [field: string]: number | boolean | undefined;
};

// Old saves retain raw GTNH SNBT. Read numeric InfiTool fields without changing those saves.
function toolTag(nbt: string): ToolStats | undefined {
  try {
    return JSON.parse(nbt).InfiTool;
  } catch {
    const compound = /\bInfiTool\s*:\s*\{((?:"(?:\\.|[^"\\])*"|[^"{}])*)\}/.exec(nbt)?.[1];
    if (!compound) return;
    return Object.fromEntries(Array.from(
      compound.matchAll(/(?:^|,)\s*([A-Za-z][\w]*)\s*:\s*(-?\d+(?:\.\d+)?)(?:[bBsSlLfFdD])?(?=\s*(?:,|$))/g),
      ([, key, value]) => [key, Number(value)],
    )) as ToolStats;
  }
}

export function assembledTool(resource: IndexedResource) {
  if (!resource.nbt?.includes("InfiTool")) return;
  const tool = assemblyTools.find((entry) => entry.id === resource.id);
  if (!tool) return;
  try {
    const stats = toolTag(resource.nbt);
    if (!stats || !Number.isFinite(stats.TotalDurability) || !Number.isFinite(stats.Attack) ||
        !Number.isFinite(stats.MiningSpeed) || !Number.isFinite(stats.HarvestLevel)) return;
    const parts = NBT_ROLES.slice(0, tool.layers.length).map((role, index) => {
      const id = Number(stats[`Render${role}`] ?? stats[role]);
      const part = specialPart(renderPartKind(tool, index), id) ?? materialsById.get(id) ?? gregMaterials.get(String(id));
      const color = stats[`${role}Color`];
      return part && (typeof color === "number" ? { ...part, color, explicitColor: true } : part);
    });
    if (parts.some((part) => !part)) return;
    return { tool, stats, parts: parts as (Part & { explicitColor?: boolean })[] };
  } catch {
    return;
  }
}

export function previewAssembly(tool: AssemblyTool, resources: readonly (IndexedResource | undefined)[]) {
  const parts = tool.parts.map((part, index) => resources[index] && assemblyPart(resources[index]!, part));
  if (parts.some((part) => !part)) return;
  const used = parts as Part[];
  if (tool.id === "tconstruct:boltammo") {
    const tip = resources[0] && boltTip(resources[0]);
    if (!tip) return;
    used.unshift(tip);
  }
  const ranged = rangedAttributes(tool, used);
  if (!ranged) return;
  const heads = used.filter((_, index) => tool.types[index] === 2);
  const handles = used.filter((_, index) => tool.types[index] === 1);
  const handleModifier = handles.length
    ? handles.reduce((sum, row) => sum + row.base[1], 0) * (0.5 + handles.length * 0.5) / handles.length
    : 1;
  const averageDurability = Math.trunc(heads.reduce((sum, row) => sum + row.base[0], 0) / heads.length);
  const durability = Math.max(1, Math.min(2_147_483_647,
    Math.trunc(averageDurability * (0.5 + heads.length * 0.5) * handleModifier * tool.durability)));
  let attack = Math.trunc(heads.reduce((sum, row) => sum + row.base[4], 0) / heads.length) + tool.attack;
  if (attack % heads.length) attack++;
  const materialIds = Object.fromEntries(used.flatMap((row, index) => [
    [NBT_ROLES[index], row.materialId], [`Render${NBT_ROLES[index]}`, row.materialId],
  ]));
  const InfiTool = {
    ...materialIds,
    TotalDurability: durability, BaseDurability: ranged.TotalDurability ?? durability, Damage: 0, Broken: false,
    Attack: attack, BaseAttack: attack, MiningSpeed: Math.round(used[0].base[2] * 100),
    HarvestLevel: used[0].base[3], ...ranged,
  };
  return { kind: "item", id: tool.id, recipeCount: 0, translatedName: tool.name,
    nbt: JSON.stringify({ InfiTool }) } satisfies IndexedResource;
}

export type AssemblySelection = { slot: number; itemId: string; nbt?: string } | null;

export function takeAssembly(bag: Inventory, stationId: string | undefined, toolId: string, selection: readonly AssemblySelection[]) {
  const tool = assemblyTools.find((entry) => entry.id === toolId);
  if ((stationId !== TOOL_STATION && !isToolForge(stationId)) || !tool || (tool.forge && !isToolForge(stationId)) ||
      !Array.isArray(selection) || selection.length !== tool.parts.length || bag.held) return;
  const slots = bag.slots.slice();
  const resources: IndexedResource[] = [];
  for (const choice of selection) {
    if (!choice || !Number.isInteger(choice.slot) || choice.slot < 0 || choice.slot >= slots.length) return;
    const item = slots[choice.slot];
    if (!item || item.resource.id !== choice.itemId || item.resource.nbt !== choice.nbt || item.count < 1) return;
    resources.push(item.resource);
    slots[choice.slot] = item.count === 1 ? null : { ...item, count: item.count - 1 };
  }
  const resource = previewAssembly(tool, resources);
  if (!resource) return;
  return { ...bag, slots, held: { resource, count: 1 } satisfies Stack };
}
