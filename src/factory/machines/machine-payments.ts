export type MachinePayments = Record<string, number>;

export function addMachinePayment(payments: MachinePayments | undefined, id: string, count = 1): MachinePayments {
  const previous = payments && Object.hasOwn(payments, id) ? payments[id] : 0;
  return { ...payments, [id]: previous + count };
}

export function validMachinePayments(value: unknown): value is MachinePayments | undefined {
  return value === undefined || (!!value && typeof value === "object" && !Array.isArray(value) &&
    Object.entries(value).every(([id, count]) => /^[\w.-]+:[^#\x00-\x1f]+$/.test(id) &&
      Number.isSafeInteger(count) && count > 0));
}
