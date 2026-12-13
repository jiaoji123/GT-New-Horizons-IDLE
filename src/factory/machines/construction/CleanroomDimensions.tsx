import { cleanroomDimensions, cleanroomTier } from "./spatial";

const axes = [
  { key: "width", label: "宽度", min: 3 },
  { key: "depth", label: "长度", min: 3 },
  { key: "height", label: "高度", min: 4 },
] as const;

export function CleanroomDimensions({ tier, disabled, onChange }: {
  tier: number;
  disabled: boolean;
  onChange: (tier: number) => void;
}) {
  const dimension = cleanroomDimensions(tier);
  return <>{axes.map(({ key, label, min }) => (
    <label key={key}>
      <span>{label} · {dimension[key]} 格</span>
      <input type="range" min={min} max={15} value={dimension[key]} disabled={disabled}
        aria-label={label} onChange={event => onChange(cleanroomTier({
          ...dimension, [key]: Number(event.currentTarget.value),
        }))} />
    </label>
  ))}</>;
}
