import type { Expedition } from "../world/world";

const assetRoot = `${import.meta.env.BASE_URL}character-equipment/`;
const armorMaterials = { leather: "leather", chainmail: "chainmail", iron: "iron", golden: "gold", diamond: "diamond" };
const heldMaterials = { wooden: "wood", stone: "stone", iron: "iron", golden: "gold", diamond: "diamond" };
export type ArmorSlot = "helm" | "body" | "legs" | "boots";

export function armorMaterial(id: string | undefined, slot: ArmorSlot) {
  const part = { helm: "helmet", body: "chestplate", legs: "leggings", boots: "boots" }[slot];
  const match = /^minecraft:(leather|chainmail|iron|golden|diamond)_(helmet|chestplate|leggings|boots)$/.exec(id ?? "");
  return match?.[2] === part ? armorMaterials[match[1] as keyof typeof armorMaterials] : undefined;
}

export function heldAsset(id: string | undefined) {
  const match = /^minecraft:(wooden|stone|iron|golden|diamond)_(sword|pickaxe)$/.exec(id ?? "");
  return match && `held/${heldMaterials[match[1] as keyof typeof heldMaterials]}_${match[2]}.png`;
}

// Only paths derived from the bundled vanilla gear are cached.
const assets = new Map<string, Promise<Blob>>();

export function loadEquipmentAsset(path: string) {
  const cached = assets.get(path);
  if (cached) return cached;
  const request = fetch(assetRoot + path).then((response) => {
    if (!response.ok) throw new Error("无法读取装备贴图");
    return response.blob();
  }).catch((error) => {
    assets.delete(path);
    throw error;
  });
  assets.set(path, request);
  return request;
}

export function warmEquipmentAssets(gear: Expedition["gear"]) {
  const paths = new Set<string>();
  for (const slot of ["helm", "body", "legs", "boots"] as const) {
    const material = armorMaterial(gear[slot]?.resource.id, slot);
    if (!material) continue;
    const path = `armor/${material}_layer_${slot === "legs" ? 2 : 1}`;
    paths.add(path + ".png");
    if (material === "leather") paths.add(path + "_overlay.png");
  }
  for (const slot of ["weapon", "offhand"] as const) {
    const path = heldAsset(gear[slot]?.resource.id);
    if (path) paths.add(path);
  }
  for (const path of paths) void loadEquipmentAsset(path).catch(() => {});
  return paths.size > 0;
}
