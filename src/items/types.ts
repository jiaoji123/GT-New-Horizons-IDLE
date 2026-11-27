import { tinkersPartName } from "../recipes/tinkers/assembly";
import { fortuneLevel, fortuneName } from "./fortune";

export interface IndexedResource {
  kind: string;
  id: string;
  displayName?: string;
  iconPath?: string;
  dominantColor?: string;
  tooltip?: string[];
  nbt?: string;
  recipeCount: number;
  translatedName?: string;
  alternatives?: IndexedResource[];
  wildcardMetadata?: boolean;
}
export const resourceLabel = (r: IndexedResource) => {
  const indexedName = r.translatedName || r.displayName;
  const name = indexedName && indexedName !== r.id && !/未知|\bunknown\b/i.test(indexedName)
    ? indexedName : tinkersPartName(r) ?? indexedName ?? r.id;
  const enchantment = fortuneName(fortuneLevel(r));
  return enchantment ? name + " (" + enchantment + ")" : name;
};
export const slotKey = (r: { kind: string; id: string }) => `${r.kind}:${r.id}`;
