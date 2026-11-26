import generatedNames from "./generated/resources.json";

type NamedResource = { id: string; kind?: string; displayName?: string };
const names: Readonly<Record<string, string>> = generatedNames;
const namesById = new Map<string, string | null>();
for (const [key, name] of Object.entries(names)) {
  const id = key.slice(key.indexOf(":") + 1);
  const previous = namesById.get(id);
  namesById.set(id, previous === undefined || previous === name ? name : null);
}

// Display names never replace registry IDs or the English dataset used by machine rules.
export function chineseResourceName(resource: NamedResource): string | undefined {
  if (resource.kind) return names[resource.kind + ":" + resource.id];
  return namesById.get(resource.id) ?? undefined;
}

export function resourceSearchNames(resource: NamedResource): string {
  return [resource.displayName ?? resource.id, chineseResourceName(resource)].filter(Boolean).join(" ");
}
