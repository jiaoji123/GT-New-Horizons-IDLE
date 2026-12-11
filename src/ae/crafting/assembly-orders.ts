import { meterAssemblyStep } from "../../factory/overview/production-meter";
import { hasWorkbenchMaterialCost } from "../../recipes/crafting/craft";
import type { BoardNode } from "../../factory/board/node-types";
import type { Recipe } from "../../recipes/types";
import type { Stack } from "../../inventory/model";
import { aeItemKey, deposit, type AEState } from "../storage/model";
import {
  assemblyLanes,
  ASSEMBLY_SECONDS,
  MAX_ORDER_QUANTITY,
  MAX_ORDERS,
  readyAssemblyBatches,
} from "./assembler";
import { planAssemblyChain } from "./assembly-plan";
import {
  advanceMachineWork,
  advanceElectricAssembly,
  machineBatchLimit,
  machineWork,
  machineHeatShortage,
  type MachineWork,
} from "./machine-patterns";

export interface AssemblyOffer {
  target: string;
  group: number;
  slot: number;
  recipe: Recipe;
  machine?: MachineWork;
}

export type AssemblyOfferId = Pick<AssemblyOffer, "target" | "group" | "slot"> & {
  recipeId: string;
  outputId: string;
};

export function assemblyOfferId({ target, group, slot, recipe }: AssemblyOffer): AssemblyOfferId {
  return { target, group, slot, recipeId: recipe.id, outputId: recipe.outputs[0].id };
}

export function assemblyOffers(
  state: Pick<AEState, "links">,
  getNode: (id: string) => BoardNode | undefined,
) {
  return state.links.flatMap<AssemblyOffer>(({ target }) => {
    const node = getNode(target);
    if (
      node?.type === "machine" &&
      !node.data.pendingConstruction &&
      node.data.aePatterns?.mode === "ae"
    )
      return node.data.aePatterns.slots.flatMap((recipe, slot) => {
        const machine = recipe && machineWork(recipe, node.data.machineItemId);
        if (!recipe || !machine || machineHeatShortage(node, machine)) return [];
        const amounts = new Map<string, Recipe["outputs"][number]>();
        for (const output of recipe.outputs) {
          const key = aeItemKey({ resource: output, count: output.amount });
          const old = amounts.get(key);
          amounts.set(key, old ? { ...old, amount: old.amount + output.amount } : output);
        }
        const outputs = [...amounts.values()];
        return outputs.flatMap((output, index): AssemblyOffer[] =>
          outputs.findIndex((item) => item.id === output.id) !== index
            ? []
            : [
                {
                  target,
                  group: 0,
                  slot,
                  machine,
                  recipe: {
                    ...recipe,
                    outputs: [output, ...outputs.filter((_, i) => i !== index)],
                  },
                },
              ],
        );
      });
    return node?.type === "assembler"
      ? node.data.assembler.groups.flatMap((group, index) =>
          assemblyLanes(group)
            ? group.patterns.flatMap((recipe, slot) =>
                recipe && hasWorkbenchMaterialCost(recipe) ? [{ target, group: index, slot, recipe }] : [],
              )
            : [],
        )
      : [];
  });
}

export function submitAssembly(
  state: AEState,
  selected: AssemblyOfferId,
  quantity: number,
  preview: string,
  getNode: (id: string) => BoardNode | undefined,
): AEState | undefined {
  const offers = assemblyOffers(state, getNode);
  const offer = offers.find((value) =>
    value.target === selected.target && value.group === selected.group && value.slot === selected.slot &&
    value.recipe.id === selected.recipeId && value.recipe.outputs[0].id === selected.outputId,
  );
  if (offer) return startAssembly(state, offer, quantity, offers, preview);
}

