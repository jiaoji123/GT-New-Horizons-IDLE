import type { IndexedResource } from "./types";

export const isLootBag = (id: string) => /^enhancedlootbags:lootbag(?:@\d+)?$/i.test(id);
const isEnchantedBook = (id: string) => /^minecraft:enchanted_book(?:@0)?$/i.test(id);
const supported = (id: string) => isLootBag(id) || isEnchantedBook(id);

export function fortuneLevel(item: Pick<IndexedResource, "id" | "nbt">): number {
  if (!supported(item.id) || typeof item.nbt !== "string") return 0;
  const key = isLootBag(item.id) ? "ench" : "StoredEnchantments";
  const list = item.nbt.match(new RegExp(key + ":\\[([^\\]]*)\\]"))?.[1];
  if (!list) return 0;
  for (const entry of list.match(/\{[^}]*\}/g) ?? []) {
    if (!/\bid:35[sb]?(?=[,}])/.test(entry)) continue;
    return Number(entry.match(/\blvl:([123])[sb]?(?=[,}])/)?.[1] ?? 0);
  }
  return 0;
}

export function fortuneTag(id: string, level: number) {
  const key = isLootBag(id) ? "ench" : "StoredEnchantments";
  return "{" + key + ":[{id:35s,lvl:" + level + "s}]}";
}

export function recipeFortuneResource<T extends IndexedResource>(item: T): T {
  if (!supported(item.id) || item.nbt) return item;
  const tag = item.tooltip?.find((line) => line.startsWith("NBT: "))?.slice(5).replace(/\s/g, "");
  return tag && fortuneLevel({ id: item.id, nbt: tag }) ? { ...item, nbt: tag } : item;
}

export function questFortuneLevel(id: string, nbt: unknown) {
  if (!supported(id) || !nbt || typeof nbt !== "object") return 0;
  const fields = nbt as Record<string, unknown>;
  const list = fields[isLootBag(id) ? "ench:9" : "StoredEnchantments:9"];
  if (!list || typeof list !== "object" || Object.keys(fields).length !== 1 || Object.keys(list).length !== 1) return 0;
  const [entry] = Object.values(list);
  if (!entry || typeof entry !== "object") return 0;
  const enchantment = entry as Record<string, unknown>;
  const level = enchantment["lvl:2"] ?? enchantment["lvl:4"];
  return (enchantment["id:2"] ?? enchantment["id:4"]) === 35 &&
    (level === 1 || level === 2 || level === 3) ? level : 0;
}

export const fortuneName = (level: number) => ["", "时运 I", "时运 II", "时运 III"][level] ?? "";
export const craftedItemKey = (item: IndexedResource) => {
  const level = fortuneLevel(recipeFortuneResource(item));
  return level ? item.id + "#fortune" + level : item.id;
};
