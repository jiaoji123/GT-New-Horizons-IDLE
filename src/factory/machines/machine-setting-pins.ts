const ids = ["power", "inputs", "outputs", "energy", "automatic", "unique-inputs", "fuel", "heating-coil"] as const;
export type MachineSettingId = typeof ids[number] | `source:${string}`;

export const validMachineSettingId = (value: unknown): value is MachineSettingId =>
  ids.some((id) => id === value) || (typeof value === "string" && /^source:[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(value));

export const validMachineSettingPins = (value: unknown): value is MachineSettingId[] =>
  Array.isArray(value) && value.length <= 32 && new Set(value).size === value.length && value.every(validMachineSettingId);