export function startAssembly(
  state: AEState,
  offer: AssemblyOffer,
  quantity: number,
  offers: AssemblyOffer[],
  preview: string,
): AEState | undefined {
  if (
    !state.enabled ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_ORDER_QUANTITY ||
    (state.orders?.length ?? 0) >= MAX_ORDERS
  )
    return;
  const plan = planAssemblyChain(offer, quantity, state.items, offers);
  if (!plan.ok || plan.signature !== preview) return;
  const root = plan.steps[plan.steps.length - 1];
  return {
    ...state,
    items: plan.items,
    orders: [
      ...(state.orders ?? []),
      {
        id: crypto.randomUUID(),
        target: offer.target,
        group: offer.group,
        total: root.total,
        remaining: root.total,
        elapsed: 0,
        results: [root.output],
        catalysts: [],
        pending: [],
        graph: { steps: plan.steps, delivery: plan.delivery, streamsFinal: true },
      },
    ],
  };
}

const assemblyTargetCache = new WeakMap<AEState["links"], ReadonlySet<string>>();
function assemblyTargets(links: AEState["links"]) {
  let targets = assemblyTargetCache.get(links);
  if (!targets) {
    targets = new Set(links.map((link) => link.target));
    assemblyTargetCache.set(links, targets);
  }
  return targets;
}

