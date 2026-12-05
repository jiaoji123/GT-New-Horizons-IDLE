import { fortuneLevel, recipeFortuneResource } from "../../items/fortune";
import { resourceLabel } from "../../items/types";
import type { IndexedResource } from "../../items/types";
import type { Recipe, ResourceAmount } from "../types";
import type { Inventory, Stack } from "../../inventory/model";
import { sameItem } from "../../inventory/model";
import rules from "./container-rules.json";
import blockedWorkbenchRecipes from "./blocked-workbench-recipes.json";
import { isTinkersCraft } from "../tinkers/tinkers-stations";

export type CraftOutcome =
  | { ok: true; inventory: Inventory; message: string; count: number }
  | { ok: false; inventory: Inventory; message: string };

export type CraftTarget = number | "all";

const blockedWorkbenchIds = new Set(blockedWorkbenchRecipes);

export const isWorkbench = (recipe: Recipe) =>
  recipe.machineType === "Shaped Crafting" || recipe.machineType === "Shapeless Crafting";

const isTool = (resource: ResourceAmount) =>
  /craftingTool|metatool|flint_and_steel/i.test(resource.id) ||
  /(?:^|[ :_])(?:hammer|file|saw|screwdriver|wrench|mortar|knife|cutter|pickaxe)(?:$|[ _])/i.test(
    `${resource.id} ${resource.displayName ?? ""}`,
  );

/** The wooden brick form is a crafting remainder: it is required but returned unchanged. */
const isRemainder = (resource: ResourceAmount) =>
  resource.id.replace(/@32767$/, "") === "dreamcraft:woodenbrickform";

const metadataBase = (id: string) => id.replace(/@\d+$/, "");

export function matchesIngredient(item: IndexedResource, ingredient: IndexedResource) {
  if (item.kind !== ingredient.kind) return false;
  const fortune = fortuneLevel(recipeFortuneResource(ingredient));
  if (fortune && fortuneLevel(item) !== fortune) return false;
  if (item.id === ingredient.id) return true;
  return (ingredient.wildcardMetadata || ingredient.id.endsWith("@32767")) &&
    metadataBase(item.id) === metadataBase(ingredient.id);
}

export const accepts = (stack: Stack, input: ResourceAmount) =>
  matchesIngredient(stack.resource, input) ||
  !!input.alternatives?.some((alternative) => matchesIngredient(stack.resource, alternative));

type ContainerRule = {
  remainder:
    | (ResourceAmount & { iconPath?: string; dominantColor?: string })
    | null;
};

/** The returned container for an input, from the local container rules or a recipe override. */
export const isCraftingCatalyst = (input: ResourceAmount) =>
  input.consumed === false || isTool(input) || isRemainder(input);

export const hasWorkbenchMaterialCost = (recipe: Recipe) =>
  recipe.inputs.some((input) => input.amount > 0 && !isCraftingCatalyst(input));

export function remainderFor(
  recipe: Recipe,
  input: ResourceAmount,
  index: number,
): ResourceAmount | undefined {
  const overrides = (
    recipe.metadata as
      | {
          craftingRemainders?: {
            perInput?: Array<{ inputIndex?: number; remainder?: ResourceAmount | null }>;
          };
        }
      | undefined
  )?.craftingRemainders?.perInput;
  const override = Array.isArray(overrides)
    ? overrides.find((entry) => entry?.inputIndex === index)
    : undefined;
  if (override) return override.remainder ?? undefined;
  const rule = (
    rules as { rules: Record<string, ContainerRule | undefined> }
  ).rules[input.id.replace(/@32767$/, "")];
  if (!rule?.remainder) return undefined;
  return {
    ...rule.remainder,
    amount: rule.remainder.amount * Math.max(1, input.amount),
  };
}

export function insertStack(inventory: Inventory, stack: ResourceAmount): boolean {
  return insertStackRemainder(inventory, stack) === 0;
}

export function insertStackRemainder(inventory: Inventory, stack: ResourceAmount): number {
  const slots = inventory.slots;
  const resource = stack as Stack["resource"];
  let remaining = stack.amount;
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (slot && sameItem(slot, { resource, count: 1 }) && slot.count < 64) {
      const amount = Math.min(remaining, 64 - slot.count);
      slots[i] = { ...slot, count: slot.count + amount };
      remaining -= amount;
      if (!remaining) return 0;
    }
  }
  for (let i = 0; i < slots.length; i++) {
    if (!slots[i]) {
      const amount = Math.min(remaining, 64);
      slots[i] = { resource, count: amount };
      remaining -= amount;
      if (!remaining) return 0;
    }
  }
  return remaining;
}

/**
 * One workbench craft from the backpack slots, atomic: nothing is consumed when the output or a returned
 * container cannot fit. Container returns come from container-rules.json, matching the original project.
 */
