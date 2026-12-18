import { useSyncExternalStore } from "react";
export const ZOOMED_OUT_AT_MIN = 0.35;
export const ZOOMED_OUT_AT_MAX = 1;
const autoRecipeKey = "fzgtnh:default-auto-recipe";
const initial = {
  zoomedOutNames: true,
  zoomedOutAt: 0.65,
  problemOutlines: true,
  scrollChangesValues: false,
  itemsLeft: false,
  overviewWidth: 336,
  itemsWidth: 256,
  settingsSection: "Board",
  defaultAutoRecipe: typeof window === "undefined" || window.localStorage.getItem(autoRecipeKey) !== "false",
};
let state = initial;
const listeners = new Set<() => void>();
export function useDeviceSettings() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}
// Unimplemented settings must neither change runtime behavior nor persist values.
export function writeDeviceSettings(patch: Partial<typeof initial>) {
  if (patch.settingsSection !== undefined || patch.defaultAutoRecipe !== undefined) {
    if (patch.defaultAutoRecipe !== undefined && typeof window !== "undefined")
      window.localStorage.setItem(autoRecipeKey, String(patch.defaultAutoRecipe));
    state = { ...state, settingsSection: patch.settingsSection ?? state.settingsSection,
      defaultAutoRecipe: patch.defaultAutoRecipe ?? state.defaultAutoRecipe };
    for (const listener of listeners) listener();
  }
}
export function wheelChangesValues() {
  return false;
}

export const DEFAULT_ZOOMED_OUT_AT = 0.65;
export function readDeviceSettings() {
  return state;
}
export function subscribeDeviceSettings(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
