import type { Stack } from "../../inventory/model";
import type { ResourceAmount } from "../../recipes/types";
import { aeItemKey } from "../storage/model";
import type { AssemblyOffer } from "./assembly-orders";
import { allocate, planAssembly, type MaterialLine } from "./assembly-materials";
import {
  MAX_ASSEMBLY_STEPS,
  MAX_ORDER_QUANTITY,
  type AssemblyLot,
  type AssemblyStep,
} from "./assembler";

// The preview token must fit in a LAN command even for a large dependency graph.
function previewToken(plan: string) {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let i = 0; i < plan.length; i++) {
    const char = plan.charCodeAt(i);
    first = Math.imul(first ^ char, 0x01000193);
    second = Math.imul(second ^ char, 0x5bd1e995);
  }
  return `${plan.length}:${first >>> 0}:${second >>> 0}`;
}

const MAX_DEPTH = 16;
const MAX_ATTEMPTS = 256;
type Lot = AssemblyLot;
interface PlannedStep extends AssemblyStep {
  recipeId: string;
}
interface Draft {
  pool: Lot[];
  steps: PlannedStep[];
}
export interface AssemblyShortage {
  item: ResourceAmount;
  count: number;
  reason: "no-pattern" | "cycle";
  path: ResourceAmount[];
}

function grouped(items: Stack[]) {
  const byKey = new Map<string, Stack>();
  for (const item of items) {
    const key = aeItemKey(item),
      existing = byKey.get(key);
    byKey.set(key, {
      resource: item.resource,
      chargeEU: item.chargeEU,
      count: item.count + (existing?.count ?? 0),
    });
  }
  return [...byKey.values()];
}

// Each consumer gets a disjoint range in its producer's output, including when several steps use one lot.
function partition(pool: Lot[], picks: ReturnType<typeof allocate>["picks"]) {
  const taken = pool.map(() => 0);
  const slice = (item: Lot, start: number, count: number): Lot =>
    item.producer === undefined
      ? { ...item, count }
      : { ...item, count, offset: item.offset! + start };
  const lines = picks.map((line) =>
    line.map(({ index, count }) => {
      const lot = slice(pool[index], taken[index], count);
      taken[index] += count;
      return lot;
    }),
  );
  const rest = pool.flatMap((item, index) =>
    taken[index] < item.count ? [slice(item, taken[index], item.count - taken[index])] : [],
  );
  return { lines, rest };
}

