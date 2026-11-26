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
  const name = r.translatedName || r.displayName || r.id;
  const enchantment = fortuneName(fortuneLevel(r));
  return enchantment ? name + " (" + enchantment + ")" : name;
};
export const slotKey = (r: { kind: string; id: string }) => `${r.kind}:${r.id}`;
