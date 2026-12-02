// Pure number formatting extracted from the original resource model.
const COMPACT_SUFFIXES = ["", "k", "M", "G", "T", "P", "E"] as const;

export function trimTrailingDecimalZeros(value: string): string {
  return value.replace(/(\.\d*[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

export function formatCompact(value: number, integerOnly = false): string {
  if (!Number.isFinite(value)) return "unbounded";
  if (value === 0) return "0";
  const sign = value < 0 ? "-" : "";
  let abs = Math.abs(value);
  if (integerOnly && abs < 1) return "0";
  if (abs < 1) {
    const leadingZeros = Math.max(0, Math.ceil(-Math.log10(abs)) - 1);
    const digits = Math.min(12, leadingZeros + 2);
    return `${sign}${trimTrailingDecimalZeros(abs.toFixed(digits))}`;
  }
  let tier = 0;
  while (abs >= 1000 && tier < COMPACT_SUFFIXES.length - 1) {
    abs /= 1000;
    tier += 1;
  }
  if (integerOnly) return `${sign}${Math.trunc(abs)}${COMPACT_SUFFIXES[tier]}`;
  let decimals = abs >= 100 ? 1 : 2;
  if (Number(abs.toFixed(decimals)) >= 1000 && tier < COMPACT_SUFFIXES.length - 1) {
    abs /= 1000;
    tier += 1;
    decimals = 2;
  }
  return `${sign}${trimTrailingDecimalZeros(abs.toFixed(decimals))}${COMPACT_SUFFIXES[tier]}`;
}
