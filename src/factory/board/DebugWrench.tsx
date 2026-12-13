export function DebugWrench({ active }: { active: boolean }) {
  return <img src={import.meta.env.BASE_URL + `nei/debug-wrench-${active ? "on" : "off"}.png`}
    width={16} height={16} alt="" draggable={false}
    style={{ imageRendering: "pixelated", pointerEvents: "none" }} />;
}
