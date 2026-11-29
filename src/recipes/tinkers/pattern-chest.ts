import type { BoardNode } from "../../factory/board/node-types";
import { isPatternChestWire, wireStillFits, type Wire } from "../../factory/wires/model";
import type { Stack } from "../../inventory/model";
import { isPartPattern } from "./part-builder";
import { stencilPatterns } from "./tinkers-stations";

const stencilIds = new Set(stencilPatterns.map(({ id }) => id));

export const acceptsPattern = (stack: Stack) => stack.resource.kind === "item" &&
  (stencilIds.has(stack.resource.id) || isPartPattern(stack.resource.id) || /^tconstruct:(?:metalpattern|claypattern)(?:@[0-9]+)?$/.test(stack.resource.id));

export function linkedPartPatterns(station: string, edges: readonly Wire[], getNode: (id: string) => BoardNode | undefined) {
  const patterns = new Map<string, Stack>();
  for (const edge of edges) {
    if (edge.target !== station || !isPatternChestWire(edge) || !wireStillFits(edge, getNode)) continue;
    const chest = getNode(edge.source);
    if (chest?.type !== "chest") continue;
    for (const stack of chest.data.slots) {
      if (!stack || stack.count < 1 || !isPartPattern(stack.resource.id) || patterns.has(stack.resource.id)) continue;
      patterns.set(stack.resource.id, stack);
    }
  }
  return patterns;
}
