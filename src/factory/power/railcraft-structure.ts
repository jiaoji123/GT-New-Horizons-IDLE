export const RAILCRAFT_SOLID_FIREBOX = "railcraft:machine.beta@5";
export const RAILCRAFT_LIQUID_FIREBOX = "railcraft:machine.beta@6";
export const RAILCRAFT_BOILER_ID = "railcraft-boiler";

export const RAILCRAFT_BOILER_SIZES = [
  { key: "1x1x1", label: "1×1×2（1 块罐体）", width: 1, tanks: 1 },
  { key: "2x2x2", label: "2×2×3（8 块罐体）", width: 2, tanks: 8 },
  { key: "2x2x3", label: "2×2×4（12 块罐体）", width: 2, tanks: 12 },
  { key: "3x3x2", label: "3×3×3（18 块罐体）", width: 3, tanks: 18 },
  { key: "3x3x3", label: "3×3×4（27 块罐体）", width: 3, tanks: 27 },
  { key: "3x3x4", label: "3×3×5（36 块罐体）", width: 3, tanks: 36 },
] as const;
export const RAILCRAFT_PRESSURES = [
  { key: "low", label: "低压锅炉", itemId: "railcraft:machine.beta@3", cycleTicks: 16, maxHeat: 500, steamCapacity: 16_000 },
  { key: "high", label: "高压锅炉", itemId: "railcraft:machine.beta@4", cycleTicks: 8, maxHeat: 1000, steamCapacity: 32_000 },
] as const;

export function railcraftFirebox(itemId?: string) {
  if (itemId === RAILCRAFT_SOLID_FIREBOX) return "solid";
  if (itemId === RAILCRAFT_LIQUID_FIREBOX) return "liquid";
}

export function railcraftLayout(settings?: Readonly<Record<string, string>>) {
  const size = RAILCRAFT_BOILER_SIZES.find((entry) => entry.key === settings?.size) ?? RAILCRAFT_BOILER_SIZES[0];
  const pressure = RAILCRAFT_PRESSURES.find((entry) => entry.key === settings?.pressure) ?? RAILCRAFT_PRESSURES[0];
  return { size, pressure, steamCapacity: size.tanks * pressure.steamCapacity };
}
