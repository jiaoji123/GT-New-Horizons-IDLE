import { structureCells, supportsSpatialBuild, validSpatialBuild, validSpatialProgress, type SpatialBuild } from "../factory/machines/construction/spatial";

const coordinate = /^-?\d+,-?\d+,-?\d+$/;
const maxStructureCells = 20_000;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Version 1 uses the current geometry and role assignments. A changed template
// must be migrated explicitly rather than silently changing installed blocks.
function layoutSignature(layout: ReturnType<typeof structureCells>) {
  let hash = 2166136261;
  for (const { key, part } of layout) {
    for (const char of `${key}:${part};`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  return `${layout.length}:${(hash >>> 0).toString(16)}`;
}

function packCompleted(value: Record<string, unknown>, id: string) {
  if (!supportsSpatialBuild(id) || !record(value.cells)) return;
  const { cells, ...settings } = value;
  const layout = structureCells(id, value as unknown as SpatialBuild);
  if (layout.length > maxStructureCells + 1) return;
  const materials: Record<string, string> = {};
  let count = 0;
  for (const { key, part } of layout) {
    if (part < 0) continue;
    const item = cells[key];
    if (typeof item !== "string" || (materials[part] !== undefined && materials[part] !== item)) return;
    materials[part] = item;
    count++;
  }
  if (!count || count !== Object.keys(cells).length) return;
  const base = new Map(structureCells(id, { ...settings, cells: {}, roles: undefined } as SpatialBuild)
    .map(({ key, part }) => [key, part]));
  if (record(settings.roles)) {
    const roles = Object.fromEntries(Object.entries(settings.roles).filter(([key, part]) => base.get(key) !== part));
    if (Object.keys(roles).length) settings.roles = roles;
    else delete settings.roles;
  }
  return { ...settings, templateCells: { version: 1, layout: layoutSignature(layout), materials } };
}

// Spatial construction publishes a new object on placement, replacement, sharing
// or orientation changes. Weak keys avoid retaining demolished structures.
const completedCache = new WeakMap<object, { id: string; packed: unknown }>();
export function packStructure(value: unknown, id?: string, completed = false) {
  if (!record(value) || !completed || !id) return encodeStructure(value, id, completed);
  const cached = completedCache.get(value);
  if (cached?.id === id) return cached.packed;
  const packed = encodeStructure(value, id, completed);
  completedCache.set(value, { id, packed });
  return packed;
}

// A complete structure uses the template, incomplete structures list occupied coordinates.
function encodeStructure(value: unknown, id?: string, completed = false) {
  if (!record(value) || !record(value.cells)) return value;
  if (completed && id) {
    const packed = packCompleted(value, id);
    if (packed) return packed;
  }
  const { cells, ...settings } = value;
  const locationsByItem = new Map<string, string[]>();
  const entries = Object.entries(cells);
  if (entries.length > maxStructureCells) return value;
  for (const [key, item] of entries) {
    if (typeof item !== "string" || !coordinate.test(key)) return value;
    const locations = locationsByItem.get(item) ?? [];
    locations.push(key);
    locationsByItem.set(item, locations);
  }
  const packedCells = Array.from(locationsByItem, ([item, keys]) => [item, keys.join(";")] as const);
  if (packedCells.some(([, keys]) => keys.length > 100_000)) return value;
  // The packed field name is six characters longer than the original field name.
  return JSON.stringify(packedCells).length + 6 < JSON.stringify(cells).length
    ? { ...settings, packedCells } : value;
}

export function unpackStructure(value: Record<string, unknown>, id?: string, pending?: unknown) {
  if (Object.hasOwn(value, "templateCells")) {
    const { templateCells, ...settings } = value;
    if (!id || !supportsSpatialBuild(id) || pending !== undefined ||
        Object.hasOwn(settings, "cells") || Object.hasOwn(settings, "packedCells") ||
        !record(templateCells) || templateCells.version !== 1 || !record(templateCells.materials))
      throw new Error("三维结构模板存档无效");
    const layout = structureCells(id, { ...settings, cells: {} } as SpatialBuild);
    if (templateCells.layout !== layoutSignature(layout) || layout.length > maxStructureCells + 1)
      throw new Error("三维结构模板已变化，需要使用对应版本迁移存档");
    const cells: Record<string, string> = {};
    const used = new Set<string>();
    for (const { key, part } of layout) {
      if (part < 0) continue;
      const item = templateCells.materials[part];
      if (typeof item !== "string") throw new Error("三维结构模板材料缺失");
      cells[key] = item;
      used.add(String(part));
    }
    if (used.size !== Object.keys(templateCells.materials).length)
      throw new Error("三维结构模板材料无效");
    const restored = { ...settings, cells } as SpatialBuild;
    if (!validSpatialBuild(restored, id) || !validSpatialProgress(restored, undefined, id))
      throw new Error("三维结构模板还原失败");
    return restored;
  }
  if (!Object.hasOwn(value, "packedCells")) return value;
  const { packedCells, ...settings } = value;
  if (!Array.isArray(packedCells) || Object.hasOwn(settings, "cells")) throw new Error("三维结构存档无效");
  const cells: Record<string, string> = {};
  const materials = new Set<string>();
  let count = 0;
  for (const entry of packedCells) {
    if (!Array.isArray(entry) || entry.length !== 2 ||
        typeof entry[0] !== "string" || typeof entry[1] !== "string" || materials.has(entry[0]))
      throw new Error("三维结构材料表无效");
    const [item, locations] = entry;
    materials.add(item);
    for (const key of locations.split(";")) {
      if (++count > maxStructureCells || !coordinate.test(key) || Object.hasOwn(cells, key))
        throw new Error("三维结构坐标无效");
      cells[key] = item;
    }
  }
  return { ...settings, cells };
}
