import { bumpWorldRevision } from "../saves/world-revision";

export type InventoryPosition = { x: number; y: number } | null;
export function legacyInventoryPosition(): InventoryPosition {
  try {
    const value = JSON.parse(localStorage.getItem("fzgtnh-base.inventory-position.v1") || "null");
    if (value && Number.isFinite(value.x) && Number.isFinite(value.y))
      return { x: value.x, y: value.y };
  } catch {}
  return null;
}
let position = legacyInventoryPosition();
export const getInventoryPosition = () => position;
export const setInventoryPosition = (value: InventoryPosition) => {
  position = value;
  bumpWorldRevision();
};
