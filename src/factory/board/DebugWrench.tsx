export function DebugWrench({ active }: { active: boolean }) {
  return <img src={import.meta.env.BASE_URL + `nei/debug-wrench-${active ? "on" : "off"}.png`}
    width={12} height={12} alt="" draggable={false}
    style={{ display: "block", flex: "none", imageRendering: "pixelated", pointerEvents: "none" }} />;
}
