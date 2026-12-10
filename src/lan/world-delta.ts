import type { LanWorld } from "./protocol";

type Change = { path: string[]; value?: unknown };
type Changes<T> = { upsert: T[]; edit: { id: string; changes: Change[] }[]; remove: string[]; order?: string[] };
export type WorldDelta = {
  nodes?: Changes<LanWorld["nodes"][number]>;
  edges?: Changes<NonNullable<LanWorld["edges"]>[number]>;
  background?: LanWorld["background"] | null;
  stationWiresHidden?: boolean;
  hiddenWireKinds?: LanWorld["hiddenWireKinds"];
  quests?: LanWorld["quests"] | null;
};

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function diffFields(previous: unknown, next: unknown, path: string[], changes: Change[]) {
  if (Object.is(previous, next)) return;
  if (record(previous) && record(next) && path.length < 12) {
    for (const key of new Set([...Object.keys(previous), ...Object.keys(next)]))
      diffFields(Object.hasOwn(previous, key) ? previous[key] : undefined,
        Object.hasOwn(next, key) ? next[key] : undefined, [...path, key], changes);
  } else if (Array.isArray(previous) && Array.isArray(next) && previous.length === next.length && path.length < 12) {
    for (let i = 0; i < next.length; i++) diffFields(previous[i], next[i], [...path, String(i)], changes);
  } else changes.push(next === undefined ? { path } : { path, value: next });
}

function diffEntries<T extends { id: string }>(previous: readonly T[], next: readonly T[], sanitize: (item: T) => T) {
  if (previous === next) return;
  const before = new Map(previous.map((item) => [item.id, item]));
  const change: Changes<T> = { upsert: [], edit: [], remove: [] };
  for (const item of next) {
    const old = before.get(item.id);
    before.delete(item.id);
    if (!old) change.upsert.push(sanitize(item));
    else if (old !== item) {
      const changes: Change[] = [];
      diffFields(sanitize(old), sanitize(item), [], changes);
      if (changes.length) change.edit.push({ id: item.id, changes });
    }
  }
  change.remove = [...before.keys()];
  const expected = [...previous.filter((item) => !before.has(item.id)), ...change.upsert];
  if (next.some((item, index) => item.id !== expected[index]?.id)) change.order = next.map((item) => item.id);
  if (change.upsert.length || change.edit.length || change.remove.length || change.order) return change;
}

const cleanNode = ({ id, type, position, data, board, productionMeter }: LanWorld["nodes"][number]) =>
  ({ id, type, position, data, board, productionMeter }) as LanWorld["nodes"][number];
const cleanEdge = ({ selected: _selected, ...edge }: NonNullable<LanWorld["edges"]>[number]) => edge;

export function diffWorld(previous: LanWorld, next: LanWorld): WorldDelta | undefined {
  const delta: WorldDelta = {};
  const nodes = diffEntries(previous.nodes, next.nodes, cleanNode);
  const edges = diffEntries(previous.edges ?? [], next.edges ?? [], cleanEdge);
  if (nodes) delta.nodes = nodes;
  if (edges) delta.edges = edges;
  if (previous.hiddenWireKinds !== next.hiddenWireKinds) delta.hiddenWireKinds = next.hiddenWireKinds ?? [];
  if (previous.stationWiresHidden !== next.stationWiresHidden) delta.stationWiresHidden = next.stationWiresHidden ?? false;
  if (previous.background !== next.background) delta.background = next.background ?? null;
  if (previous.quests !== next.quests) delta.quests = next.quests ?? null;
  if (Object.keys(delta).length) return delta;
}

function applyField(item: unknown, change: Change, depth = 0): unknown {
  const key = change.path[depth];
  if (!key || (!record(item) && !Array.isArray(item)) ||
    (Array.isArray(item) && (!/^\d+$/.test(key) || Number(key) >= item.length)))
    throw new Error("联机增量路径无效");
  const copy = (Array.isArray(item) ? item.slice() : { ...item }) as unknown as Record<string, unknown>;
  if (depth + 1 === change.path.length) {
    if (Object.hasOwn(change, "value"))
      Object.defineProperty(copy, key, { value: change.value, writable: true, enumerable: true, configurable: true });
    else delete copy[key];
  } else {
    const child = Object.hasOwn(copy, key) ? copy[key] : undefined;
    Object.defineProperty(copy, key, { value: applyField(child, change, depth + 1),
      writable: true, enumerable: true, configurable: true });
  }
  return copy;
}

function applyEntries<T extends { id: string }>(previous: readonly T[], change?: Changes<T>): T[] {
  if (!change) return previous as T[];
  const entries = new Map(previous.map((item) => [item.id, item]));
  for (const id of change.remove) entries.delete(id);
  for (const item of change.upsert) entries.set(item.id, item);
  for (const { id, changes } of change.edit) {
    const item = entries.get(id);
    if (!item) throw new Error("联机增量缺少对应卡片或连线");
    entries.set(id, changes.reduce<unknown>((value, entry) => applyField(value, entry), item) as T);
  }
  if (!change.order) return [...entries.values()];
  if (change.order.length !== entries.size || new Set(change.order).size !== entries.size)
    throw new Error("联机增量顺序无效");
  return change.order.map((id) => {
    const entry = entries.get(id);
    if (!entry) throw new Error("联机增量缺少对应卡片或连线");
    return entry;
  });
}

export function applyWorldDelta(world: LanWorld, delta: WorldDelta): LanWorld {
  return {
    ...world,
    nodes: applyEntries(world.nodes, delta.nodes),
    edges: applyEntries(world.edges ?? [], delta.edges),
    ...(delta.hiddenWireKinds !== undefined ? { hiddenWireKinds: delta.hiddenWireKinds } : {}),
    ...(delta.stationWiresHidden !== undefined ? { stationWiresHidden: delta.stationWiresHidden } : {}),
    ...(delta.background !== undefined ? { background: delta.background ?? undefined } : {}),
    ...(delta.quests !== undefined ? { quests: delta.quests ?? undefined } : {}),
  };
}
