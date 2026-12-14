import { TRANSPORT_INTERVAL_MS } from "./transport-clock";

export const FACTORY_SPEEDS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64] as const;
export type FactorySpeed = typeof FACTORY_SPEEDS[number];

export function factoryBatch(elapsed: number, baseSteps: number, rate: FactorySpeed) {
  if (rate === 1) return { dt: elapsed, steps: baseSteps };
  const target = elapsed * rate;
  const stepSeconds = TRANSPORT_INTERVAL_MS / 1000;
  const steps = Math.max(1, Math.min(baseSteps * FACTORY_SPEEDS.at(-1)!, Math.ceil(target / stepSeconds)));
  return { dt: Math.min(target, stepSeconds * steps), steps };
}

/** Keep one step atomic. If the budget is exhausted, publish the completed prefix. */
export function runSimulationSteps(steps: number, budgetMs: number | undefined,
  advance: (last: boolean) => void) {
  const limit = budgetMs === undefined ? Infinity : performance.now() + budgetMs;
  let completed = 0;
  while (completed < steps) {
    const last = completed + 1 === steps;
    advance(last);
    completed++;
    if (budgetMs !== undefined && performance.now() >= limit) break;
  }
  return completed;
}
