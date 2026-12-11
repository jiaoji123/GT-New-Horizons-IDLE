// Recursive runtime delta. Preserve untouched references, including sparse inventory slots and checkpoint maps.
export type RuntimePatch = { value: unknown } | { fields: [string, RuntimePatch][]; removed: string[] } | { slots: [number, RuntimePatch][] } | { entries: [string, RuntimePatch][]; deleted: string[] };
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
export function runtimePatch(before: unknown, after: unknown): RuntimePatch | undefined {
  if (Object.is(before, after)) return;
  if (Array.isArray(before) && Array.isArray(after) && before.length === after.length) {
    const slots: [number, RuntimePatch][] = [];
    for (let i = 0; i < after.length; i++) {
      // Sparse holes have distinct semantics from explicit undefined.
      if (Object.hasOwn(before, i) !== Object.hasOwn(after, i)) return { value: after };
      const patch = runtimePatch(before[i], after[i]);
      if (patch) slots.push([i, patch]);
    }
    if (slots.length > after.length / 2 && slots.every(([, patch]) => "value" in patch)) return { value: after };
    return slots.length ? { slots } : undefined;
  }
  if (before instanceof Map && after instanceof Map &&
      [...before.keys(), ...after.keys()].every(key => typeof key === "string")) {
    const entries: [string, RuntimePatch][] = [];
    const deleted = [...before.keys()].filter(key => !after.has(key));
    for (const [key, value] of after) {
      const patch = before.has(key) ? runtimePatch(before.get(key), value) : { value };
      if (patch) entries.push([key, patch]);
    }
    // Map insertion order is part of the snapshot (including delete/reinsert).
    // Only patch when surviving keys plus new keys reproduce the target order.
    const order = [...before.keys()].filter(key => after.has(key)).concat([...after.keys()].filter(key => !before.has(key)));
    const targetOrder = [...after.keys()];
    if (order.some((key, i) => key !== targetOrder[i])) return { value: after };
    if (entries.length + deleted.length > Math.max(before.size, after.size) / 2 && entries.every(([, patch]) => "value" in patch)) return { value: after };
    return entries.length || deleted.length ? { entries, deleted } : undefined;
  }
  if (!record(before) || !record(after)) return { value: after };
  const fields: [string, RuntimePatch][] = [];
  const beforeKeys = Object.keys(before), afterKeys = Object.keys(after);
  const removed = beforeKeys.filter((key) => !Object.hasOwn(after, key));
  // Keep enumeration order for inventory selection and scheduling. A full value
  // also handles integer-like keys whose native enumeration order differs.
  if (beforeKeys.length !== afterKeys.length || beforeKeys.some((key, i) => key !== afterKeys[i])) {
    const order = beforeKeys.filter(key => Object.hasOwn(after, key)).concat(afterKeys.filter(key => !Object.hasOwn(before, key)));
    if (order.some((key, i) => key !== afterKeys[i])) return { value: after };
  }
  for (const key of afterKeys) {
    const patch = !Object.hasOwn(before, key) ? { value: after[key] } : runtimePatch(before[key], after[key]);
    if (patch) fields.push([key, patch]);
  }
  return fields.length || removed.length ? { fields, removed } : undefined;
}
export function applyRuntimePatch(before: unknown, patch: RuntimePatch): unknown {
  if ("value" in patch) return patch.value;
  if ("slots" in patch) {
    if (!Array.isArray(before)) throw new Error("模拟数组基线缺失");
    const result = before.slice();
    for (const [index, value] of patch.slots) result[index] = applyRuntimePatch(result[index], value);
    return result;
  }
  if ("entries" in patch) {
    if (!(before instanceof Map)) throw new Error("模拟映射基线缺失");
    const result = new Map(before);
    for (const key of patch.deleted) result.delete(key);
    for (const [key, value] of patch.entries) result.set(key, applyRuntimePatch(result.get(key), value));
    return result;
  }
  if (!record(before)) throw new Error("模拟记录基线缺失");
  const result = { ...before };
  for (const key of patch.removed) delete result[key];
  for (const [key, value] of patch.fields) {
    Object.defineProperty(result, key, { value: applyRuntimePatch(result[key], value), enumerable: true,
      writable: true, configurable: true });
  }
  return result;
}
