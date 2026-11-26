import { useSyncExternalStore } from "react";
export const ZOOMED_OUT_AT_MIN = 0.35;
export const ZOOMED_OUT_AT_MAX = 1;
const initial = {
  zoomedOutNames: true,
  zoomedOutAt: 0.65,
  problemOutlines: true,
  scrollChangesValues: false,
  itemsLeft: false,
  overviewWidth: 336,
  itemsWidth: 256,
  settingsSection: "Board",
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
  if (patch.settingsSection !== undefined) {
    state = { ...state, settingsSection: patch.settingsSection };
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
