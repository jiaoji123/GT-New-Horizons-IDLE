import { deprecatedControllerName } from "../factory/machines/construction/retired-controllers";
import generatedNames from "./generated/resources.json";

type NamedResource = { id: string; kind?: string; displayName?: string };
// GTNH gives these distinct schematic pages one shared display name.
const names: Readonly<Record<string, string>> = {
  ...generatedNames,
  "item:galacticraftcore:item.schematic@1": "2阶火箭图纸",
  "item:galacticraftmars:item.schematic": "3阶火箭图纸",
  "item:galaxyspace:item.schematictier4": "4阶火箭图纸",
  "item:galaxyspace:item.schematictier5": "5阶火箭图纸",
  "item:galaxyspace:item.schematictier6": "6阶火箭图纸",
  "item:galaxyspace:item.schematictier7": "7阶火箭图纸",
  "item:galaxyspace:item.schematictier8": "8阶火箭图纸",
};
const namesById = new Map<string, string | null>();
for (const [key, name] of Object.entries(names)) {
  const id = key.slice(key.indexOf(":") + 1);
  const previous = namesById.get(id);
  namesById.set(id, previous === undefined || previous === name ? name : null);
}

// Display names never replace registry IDs or the English dataset used by machine rules.
export function chineseResourceName(resource: NamedResource): string | undefined {
  const name = resource.kind ? names[resource.kind + ":" + resource.id] : namesById.get(resource.id) ?? undefined;
  return !resource.kind || resource.kind === "item" ? deprecatedControllerName(resource.id, name) ?? name : name;
}

export function resourceSearchNames(resource: NamedResource): string {
  return [resource.displayName ?? resource.id, chineseResourceName(resource)].filter(Boolean).join(" ");
}