export function planAssemblyChain(
  root: AssemblyOffer,
  quantity: number,
  stock: Stack[],
  offers: AssemblyOffer[],
) {
  const producers = new Map<string, AssemblyOffer[]>();
  for (const offer of offers) {
    const id = offer.recipe.outputs[0].id;
    const candidates = producers.get(id);
    if (candidates?.some((candidate) => candidate.recipe.id === offer.recipe.id)) continue;
    if (candidates) candidates.push(offer);
    else producers.set(id, [offer]);
  }
  let attempts = 0,
    limited = false;
  let bestLength = MAX_ASSEMBLY_STEPS + 1;
  const issues = new Map<string, AssemblyShortage>();
  const report = (
    line: MaterialLine,
    reason: AssemblyShortage["reason"],
    trail: AssemblyOffer[],
  ) => {
    const path = trail.map((offer) => offer.recipe.outputs[0]);
    const key = JSON.stringify([line.item.id, reason, path.map((item) => item.id)]);
    const previous = issues.get(key);
    if (!previous || line.missing > previous.count)
      issues.set(key, { item: line.item, count: line.missing, reason, path });
  };

  function* craft(
    offer: AssemblyOffer,
    count: number,
    draft: Draft,
    ancestors: AssemblyOffer[],
  ): Generator<Draft> {
    const trail = [...ancestors, offer];
    const batches = Math.ceil(count / offer.recipe.outputs[0].amount);
    if (draft.steps.length + trail.length >= bestLength) return;
    if (
      ++attempts > MAX_ATTEMPTS ||
      trail.length > MAX_DEPTH ||
      draft.steps.length >= MAX_ASSEMBLY_STEPS ||
      batches > MAX_ORDER_QUANTITY
    ) {
      limited = true;
      return;
    }
    const plan = planAssembly(offer.recipe, count, draft.pool, !!offer.machine);
    const candidatesFor = (line: MaterialLine) =>
      [
        ...new Set([line.item.id, ...(line.item.alternatives ?? []).map((item) => item.id)]),
      ].flatMap((id) => producers.get(id) ?? []);
    // A dependency may borrow a tool before its parent needs it.
    const initial = partition(
      draft.pool,
      plan.picks.map((picks, i) => (plan.lines[i].catalyst ? [] : picks)),
    );
    const missing = plan.lines
      .map((line, slot) => ({ line: line.catalyst ? { ...line, missing: line.need } : line, slot }))
      .filter(({ line }) => line.missing)
      .map(({ line, slot }) => ({ line, slot, choices: candidatesFor(line) }))
      .sort(
        (a, b) =>
          Number(a.line.catalyst) - Number(b.line.catalyst) ||
          Number(!a.choices.length) - Number(!b.choices.length),
      );

    function* fill(
      index: number,
      current: Draft,
      materials: Lot[][],
      catalysts: Stack[],
      remaining?: number,
    ): Generator<Draft> {
      if (current.steps.length + trail.length >= bestLength) return;
      if (index === missing.length) {
        const producer = current.steps.length;
        const inputs = materials.flat();
        if (producer >= MAX_ASSEMBLY_STEPS || inputs.length > 4096) {
          limited = true;
          return;
        }
        const results = plan.results.map((item) => ({ ...item, count: item.count * plan.batches }));
        if (results.some((item) => !Number.isSafeInteger(item.count))) {
          limited = true;
          return;
        }
        const produced = [...results, ...grouped(catalysts)];
        const deps = inputs.flatMap((item) => (item.producer === undefined ? [] : [item.producer]));
        yield {
          steps: [
            ...current.steps,
            {
              recipeId: offer.recipe.id,
              target: offer.target,
              group: offer.group,
              total: plan.batches,
              remaining: plan.batches,
              elapsed: 0,
              output: results[0],
              serial: catalysts.length > 0,
              machine: offer.machine,
              inputs,
              produced,
              feed: {
                running: 0,
                batchOutputs: results.length,
                lines: materials.map((lots, slot) => ({
                  lots,
                  perBatch: plan.lines[slot].catalyst ? 0 : plan.lines[slot].need / plan.batches,
                })),
              },
              dependsOn: [...new Set(deps)].sort((a, b) => a - b),
            },
          ],
          pool: [
            ...current.pool,
            ...produced.map((item, outputIndex) => ({ ...item, producer, outputIndex, offset: 0 })),
          ],
        };
        return;
      }
      const entry = missing[index];
      const need = remaining ?? entry.line.missing;
      const line = { ...entry.line, need, missing: need, stock: 0 };
      const picked = allocate([line], current.pool);
      const assigned = partition(current.pool, picked.picks);
      const rest = { ...current, pool: assigned.rest };
      const nextMaterials = materials.slice();
      nextMaterials[entry.slot] = [...materials[entry.slot], ...assigned.lines[0]];
      const nextCatalysts = [...catalysts, ...picked.catalysts];
      if (!line.missing) {
        yield* fill(index + 1, rest, nextMaterials, nextCatalysts);
        return;
      }
      const { choices } = entry;
      if (!choices.length) {
        report(line, "no-pattern", trail);
        for (const other of missing.slice(index + 1)) {
          if (other.choices.length) continue;
          const unresolved = { ...other.line, need: other.line.missing, stock: 0 };
          allocate([unresolved], rest.pool);
          if (unresolved.missing) report(unresolved, "no-pattern", trail);
        }
      }
      for (const choice of choices) {
        if (trail.some((parent) => parent.recipe.id === choice.recipe.id)) {
          report(line, "cycle", trail);
          continue;
        }
        if (attempts >= MAX_ATTEMPTS) {
          limited = true;
          break;
        }
        const batchSize = choice.recipe.outputs[0].amount;
        const sizes =
          line.missing > batchSize && choices.length > 1
            ? [line.missing, batchSize]
            : [line.missing];
        for (const amount of sizes)
          for (const built of craft(choice, amount, rest, trail))
            yield* fill(index, built, nextMaterials, nextCatalysts, line.missing);
      }
    }

    yield* fill(0, { ...draft, pool: initial.rest }, initial.lines, []);
  }

  const pool = stock.map(({ resource, count, chargeEU }) => ({ resource, count, chargeEU }));
  let solved: Draft | undefined;
  for (const result of craft(root, quantity, { pool, steps: [] }, [])) {
    solved = result;
    bestLength = result.steps.length;
    if (bestLength === 1) break;
  }
  if (!solved)
    return {
      ok: false as const,
      limited,
      shortages: [...issues.values()].slice(0, 12),
      lines: planAssembly(root.recipe, quantity, stock, !!root.machine).lines,
    };
  const items = solved.pool.filter((item) => item.producer === undefined);
  const remaining = new Map(items.map((item) => [aeItemKey(item), item.count]));
  const reserved = stock.flatMap((item) => {
    const count = item.count - (remaining.get(aeItemKey(item)) ?? 0);
    return count > 0 ? [{ ...item, count }] : [];
  });
  const delivery = grouped(solved.pool.filter((item) => item.producer !== undefined));
  const signature = previewToken(JSON.stringify([
    solved.steps.map(({ recipeId, target, group, total, inputs }) => [
      recipeId,
      target,
      group,
      total,
      inputs.map((item) => [
        aeItemKey(item),
        item.count,
        item.producer,
        item.outputIndex,
        item.offset,
      ]),
    ]),
    reserved.map((item) => [aeItemKey(item), item.count]),
    delivery.map((item) => [aeItemKey(item), item.count]),
  ]));
  return { ok: true as const, items, reserved, steps: solved.steps, delivery, signature, limited };
}
