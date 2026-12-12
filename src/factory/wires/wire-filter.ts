import oreIndex from "./wire-ore-index.json";

export type WireFilter = { mode: "allow" | "deny"; items: string[]; orePattern: string };
export const emptyWireFilter: WireFilter = { mode: "allow", items: [], orePattern: "" };
const oreNames: Readonly<Record<string, string[]>> = oreIndex;

export function compileWireOrePattern(pattern: string): RegExp | undefined {
  // Reject backreferences, assertions and repeated groups to bound work on the simulation thread.
  if (!pattern || pattern.length > 100 || /\\[1-9]|\(\?|\)[*+?{]/.test(pattern)) return;
  const operators = pattern.replace(/\\.|\[(?:\\.|[^\]\\])*\]/g, "");
  if ((operators.match(/[*+?{]/g)?.length ?? 0) > 3 || /\{(?:\d{3,}|\d*,\d{3,})/.test(operators)) return;
  try { return new RegExp(pattern); } catch { return; }
}

export function validWireFilter(value: unknown): value is WireFilter {
  const filter = value as WireFilter | undefined;
  return !!filter && (filter.mode === "allow" || filter.mode === "deny") &&
    Array.isArray(filter.items) && filter.items.length <= 32 &&
    filter.items.every(id => typeof id === "string" && id.length > 0 && id.length <= 512) &&
    typeof filter.orePattern === "string" && (!filter.orePattern || !!compileWireOrePattern(filter.orePattern));
}

const compiled = new WeakMap<WireFilter, (id: string, kind: string, resourcePattern: boolean) => boolean>();
export function wireResourceAllowed(filter: WireFilter | undefined, id: string, kind: string, resourcePattern = false) {
  if (!filter || (!filter.items.length && !filter.orePattern)) return true;
  let allows = compiled.get(filter);
  if (!allows) {
    const items = new Set(filter.items);
    const pattern = compileWireOrePattern(filter.orePattern);
    const matchingNames = new Map<string, boolean>();
    allows = (key, resourceKind, matchResourceId) => {
      const normalized = key.toLowerCase().replace(/@0$/, "");
      const base = normalized.replace(/@\d+$/, "");
      const matchesOre = (name: string) => {
        if (!matchingNames.has(name)) matchingNames.set(name, pattern!.test(name));
        return matchingNames.get(name);
      };
      const hit = items.has(key) || resourceKind === "item" && !!pattern && (
        oreNames[normalized]?.some(matchesOre) || oreNames[base + "@*"]?.some(matchesOre)) ||
        resourceKind !== "item" && matchResourceId && !!pattern && matchesOre(normalized);
      return filter.mode === "allow" ? !!hit : !hit;
    };
    compiled.set(filter, allows);
  }
  return allows(id, kind, resourcePattern);
}
