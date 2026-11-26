export interface IndexedResource {
  kind: string;
  id: string;
  displayName?: string;
  iconPath?: string;
  dominantColor?: string;
  tooltip?: string[];
  recipeCount: number;
  translatedName?: string;
  alternatives?: IndexedResource[];
  wildcardMetadata?: boolean;
}
export const resourceLabel = (r: IndexedResource) => r.translatedName || r.displayName || r.id;
export const slotKey = (r: { kind: string; id: string }) => `${r.kind}:${r.id}`;
