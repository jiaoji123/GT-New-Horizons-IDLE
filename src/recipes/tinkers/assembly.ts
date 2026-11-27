import type { Inventory, Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import tools from "./assembly-tools.json";
import materials from "./tool-materials.json";

export const TOOL_STATION = "tconstruct:toolstationblock";
export const TOOL_FORGE = "tconstruct:toolforgeblock";
export const isToolForge = (id?: string) => !!id && /^tconstruct:toolforgeblock(?:@(?:[1-9]|1[0-3]))?$/.test(id);
export const tinkersStationLabel = (id?: string) =>
  id === TOOL_STATION ? "工具组装台" : isToolForge(id) ? "工具装配台" : undefined;
export const assemblyTools = tools;
export type AssemblyTool = (typeof assemblyTools)[number];
type Material = (typeof materials)[number];

const materialsById = new Map(materials.map((row) => [row.materialId, row]));
const materialsByPart = new Map<string, Material>();
const gregMaterials = new Map<string, Material>();
const gregParts: Readonly<Record<string, string | undefined>> = {
  pickaxehead: "pickaxehead", shovelhead: "shovelhead", hatchethead: "axehead",
  swordblade: "swordblade", toolrod: "toolrod", binding: "binding", wideguard: "mediumguard",
  handguard: "largeguard", crossbar: "crossbar", frypanhead: "frypanhead", signhead: "signhead",
  knifeblade: "knifeblade", fullguard: "fullguard", chiselhead: "chiselhead",
  scytheblade: "scythehead", toughrod: "toughrod", toughbinding: "toughbind",
  broadaxehead: "lumberhead", heavyplate: "largeplate", largeswordblade: "largeswordblade",
  excavatorhead: "excavatorhead", hammerhead: "hammerhead",
};
for (const row of materials) {
  for (const item of row.resources) {
    const shard = /^tgregworks:tgregtoolpartchunk@(\d+)$/.exec(item.id);
    if (shard) gregMaterials.set(shard[1], row);
    const match = /^tconstruct:[^@]+(?:@(\d+))?$/.exec(item.id);
    if (match && Number(match[1] ?? 0) === row.materialId) materialsByPart.set(item.id, row);
  }
}

export function assemblyPart(resource: IndexedResource, part: string) {
  if (resource.kind !== "item") return;
  const [id, meta] = resource.id.split("@");
  if (id === part) return materialsByPart.get(resource.id);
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
};

export function assembledTool(resource: IndexedResource) {
  if (!resource.nbt?.startsWith('{"InfiTool":')) return;
  const tool = assemblyTools.find((entry) => entry.id === resource.id);
  if (!tool) return;
  try {
    const stats = JSON.parse(resource.nbt).InfiTool as ToolStats;
    if (!Number.isFinite(stats.TotalDurability) || !Number.isFinite(stats.Attack) ||
        !Number.isFinite(stats.MiningSpeed) || !Number.isFinite(stats.HarvestLevel)) return;
    const parts = NBT_ROLES.slice(0, tool.parts.length).map((role) =>
      materialsById.get(stats[`Render${role}`]));
    if (parts.some((part) => !part)) return;
    return { tool, stats, parts: parts as Material[] };
  } catch {
    return;
  }
}

export function previewAssembly(tool: AssemblyTool, resources: readonly (IndexedResource | undefined)[]) {
  const parts = tool.parts.map((part, index) => resources[index] && assemblyPart(resources[index]!, part));
  if (parts.some((part) => !part)) return;
  const used = parts as Material[];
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
    TotalDurability: durability, BaseDurability: durability, Damage: 0, Broken: false,
    Attack: attack, BaseAttack: attack, MiningSpeed: Math.round(used[0].base[2] * 100),
    HarvestLevel: used[0].base[3],
  };
  return { kind: "item", id: tool.id, recipeCount: 0, translatedName: tool.name,
    nbt: JSON.stringify({ InfiTool }) } satisfies IndexedResource;
}

export type AssemblySelection = { slot: number; itemId: string } | null;

export function takeAssembly(bag: Inventory, stationId: string | undefined, toolId: string, selection: readonly AssemblySelection[]) {
  const tool = assemblyTools.find((entry) => entry.id === toolId);
  if (!tinkersStationLabel(stationId) || !tool || (tool.forge && !isToolForge(stationId)) ||
      !Array.isArray(selection) || selection.length !== tool.parts.length || bag.held) return;
  const slots = bag.slots.slice();
  const resources: IndexedResource[] = [];
  for (const choice of selection) {
    if (!choice || !Number.isInteger(choice.slot) || choice.slot < 0 || choice.slot >= slots.length) return;
    const item = slots[choice.slot];
    if (!item || item.resource.id !== choice.itemId || item.count < 1) return;
    resources.push(item.resource);
    slots[choice.slot] = item.count === 1 ? null : { ...item, count: item.count - 1 };
  }
  const resource = previewAssembly(tool, resources);
  if (!resource) return;
  return { ...bag, slots, held: { resource, count: 1 } satisfies Stack };
}