function craftOnce(recipe: Recipe, inventory: Inventory, outputSlots: number, supplyCounts?: number[]): CraftOutcome {
  const tinkers = isTinkersCraft(recipe);
  if (!isWorkbench(recipe) && !tinkers)
    return { ok: false, inventory, message: "只有工作台配方可以合成" };
  if (!tinkers && !hasWorkbenchMaterialCost(recipe))
    return { ok: false, inventory, message: "该工作台配方缺少消耗材料" };
  if (recipe.outputs.length !== 1 || recipe.outputs[0].kind !== "item")
    return { ok: false, inventory, message: "该配方产物暂不支持" };
  const output = recipe.outputs[0];
  if (!Number.isInteger(output.amount) || output.amount < 1 || output.amount > 64)
    return { ok: false, inventory, message: "该配方产物数量暂不支持" };
  if (
    recipe.inputs.some(
      (input) => input.kind !== "item" || !Number.isFinite(input.amount) || input.amount < 1,
    )
  )
    return { ok: false, inventory, message: "该配方材料暂不支持" };
  const next: Inventory = {
    ...inventory,
    slots: inventory.slots.map((slot) => (slot ? { ...slot } : null)),
  };
  const counts = next.slots.map((slot) => slot?.count ?? 0);
  const available = supplyCounts?.slice() ?? counts;
  const used = next.slots.map(() => false);
  const missing = new Map<string, { label: string; count: number }>();
  const returns: ResourceAmount[] = [];
  for (let index = 0; index < recipe.inputs.length; index++) {
    const input = recipe.inputs[index];
    const catalyst = tinkers ? input.consumed === false : isCraftingCatalyst(input);
    let need = catalyst ? 1 : input.amount;
    for (let i = 0; i < next.slots.length && need > 0; i++) {
      const slot = next.slots[i];
      if (!slot || available[i] <= 0 || !accepts(slot, input)) continue;
      const take = catalyst ? 1 : Math.min(need, available[i]);
      if (catalyst) {
        need = 0;
        used[i] = true;
        break;
      }
      counts[i] -= take;
      if (supplyCounts) available[i] -= take;
      need -= take;
      // Any touched slot must be written back, even when it still has some items left.
      used[i] = true;
    }
    if (need > 0) {
      const key = `${input.kind}:${input.id}`;
      const current = missing.get(key);
      if (current) current.count += need;
      else
        missing.set(key, {
          label: resourceLabel(recipeFortuneResource(input)),
          count: need,
        });
    } else if (!catalyst) {
      const returned = remainderFor(recipe, input, index);
      if (returned) returns.push(returned);
    }
  }
  if (missing.size)
    return {
      ok: false,
      inventory,
      message: `缺少材料：${[...missing.values()]
        .map((entry) => `${entry.label} ×${entry.count}`)
        .join("、")}`,
    };
  for (let i = 0; i < next.slots.length; i++) {
    const slot = next.slots[i];
    if (!slot || !used[i]) continue;
    slot.count = counts[i];
    if (slot.count <= 0) next.slots[i] = null;
  }
  const supply = next.slots.splice(outputSlots);
  if (!insertStack(next, { ...recipeFortuneResource(output) }))
    return { ok: false, inventory, message: "背包空间不足，未消耗材料" };
  for (const returned of returns)
    if (!insertStack(next, { ...returned }))
      return { ok: false, inventory, message: "背包空间不足，未消耗材料" };
  next.slots = next.slots.concat(supply);
  if (supplyCounts) available.forEach((count, index) => { supplyCounts[index] = count; });
  return { ok: true, inventory: next, message: "已合成", count: output.amount };
}

export function craftedAmount(recipe: Recipe, target: number) {
  const perCraft = recipe.outputs[0]?.amount ?? 1;
  return Math.ceil(target / perCraft) * perCraft;
}

export function craftSuccessMessage(recipe: Recipe, count: number | undefined, slots: Inventory["slots"]) {
  const resource = recipeFortuneResource(recipe.outputs[0]);
  const product = { resource, count: 1 };
  const total = slots.reduce((sum, stack) => sum + (stack && sameItem(stack, product) ? stack.count : 0), 0);
  return count === undefined ? `已批量合成：${resourceLabel(resource)}（背包共 ${total} 个）`
    : `已合成：${resourceLabel(resource)} ×${count}（背包共 ${total} 个）`;
}

export function craftTarget(recipe: Recipe, inventory: Inventory, target: CraftTarget = 1, outputSlots = inventory.slots.length): CraftOutcome {
  if (blockedWorkbenchIds.has(recipe.id)) return { ok: false, inventory, message: "此配方已停用" };
  if (target === "all") {
    if (!isWorkbench(recipe)) return { ok: false, inventory, message: "只有工作台配方可以批量合成" };
    // Products and returned containers use real backpack space but are not part of the starting supply.
    const supplyCounts = inventory.slots.map((slot) => slot?.count ?? 0);
    let next = inventory;
    let count = 0;
    while (true) {
      const result = craftOnce(recipe, next, outputSlots, supplyCounts);
      if (!result.ok) {
        if (!count) return result;
        return { ok: true, inventory: next, count, message: craftSuccessMessage(recipe, count, next.slots.slice(0, outputSlots)) };
      }
      next = result.inventory;
      count += result.count;
    }
  }
  if (!Number.isSafeInteger(target) || target < 1)
    return { ok: false, inventory, message: "请输入正整数作为目标数量" };
  const count = craftedAmount(recipe, target);
  if (count > outputSlots * 64)
    return { ok: false, inventory, message: "目标产量超出背包容量" };
  let result = craftOnce(recipe, inventory, outputSlots);
  if (!result.ok) return result;
  const perCraft = recipe.outputs[0].amount;
  for (let made = perCraft; made < count; made += perCraft) {
    result = craftOnce(recipe, result.inventory, outputSlots);
    if (!result.ok) return { ...result, inventory };
  }
  return { ...result, count, message: craftSuccessMessage(recipe, count, result.inventory.slots.slice(0, outputSlots)) };
}
