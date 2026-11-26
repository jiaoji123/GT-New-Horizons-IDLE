// Original camera bounds carry the interface factor without CSS-zooming React Flow.
import { boardZoomScale } from "./ui-scale";
export const BOARD_MIN_ZOOM = 0.05;
export const BOARD_MAX_ZOOM = 3;
export function boardMaxZoom() {
  return BOARD_MAX_ZOOM * boardZoomScale();
}
