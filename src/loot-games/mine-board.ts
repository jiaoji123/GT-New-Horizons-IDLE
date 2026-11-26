export const MINE_STAGES = [
  { size: 13, mines: 20 }, { size: 15, mines: 30 },
  { size: 17, mines: 42 }, { size: 19, mines: 68 },
] as const;

export function neighbors(index: number, size: number) {
  const x = index % size;
  const y = Math.floor(index / size);
  const result: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || x + dx < 0 || x + dx >= size || y + dy < 0 || y + dy >= size) continue;
      result.push(index + dy * size + dx);
    }
  }
  return result;
}

export function generateMines(size: number, count: number, first: number) {
  const safe = new Set([first, ...neighbors(first, size)]);
  const candidates = Array.from({ length: size * size }, (_, index) => index)
    .filter((index) => !safe.has(index));
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(Math.random() * (candidates.length - i));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  return new Set(candidates.slice(0, count));
}

export function revealSafe(index: number, size: number, mines: ReadonlySet<number>,
  opened: ReadonlySet<number>, marks: ReadonlyMap<number, number>) {
  const next = new Set(opened);
  const queue = [index];
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    if (next.has(cell) || marks.get(cell) === 1 || mines.has(cell)) continue;
    next.add(cell);
    const nearby = neighbors(cell, size);
    if (!nearby.some((near) => mines.has(near))) queue.push(...nearby);
  }
  return next;
}
