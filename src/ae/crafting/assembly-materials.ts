import type { Stack } from "../../inventory/model";
import type { Recipe, ResourceAmount } from "../../recipes/types";
import { accepts, isCraftingCatalyst, remainderFor } from "../../recipes/crafting/craft";

export interface MaterialLine {
  item: ResourceAmount;
  need: number;
  stock: number;
  missing: number;
  catalyst: boolean;
}

// Residual paths can reassign an ore-dictionary alternative when another ingredient needs that exact stack.
export function allocate(lines: MaterialLine[], items: Stack[]) {
  const source = 0,
    firstItem = lines.length + 1,
    sink = firstItem + items.length;
  type Edge = { to: number; room: number; reverse: Edge };
  const graph: Edge[][] = Array.from({ length: sink + 1 }, () => []);
  const connect = (from: number, to: number, room: number) => {
    const edge = { to, room } as Edge;
    const reverse = { to: from, room: 0, reverse: edge };
    edge.reverse = reverse;
    graph[from].push(edge);
    graph[to].push(reverse);
    return edge;
  };
  const needs = lines.map((line, i) => connect(source, i + 1, line.need));
  const matches = lines.map((line, i) =>
    items.flatMap((item, j) => {
      if (!accepts(item, line.item)) return [];
      line.stock += item.count;
      return [{ index: j, edge: connect(i + 1, firstItem + j, line.need) }];
    }),
  );
  items.forEach((item, j) => connect(firstItem + j, sink, item.count));
  while (true) {
    const queue = [source],
      path = new Map<number, Edge>();
    for (let i = 0; i < queue.length && !path.has(sink); i++)
      for (const edge of graph[queue[i]]) {
        if (!edge.room || edge.to === source || path.has(edge.to)) continue;
        path.set(edge.to, edge);
        queue.push(edge.to);
      }
    if (!path.has(sink)) break;
    let amount = Infinity;
    for (let to = sink; to !== source; ) {
      const edge = path.get(to)!;
      amount = Math.min(amount, edge.room);
      to = edge.reverse.to;
    }
    for (let to = sink; to !== source; ) {
      const edge = path.get(to)!;
      edge.room -= amount;
      edge.reverse.room += amount;
      to = edge.reverse.to;
    }
  }
  const catalysts: Stack[] = [];
  const picks: Array<Array<{ index: number; count: number }>> = lines.map(() => []);
  matches.forEach((entries, i) => {
    lines[i].missing = needs[i].room;
    for (const { index, edge } of entries) {
      const count = edge.reverse.room;
      if (count) picks[i].push({ index, count });
      if (count && lines[i].catalyst) {
        catalysts.push({ ...items[index], count });
      }
    }
  });
  return {
    catalysts,
    picks,
  };
}

export function planAssembly(recipe: Recipe, quantity: number, items: Stack[], machine = false) {
  const batches = Math.ceil(quantity / recipe.outputs[0].amount);
  const lines: MaterialLine[] = [];
  const returns: Stack[] = [];
  recipe.inputs.forEach((item, index) => {
    const catalyst = machine ? item.consumed === false : isCraftingCatalyst(item);
    const existing = lines.find(
      (line) =>
        line.catalyst === catalyst &&
        line.item.id === item.id &&
        JSON.stringify(line.item.alternatives?.map((alt) => alt.id)) ===
          JSON.stringify(item.alternatives?.map((alt) => alt.id)),
    );
    const need = catalyst ? (machine ? item.amount : 1) : item.amount * batches;
    if (existing) existing.need += need;
    else lines.push({ item, need, catalyst, stock: 0, missing: 0 });
    const returned = catalyst || machine ? undefined : remainderFor(recipe, item, index);
    if (returned?.kind === "item" && Number.isSafeInteger(returned.amount) && returned.amount > 0)
      returns.push({ resource: returned, count: returned.amount });
  });
  return {
    batches,
    lines,
    ...allocate(lines, items),
    results: [
      ...recipe.outputs.map((resource) => ({ resource, count: resource.amount })),
      ...returns,
    ],
  };
}