export function stepAssembly(
  state: AEState,
  getNode: (id: string) => BoardNode | undefined,
  dt: number,
  updateMachine: (node: BoardNode) => void,
  advanceElectric = advanceElectricAssembly,
) {
  if (!state.enabled || !state.orders?.length) return state;
  let next = state;
  const busy = new Set<string>();
  const targets = assemblyTargets(state.links);
  const groupKey = (target: string, group: number) => JSON.stringify([target, group]);
  const running = new Map<string, string>();
  for (const order of state.orders)
    order.graph?.steps.forEach((step, index) => {
      if (step.feed?.running)
        running.set(groupKey(step.target, step.group), `${order.id}:${index}`);
    });
  const claim = (targetId: string, group: number, owner?: string) => {
    const key = groupKey(targetId, group);
    const active = running.get(key);
    if (busy.has(key) || (active !== undefined && active !== owner)) return 0;
    const target = getNode(targetId);
    if (!target || !targets.has(targetId)) return 0;
    const lanes =
      target.type === "assembler"
        ? assemblyLanes(target.data.assembler.groups[group])
        : target.type === "machine" && target.data.aePatterns?.mode === "ae"
          ? target.data.aePatterns.copies
          : 0;
    if (lanes) busy.add(key);
    return lanes;
  };
  const deliver = (items: Stack[]) => {
    let moved = false;
    const pending = items.flatMap((item) => {
      const result = deposit(next, item);
      next = result.state;
      moved ||= result.moved > 0;
      return result.moved < item.count ? [{ ...item, count: item.count - result.moved }] : [];
    });
    return moved ? pending : items;
  };
  const orders = state.orders.flatMap((order) => {
    if (order.graph) {
      const graph = order.graph;
      const rootIndex = graph.steps.length - 1;
      const root = graph.steps[rootIndex];
      let delivery = graph.delivery;
      let pending = order.pending;
      const release = (batches: number) => {
        if (!batches) return;
        const key = aeItemKey(root.output);
        const index = delivery.findIndex((item) => aeItemKey(item) === key);
        if (index < 0) return;
        const item = delivery[index];
        const count = Math.min(item.count, Math.floor((root.output.count * batches) / root.total));
        if (!count) return;
        delivery = delivery.slice();
        if (item.count === count) delivery.splice(index, 1);
        else delivery[index] = { ...item, count: item.count - count };
        pending = [...pending, { ...item, count }];
      };
      // Older graphs kept completed final batches in delivery until the entire order finished.
      if (!graph.streamsFinal) release(root.total - root.remaining);
      pending = deliver(pending);
      const steps = graph.steps.slice();
      // Read the previous tick's output. When sharing a group, favor ready downstream work between rounds.
      for (let index = rootIndex; index >= 0; index--) {
        const step = graph.steps[index];
        if (!step.remaining || (index === rootIndex && pending.length)) continue;
        const ready = step.feed?.running || readyAssemblyBatches(graph.steps, step);
        if (!ready) continue;
        const machine = step.machine ? getNode(step.target) : undefined;
        if (step.machine && step.machine.eut > 0 && machine?.type === "machine") {
          if (!claim(step.target, step.group, `${order.id}:${index}`)) continue;
          const available = Math.max(ready, readyAssemblyBatches(graph.steps, step));
          const advanced = advanceElectric(machine, step, available, dt);
          const metered = meterAssemblyStep(advanced.node, step, advanced.step);
          if (metered !== machine) updateMachine(metered);
          steps[index] = advanced.step;
          continue;
        }
        const seconds = step.machine?.seconds ?? ASSEMBLY_SECONDS;
        const time = Math.min(dt, seconds - step.elapsed);
        const limit = step.machine
          ? machine?.type === "machine"
            ? step.feed?.running || machineBatchLimit(machine, step.machine, time)
            : 0
          : Infinity;
        if (!limit) continue;
        const lanes = claim(step.target, step.group, `${order.id}:${index}`);
        if (!lanes) continue;
        const batches = step.feed?.running || Math.min(ready, limit, step.serial ? 1 : lanes);
        let work = step.feed ? time : dt;
        if (step.machine && machine?.type === "machine") {
          const advanced = advanceMachineWork(machine, step.machine, batches, time);
          if (advanced.node !== machine) updateMachine(advanced.node);
          work = advanced.seconds;
        }
        if (!work) continue;
        const elapsed = step.elapsed + work;
        if (elapsed + 1e-9 < seconds) {
          steps[index] = {
            ...step,
            elapsed,
            feed: step.feed && { ...step.feed, running: batches },
          };
          const target = getNode(step.target);
          if (target) { const measured = meterAssemblyStep(target, step, steps[index]); if (measured !== target) updateMachine(measured); }
          continue;
        }
        const remaining = step.remaining - batches;
        steps[index] = {
          ...step,
          remaining,
          elapsed: !step.feed && remaining ? Math.max(0, elapsed - seconds) : 0,
          feed: step.feed && { ...step.feed, running: 0 },
        };
        const target = getNode(step.target);
        if (target) { const measured = meterAssemblyStep(target, step, steps[index]); if (measured !== target) updateMachine(measured); }
      }
      const remaining = steps[rootIndex].remaining;
      if (remaining < root.remaining) {
        release(root.remaining - remaining);
        pending = deliver(pending);
      }
      const complete = steps.every((step) => !step.remaining);
      if (complete && !pending.length) delivery = deliver(delivery);
      if (complete && !pending.length && !delivery.length) return [];
      if (
        graph.streamsFinal &&
        pending === order.pending &&
        delivery === graph.delivery &&
        steps.every((step, index) => step === graph.steps[index])
      )
        return [order];
      return [{ ...order, remaining, pending, graph: { steps, delivery, streamsFinal: true } }];
    }
    const lanes = claim(order.target, order.group);
    if (!lanes) return [order];
    let current = order;
    if (current.remaining && !current.pending.length) {
      const elapsed = current.elapsed + dt;
      if (elapsed < ASSEMBLY_SECONDS) return [{ ...current, elapsed }];
      const batches = Math.min(current.remaining, current.catalysts.length ? 1 : lanes);
      const remaining = current.remaining - batches;
      current = {
        ...current,
        elapsed: Math.max(0, elapsed - ASSEMBLY_SECONDS),
        remaining,
        pending: [
          ...current.results.map((item) => ({ ...item, count: item.count * batches })),
          ...(remaining ? [] : current.catalysts),
        ],
        catalysts: remaining ? current.catalysts : [],
      };
    }
    const pending = deliver(current.pending);
    if (!current.remaining && !pending.length) return [];
    return [current === order && pending === current.pending ? order : { ...current, pending }];
  });
  return next === state &&
    orders.length === state.orders.length &&
    orders.every((order, i) => order === state.orders![i])
    ? state
    : { ...next, orders };
}
