const ids = ["power", "inputs", "outputs", "energy", "automatic", "automatic-recipe", "unique-inputs", "fuel"] as const;
export type MachineSettingId = typeof ids[number];

export const validMachineSettingId = (value: unknown): value is MachineSettingId =>
  ids.some((id) => id === value);

export const validMachineSettingPins = (value: unknown): value is MachineSettingId[] =>
  Array.isArray(value) && value.length <= ids.length && new Set(value).size === value.length && value.every(validMachineSettingId);
