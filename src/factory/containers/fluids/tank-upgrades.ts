import type { IndexedResource } from "../../../items/types";

/**
 * What a fluid container holds, in L, at each upgrade level. Level 0 is the plain container; the levels follow this
 * game's own curve, not the tanks' in-game capacities.
 */
const TANK_CAPACITY = [
  64_000,
  128_000,
  256_000,
  512_000,
  1_000_000,
  2_000_000,
  4_000_000,
  8_000_000,
  16_000_000,
  32_000_000,
  64_000_000,
  128_000_000,
  256_000_000,
  512_000_000,
  1_024_000_000,
  2_048_000_000,
  4_096_000_000,
  8_192_000_000,
  16_384_000_000,
  32_768_000_000,
  65_536_000_000,
];

/** Exact local item IDs, so similarly named barrels and cells never upgrade a fluid container. */
const TANK_LEVELS: Record<string, { level: number; label: string }> = {
  "irontank:coppertank": { level: 1, label: "铜储罐" },
  "irontank:irontank": { level: 2, label: "铁储罐" },
  "irontank:silvertank": { level: 3, label: "钢储罐" },
  "irontank:goldtank": { level: 4, label: "金储罐" },
  "irontank:diamondtank": { level: 5, label: "钻石储罐" },
  "irontank:obsidiantank": { level: 6, label: "黑曜石储罐" },
  "irontank:emeraldtank": { level: 7, label: "铝储罐" },
  "irontank:stainlesssteeltank": { level: 8, label: "不锈钢储罐" },
  "irontank:titaniumtank": { level: 9, label: "钛储罐" },
  "irontank:tungstensteeltank": { level: 10, label: "钨钢储罐" },
  "gregtech:gt.blockmachines@130": { level: 11, label: "超级缸 I" },
  "gregtech:gt.blockmachines@131": { level: 12, label: "超级缸 II" },
  "gregtech:gt.blockmachines@132": { level: 13, label: "超级缸 III" },
  "gregtech:gt.blockmachines@133": { level: 14, label: "超级缸 IV" },
  "gregtech:gt.blockmachines@134": { level: 15, label: "超级缸 V" },
  "gregtech:gt.blockmachines@120": { level: 16, label: "量子缸 I" },
  "gregtech:gt.blockmachines@121": { level: 17, label: "量子缸 II" },
  "gregtech:gt.blockmachines@122": { level: 18, label: "量子缸 III" },
  "gregtech:gt.blockmachines@123": { level: 19, label: "量子缸 IV" },
  "gregtech:gt.blockmachines@124": { level: 20, label: "量子缸 V" },
};

export function tankUpgrade(resource: IndexedResource | undefined) {
  return resource?.kind === "item" && Object.hasOwn(TANK_LEVELS, resource.id)
    ? TANK_LEVELS[resource.id]
    : undefined;
}

export const tankLevel = (resource: IndexedResource | undefined) => tankUpgrade(resource)?.level ?? 0;

export const tankCapacity = (resource?: IndexedResource, unlimited = false) => unlimited ? Infinity : TANK_CAPACITY[tankLevel(resource)];

export const validTankUpgrade = (value: unknown) => {
  if (value === undefined) return true;
  if (!value || typeof value !== "object") return false;
  return tankLevel((value as { resource?: IndexedResource }).resource) > 0;
};

type TankStorage = { count: number; upgrade?: { resource: IndexedResource }; debugUnlimited?: boolean; voidOverflow?: boolean };

export function tankInputRoom(data: TankStorage) {
  return data.voidOverflow ? Infinity :
    Math.max(0, tankCapacity(data.upgrade?.resource, data.debugUnlimited) - data.count);
}

export function tankCountAfterDeposit(data: TankStorage, amount: number) {
  if (data.debugUnlimited) return data.count;
  return data.count + Math.min(amount, Math.max(0, tankCapacity(data.upgrade?.resource) - data.count));
}
