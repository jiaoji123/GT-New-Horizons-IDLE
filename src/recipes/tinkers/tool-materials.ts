import { matchesPinyinSearch } from "../../localization/pinyin-search";
import data from "./tool-materials.json";
import type { IndexedResource } from "../../items/types";
import type { BrowserQuery } from "../types";

type ToolMaterial = {
  id: string;
  name: string;
  base: number[];
  reinforced: number;
  shoddy: number;
  resources?: Array<Omit<IndexedResource, "translatedName"> & { translatedName?: string | null }>;
  bow?: number[];
  arrow?: number[];
  materialId: number;
};

export const TOOL_MATERIAL_MAP = "工具材料";
export const toolMaterialTab = {
  id: TOOL_MATERIAL_MAP,
  icon: {
    kind: "item", id: "tconstruct:toolstationblock", translatedName: TOOL_MATERIAL_MAP, recipeCount: 0,
    iconPath: "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/tool_station-d9e63c11f8c0.png",
  },
};

const rows: readonly ToolMaterial[] = data;
const byItem = new Map<string, Set<ToolMaterial>>();
for (const row of rows) {
  for (const resource of row.resources ?? []) {
    let matches = byItem.get(resource.id);
    if (!matches) byItem.set(resource.id, matches = new Set());
    matches.add(row);
  }
}

export function findToolMaterials(query: BrowserQuery) {
  const clause = query.clauses[0];
  const list = !clause || clause.id.toLowerCase() === toolMaterialTab.icon.id
    ? rows : [...new Set([clause, ...(clause.alternatives ?? [])]
      .flatMap((item) => [...(byItem.get(item.id.toLowerCase()) ?? [])]))];
  if (query.clauses.length > 1) return [];
  const term = query.query.trim().toLowerCase();
  return term ? list.filter((row) => matchesPinyinSearch(`${row.name} ${row.id}`, term)) : list;
}

export type { ToolMaterial };
