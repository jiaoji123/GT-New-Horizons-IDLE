export type MinimapSize = "small" | "medium" | "large" | "huge";
export type MinimapShape = "square" | "circle";
export type MinimapCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface MinimapSettings {
  show: boolean;
  size: MinimapSize;
  shape: MinimapShape;
  corner: MinimapCorner;
  /** Centre on the selected card when there is one (the mod's "Centre on the machine you look at"). */
  follow: boolean;
}

/** The mod's 110/160/220/300 GUI px, x1.19 for the page. */
export const MINIMAP_SIZES: Record<MinimapSize, number> = {
  small: 130,
  medium: 190,
  large: 260,
  huge: 355,
};
export const MINIMAP_SIZE_LABELS: Record<MinimapSize, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
  huge: "Huge",
};
export const MINIMAP_CORNER_LABELS: Record<MinimapCorner, string> = {
  "top-left": "Top left",
  "top-right": "Top right",
  "bottom-left": "Bottom left",
  "bottom-right": "Bottom right",
};
export const DEFAULT_MINIMAP: MinimapSettings = {
  show: false,
  size: "small",
  shape: "square",
  corner: "bottom-right",
  follow: false,
};

// These settings remain visible, but the original minimap is not connected yet.
export function useMinimapSettings() {
  return DEFAULT_MINIMAP;
}
export function setMinimap(_patch: Partial<MinimapSettings>) {}
