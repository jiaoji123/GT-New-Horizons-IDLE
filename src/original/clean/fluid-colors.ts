export function getFallbackFluidColor(id: string): string {
  const normalized = id.toLowerCase();
  for (const [needle, color] of FLUID_COLOR_HINTS) {
    if (normalized.includes(needle)) {
      return color;
    }
  }

  let hash = 0;
  for (let index = 0; index < normalized.length; index += 1) {
    hash = (hash * 31 + normalized.charCodeAt(index)) | 0;
  }

  // Mid lightness and moderate saturation keep white amount labels legible.
  return `hsl(${Math.abs(hash) % 360}, 55%, 45%)`;
}

const FLUID_COLOR_HINTS: Array<[string, string]> = [
  ["distilledwater", "#5fb7e8"],
  ["water", "#3f76e4"],
  ["lava", "#ef7c17"],
  ["steam", "#d8d8d8"],
  ["oxygen", "#7fd8ff"],
  ["hydrogen", "#c85a5a"],
  ["nitrogen", "#4f6fb5"],
  ["oil", "#20201c"],
  ["fuel", "#c8a02c"],
  ["lubricant", "#c8b45a"],
  ["molten", "#e08a2c"],
  ["plasma", "#f0d0ff"],
  ["acid", "#9fd12c"],
  ["milk", "#f0f0f0"],
  ["honey", "#e0a83c"],
  ["glue", "#c8b48c"],
  ["concrete", "#8c8c8c"],
];
