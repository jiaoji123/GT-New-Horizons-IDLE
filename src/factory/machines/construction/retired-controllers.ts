import catalog from "./nei-controller-catalog.json";

const replacements: Readonly<Record<string, string>> = catalog.replaced;
const deprecated: Readonly<Record<string, string>> = catalog.deprecated;

export function replacementController(id?: string) {
  return id && Object.hasOwn(replacements, id) ? replacements[id] : undefined;
}

export function deprecatedControllerName(id: string, name?: string) {
  const original = Object.hasOwn(deprecated, id) ? deprecated[id] : undefined;
  if (!original) return;
  const label = name && name !== id ? name : original;
  return label.endsWith("（已弃用）") ? label : label + "（已弃用）";
}
