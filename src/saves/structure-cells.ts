const coordinate = /^-?\d+,-?\d+,-?\d+$/;
const maxStructureCells = 20_000;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// A material appears once per structure. Only occupied coordinates are listed.
export function packStructure(value: unknown) {
  if (!record(value) || !record(value.cells)) return value;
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

export function unpackStructure(value: Record<string, unknown>) {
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
