const legacyWorldgenMaps = {
  "Ore Vein": "矿脉信息",
  "Small Ore": "贫瘠矿石信息",
  "Underground Fluid": "地下流体信息",
} as const;

export const WORLDGEN_MAPS = Object.values(legacyWorldgenMaps);

export function isLegacyWorldgenMap(id: string | undefined) {
  return id !== undefined && Object.hasOwn(legacyWorldgenMaps, id);
}

export function worldgenMapId(id: string | undefined) {
  if (isLegacyWorldgenMap(id)) return legacyWorldgenMaps[id as keyof typeof legacyWorldgenMaps];
  return WORLDGEN_MAPS.find((map) => map === id);
}
