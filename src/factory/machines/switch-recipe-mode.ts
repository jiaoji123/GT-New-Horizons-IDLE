import { isSeedGenerator } from "../agriculture/breeding/seed-generator";
import { STEAM_RESOURCE, steamStored } from "./steam-buffer";
import { sameItem, type Stack } from "../../inventory/model";
import type { Wire } from "../wires/model";
import { LOOT_CARD_LIFETIME_MS, type LootNode } from "../containers/loot/loot-card";
import { changeAutomaticMode } from "./automatic";
import { isFurnace } from "./furnace/furnace-fuels";
import { emptyFurnace } from "./furnace/furnace";
import { GIANT_OUTPUT_HATCH } from "./giant-output-hatch";
import { machinePorts, machineSlotKey } from "./machine-recipes";
import type { BoardNode } from "../board/node-types";

export function initializePlacedMachineMode(node: BoardNode, enabled: boolean): BoardNode {
  if (node.type !== "machine" || (!enabled && !isSeedGenerator(node.data.machineItemId))) return node;
  const data = node.data;
  if (isFurnace(data.machineItemId))
    return { ...node, data: { ...data, furnace: { ...emptyFurnace(), autoRecipe: true } } };
  // Prepare AUTO slots now. Construction still gates machine operation and final hatch sizing.
  const next = changeAutomaticMode({ ...data, pendingConstruction: undefined }, true);
  return next ? { ...node, data: { ...next, pendingConstruction: data.pendingConstruction } } : node;
}

export function switchMachineRecipeMode(node: Extract<BoardNode, { type: "machine" }>, enabled: boolean,
  edges: readonly Wire[], nodeCount: number) {
  const previous = node.data;
  const furnace = isFurnace(previous.machineItemId) ? previous.furnace ?? emptyFurnace() : undefined;
  if (previous.pendingConstruction || previous.awaitingDevice || previous.aePatterns?.mode === "ae") return;
  if (furnace && !!furnace.autoRecipe === enabled) return;
  const data = furnace ? { ...previous, machineRecipe: undefined,
    furnace: { ...furnace, autoRecipe: enabled, autoInput: undefined, autoMissing: undefined, fuel: null },
  } : changeAutomaticMode(previous, enabled);
  if (!data) return;

  const prizes: Stack[] = [];
  const collect = (stack?: Stack | null) => {
    if (!stack || stack.count <= 0) return;
    if (stack.resource.kind === "fluid") { prizes.push(stack); return; }
    if (stack.resource.kind !== "item") return;
    prizes.push(stack);
  };
  for (const runtime of [previous.machineRecipe, ...(previous.sharedRecipes?.extra ?? [])]) {
    if (!runtime) continue;
    for (const side of ["inputs", "outputs"] as const) {
      for (const port of machinePorts(runtime.recipe[side])) {
        const key = machineSlotKey(port);
        collect({ resource: (side === "inputs" ? runtime.inputItems?.[key] : undefined) ?? port,
          count: runtime[side][key] ?? 0 });
      }
    }
    if (runtime.giantOutputs?.length) collect({
      resource: { id: GIANT_OUTPUT_HATCH, kind: "item", recipeCount: 0 },
      count: runtime.giantOutputs.length,
    });
  }
  if (previous.steamBuffer !== undefined) { collect({ resource: STEAM_RESOURCE, count: steamStored(previous) }); data.steamBuffer = 0; }
  collect(furnace?.autoInput);
  collect(furnace?.fuel);
  previous.automatic?.inputs.forEach(({ stack }) => collect(stack));
  Object.values(previous.automatic?.outputs ?? {}).forEach(collect);
  const remainingEdges = edges.filter((edge) => {
    if (edge.source !== node.id && edge.target !== node.id) return true;
    collect(edge.data?.transport);
    return false;
  });
  const drops = machineCacheDrops(node, prizes, nodeCount);
  if (!drops) return;
  return { node: { ...node, data }, edges: remainingEdges, drops };
}

export function machineCacheDrops(node: Pick<BoardNode, "position" | "board">, prizes: Stack[], nodeCount: number, title = "机器掉落物") {
  const grouped: Stack[] = [];
  const itemsById = new Map<string, Stack[]>();
  for (const stack of prizes) {
    if (!stack || stack.count <= 0) continue;
    if (stack.resource.kind === "fluid") {
      grouped.push(stack);
      continue;
    }
    if (stack.resource.kind !== "item") continue;
    const variants = itemsById.get(stack.resource.id) ?? [];
    const matching = variants.find(item => sameItem(item, stack));
    if (matching) {
      matching.count += stack.count;
      continue;
    }
    const item = { ...stack };
    variants.push(item);
    itemsById.set(stack.resource.id, variants);
    grouped.push(item);
  }
  const stacks: Stack[] = [];
  const slotLimit = (2000 - nodeCount) * 36;
  for (const stack of grouped) {
    if (stack.resource.kind === "fluid") {
      stacks.push(stack);
      continue;
    }
    if (stacks.length + Math.ceil(stack.count / 64) > slotLimit) return;
    for (let count = stack.count; count > 0; count -= 64)
      stacks.push({ ...stack, count: Math.min(count, 64) });
  }
  const drops: LootNode[] = [];
  if (nodeCount + Math.ceil(stacks.length / 36) > 2000) return;
  for (let offset = 0; offset < stacks.length; offset += 36) {
    drops.push({
      id: crypto.randomUUID(), type: "loot", board: node.board, dragHandle: ".card-drag",
      position: { x: node.position.x + 40 * (drops.length + 1), y: node.position.y + 40 },
      data: { title, prizes: stacks.slice(offset, offset + 36),
        expiresAt: Date.now() + LOOT_CARD_LIFETIME_MS },
    });
  }
  return drops;
}
