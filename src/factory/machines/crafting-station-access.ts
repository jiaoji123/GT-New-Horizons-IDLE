import type { BoardNode } from "../board/node-types";
import { CRAFTING_STATION_ITEM, isCraftingStation } from "./machine-recipes";

export const CRAFTING_STATION_ICON = "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/crafting_station-9b4831c240e8.png";
export const craftingStationArt = {
  id: CRAFTING_STATION_ITEM, kind: "item", recipeCount: 0, iconPath: CRAFTING_STATION_ICON,
};

const reserved = new Set("ABDEFGHNORSUVWYZ");
export const stationShortcutKeys = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].filter(key => !reserved.has(key));
export type StationAccess = { key?: string; backpack?: boolean };

export function validStationAccess(access: unknown): access is StationAccess {
  if (!access || typeof access !== "object" || Array.isArray(access)) return false;
  const { key, backpack } = access as StationAccess;
  return (key === undefined || stationShortcutKeys.includes(key)) &&
    (backpack === undefined || typeof backpack === "boolean");
}

export function updateStationAccess(nodes: BoardNode[], id: string, access: StationAccess) {
  const station = nodes.find(node => node.id === id);
  if (station?.type !== "machine" || !isCraftingStation(station.data.machineItemId) || !validStationAccess(access))
    return "合成站或设置无效";
  if (access.key && nodes.some(node => node.id !== id && node.type === "machine" &&
    isCraftingStation(node.data.machineItemId) && node.data.stationAccess?.key === access.key))
    return "该按键已绑定到另一张合成站";
  return nodes.map(node => {
    if (node.type !== "machine" || !isCraftingStation(node.data.machineItemId)) return node;
    if (node.id === id)
      return { ...node, data: { ...node.data, stationAccess: access.key || access.backpack ? access : undefined } };
    if (!access.backpack || node.board !== station.board || !node.data.stationAccess?.backpack) return node;
    const key = node.data.stationAccess.key;
    return { ...node, data: { ...node.data, stationAccess: key ? { key } : undefined } };
  });
}
