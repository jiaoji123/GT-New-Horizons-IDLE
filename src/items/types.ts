import { deprecatedControllerName } from "../factory/machines/construction/retired-controllers";
import { tinkersPartName } from "../recipes/tinkers/assembly";
import { fortuneLevel, fortuneName } from "./fortune";
import supplementalNames from "./supplemental-item-names.json";

const supplementalItemNames: Readonly<Record<string, string | undefined>> = supplementalNames;

export interface IndexedResource {
  kind: string;
  id: string;
  displayName?: string;
  iconPath?: string;
  dominantColor?: string;
  tooltip?: string[];
  exportedName?: string;
  shiftTooltip?: string[];
  nbtTooltips?: Record<string, string[]>;
  nbt?: string;
  recipeCount: number;
  translatedName?: string;
  alternatives?: IndexedResource[];
  wildcardMetadata?: boolean;
}
export const resourceLabel = (r: IndexedResource) => {
  const indexedName = r.translatedName || r.exportedName || r.displayName;
  const name = indexedName && indexedName !== r.id && !/未知|\bunknown\b/i.test(indexedName)
    ? indexedName : (r.kind === "item" ? supplementalItemNames[r.id.toLowerCase()] : undefined)
      ?? tinkersPartName(r) ?? indexedName ?? r.id;
  const enchantment = fortuneName(fortuneLevel(r));
  const label = r.kind === "item" ? deprecatedControllerName(r.id, name) ?? name : name;
  return enchantment ? label + " (" + enchantment + ")" : label;
};
export const slotKey = (r: { kind: string; id: string }) => `${r.kind}:${r.id}`;
